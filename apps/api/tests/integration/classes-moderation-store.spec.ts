import {randomUUID} from 'node:crypto';
import {afterAll,afterEach,beforeAll,beforeEach,expect,test,vi} from 'vitest';
import {classesTemporalFixture,type ClassesTemporalFixture} from '../support/classes-temporal.js';
import {financialFingerprint} from '../support/enrollment-maintenance.js';
import {createClassesFoundation} from '../../src/app.module.js';
import {PostgresSessionStore} from '../../src/modules/identity/infrastructure/session-store.js';
import {createClassModerationStore} from '../../src/modules/classes/infrastructure/moderation-store.js';
import {createClassChatQueries} from '../../src/modules/classes/infrastructure/chat-queries.js';
import {createClassCommandStore} from '../../src/modules/classes/infrastructure/command-store.js';
import type {SessionActor} from '../../src/modules/authorization/public/session.js';
import type {ClassHideInput} from '../../src/modules/classes/public/classes.js';

// T066 scoped store with real coordinator and PG. Production composition and
// HTTP routes remain T068/T069; there is no permissive moderation controller.
let f:ClassesTemporalFixture,api:ReturnType<typeof createClassesFoundation>,classId:string,messageId:string,financial:string;
let student:SessionActor,teacher:SessionActor,admin:SessionActor;
const input=():ClassHideInput=>({commandId:randomUUID()});
const permission=(actor:SessionActor)=>actor.role==='ADMIN'?'classes:manage-all' as const:actor.role==='TEACHER'?'classes:manage-own' as const:'classes:participate-enrolled' as const;
const hide=(value=input(),actor=teacher,id=classId,target=messageId)=>api.transaction(actor,permission(actor),{kind:'CLASS',id},'WRITE',c=>createClassModerationStore(c).hide(id,target,value));
const send=(value={commandId:randomUUID(),text:'Original interno T066'},actor=student)=>api.run(actor,permission(actor),{kind:'CLASS',id:classId},'WRITE',c=>c.chat.send(classId,value));
beforeAll(async()=>{
  f=await classesTemporalFixture();await f.set(f.confirmedAt+1n);financial=await financialFingerprint(f.pool);
  const sessions=new PostgresSessionStore(f.pool);student=(await sessions.lookup(f.student.secret))!;teacher=(await sessions.lookup(f.teacher.secret))!;admin=(await sessions.lookup(f.admin.secret))!;
  api=createClassesFoundation(f.environment,f.pool);
},120000);
beforeEach(async()=>{
  await f.set(f.confirmedAt+1n);
  await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE "groupId"=$1 AND state='LIVE'`,[f.groupId]);
  classId=(await f.seedClass('LIVE',f.groupId)).id;messageId=(await send()).resource.id;
});
afterEach(async()=>{await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.teacher.userId]);});
afterAll(async()=>{try{if(f)expect(await financialFingerprint(f.pool)).toBe(financial);}finally{await f?.cleanup();}});
async function facts(){
  const rows:Record<string,unknown>={};
  for(const table of ['ClassSession','ClassMessage','ClassChange','ClassCommand','ClassAuditEvent']){
    rows[table]=(await f.pool.query(`SELECT to_jsonb(t) AS row FROM "${table}" t WHERE ${table==='ClassSession'?'id':'"classId"'}=$1 ORDER BY to_jsonb(t)::text`,[classId])).rows;
  }return rows;
}
async function projections(){
  for(const actor of [student,teacher,admin])await api.transaction(actor,permission(actor),{kind:'CLASS',id:classId},'READ',async c=>{
    const q=createClassChatQueries(c),snapshot=await q.history(classId,{limit:100}),delta=await q.changes(classId,{after:'0',limit:100});
    expect(snapshot.items.find(m=>m.id===messageId)).toMatchObject({hidden:true});
    expect(JSON.stringify([snapshot,delta])).not.toContain('Original interno T066');
    for(const change of delta.items)if('message' in change&&change.message.id===messageId)expect(change.message).not.toHaveProperty('text');
  });
}
test.each(['teacher','admin'] as const)('MS01 %s atomically persists full triple, event, receipt and audit, without original in projections',async actor=>{
  const manager=actor==='teacher'?teacher:admin,value=input(),metadata=(await f.pool.query('SELECT revision::text,"updatedAt"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0];
  const r=await hide(value,manager);expect(r.resource).toMatchObject({id:messageId,hidden:true,viewVersion:'2'});expect(r.resource).not.toHaveProperty('text');
  expect(r.command).toEqual({id:value.commandId,replayed:false,result:'APPLIED',appliedRevision:null,appliedEventSeq:'2'});
  const row=(await f.pool.query(`SELECT text,"hiddenBy","hiddenEventSeq"::text,(extract(epoch FROM "hiddenAt")*1000000)::numeric(30,0)::text AS at FROM "ClassMessage" WHERE id=$1`,[messageId])).rows[0];
  expect(row).toEqual({text:'Original interno T066',hiddenBy:manager.userId,hiddenEventSeq:'2',at:(f.confirmedAt+1n).toString()});
  expect((await f.pool.query('SELECT revision::text,"updatedAt"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0]).toEqual(metadata);
  for(const table of ['ClassChange','ClassCommand','ClassAuditEvent']){
    const rows=(await f.pool.query(`SELECT to_jsonb(t) AS row FROM "${table}" t WHERE "classId"=$1`,[classId])).rows;expect(rows).toHaveLength(2);expect(JSON.stringify(rows)).not.toContain('Original interno T066');
  }
  expect((await f.pool.query(`SELECT type,"actorId","messageId","eventSeq"::text FROM "ClassChange" WHERE "classId"=$1 AND "eventSeq"=2`,[classId])).rows[0]).toEqual({type:'MESSAGE_HIDDEN',actorId:manager.userId,messageId,eventSeq:'2'});
  await projections();
});
test('MS02 replay and actor-owned ledger lookup preserve one effect and never return original data',async()=>{
  const value=input();await hide(value);const before=await facts();const replay=await hide(value);expect(replay.command.replayed).toBe(true);expect(replay.resource).not.toHaveProperty('text');expect(await facts()).toEqual(before);
  await api.transaction(teacher,permission(teacher),{kind:'COMMAND',id:value.commandId},'READ',async c=>{
    const stored=await createClassCommandStore(c).lookup(value.commandId);expect(stored?.record).toMatchObject({operation:'HIDE',messageId});expect(stored?.record).not.toHaveProperty('text');expect(stored?.record).not.toHaveProperty('resource');
  });
});
test('MS03 another HIDE is NO_CHANGE preserving first attribution without incrementing sequence',async()=>{
  await hide();const before=await facts(),value=input(),r=await hide(value,admin);expect(r.command).toMatchObject({result:'NO_CHANGE',appliedRevision:null,appliedEventSeq:null});
  const after=await facts();for(const table of ['ClassSession','ClassMessage','ClassChange'])expect(after[table]).toEqual(before[table]);
  for(const table of ['ClassCommand','ClassAuditEvent'])expect(after[table]).toHaveLength((before[table] as unknown[]).length+1);
  const stable=await facts();expect((await hide(value,admin)).command).toMatchObject({replayed:true,result:'NO_CHANGE'});expect(await facts()).toEqual(stable);
});
test('MS04 FINISHED allows HIDE and reprojects an old SEND receipt as a tombstone',async()=>{
  const value={commandId:randomUUID(),text:'Original interno T066'};messageId=(await send(value)).resource.id;
  await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE id=$1`,[classId]);
  await hide();const replay=await send(value);expect(replay.command.replayed).toBe(true);expect(replay.resource).toMatchObject({hidden:true});expect(replay.resource).not.toHaveProperty('text');
});
test('MS05 a fresh HIDE uses one effect even when two identical intents arrive concurrently',async()=>{
  const value=input(),results=await Promise.all([hide(value),hide(value)]);expect(results.map(r=>r.command.replayed).sort()).toEqual([false,true]);
  expect((await f.pool.query('SELECT "lastEventSeq"::text AS seq FROM "ClassSession" WHERE id=$1',[classId])).rows[0].seq).toBe('2');
});
test('MS06 changed message or cross-operation identity conflicts without effects',async()=>{
  const value=input();await hide(value);const other=(await send()).resource.id,before=await facts();
  await expect(hide(value,teacher,classId,other)).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'});expect(await facts()).toEqual(before);
  const own={commandId:randomUUID(),text:'Mensaje del docente'};const sent=await send(own,teacher);const stable=await facts();
  await expect(hide({commandId:own.commandId},teacher,classId,sent.resource.id)).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'});expect(await facts()).toEqual(stable);
});
test('MS07 foreign or missing messages reject without ledger or sequence effects',async()=>{
  const before=await facts();await expect(hide(input(),teacher,classId,randomUUID())).rejects.toMatchObject({code:'NOT_FOUND'});
  const foreign=(await f.seedMessage(f.otherLive.id,f.otherStudent.userId)).id;
  await expect(hide(input(),teacher,classId,foreign)).rejects.toMatchObject({code:'NOT_FOUND'});expect(await facts()).toEqual(before);
});
test('MS08 READ, student and escaped transaction capabilities cannot hide',async()=>{
  const before=await facts();let escaped!:ReturnType<typeof createClassModerationStore>;
  await api.transaction(teacher,permission(teacher),{kind:'CLASS',id:classId},'READ',async c=>{
    escaped=createClassModerationStore(c);await expect(escaped.hide(classId,messageId,input())).rejects.toMatchObject({code:'FORBIDDEN'});
    await expect(escaped.hide(f.otherLive.id,messageId,input())).rejects.toMatchObject({code:'NOT_FOUND'});
  });
  await expect(escaped.hide(classId,messageId,input())).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
  await expect(hide(input(),student)).rejects.toMatchObject({code:'FORBIDDEN'});expect(await facts()).toEqual(before);
});
test('MS09 reassigned manager is denied before a replay; the current administrator retains access',async()=>{
  const value=input();await hide(value);const before=await facts();
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.otherTeacher.userId]);
  await expect(hide(value)).rejects.toMatchObject({code:'NOT_FOUND'});expect(await facts()).toEqual(before);expect((await hide(input(),admin)).command.result).toBe('NO_CHANGE');
});
test('MS10 audit failure rolls back hidden triple, sequence, event and receipt together',async()=>{
  const before=await facts();await f.isolated.ownerQuery(`CREATE FUNCTION reject_hide_store_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic audit failure'; END $$; CREATE TRIGGER hide_store_audit_failure BEFORE INSERT ON "ClassAuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_hide_store_audit();`);
  try{await expect(hide()).rejects.toBeDefined();expect(await facts()).toEqual(before);}
  finally{await f.isolated.ownerQuery('DROP TRIGGER hide_store_audit_failure ON "ClassAuditEvent"; DROP FUNCTION reject_hide_store_audit();');}
});
test('MS11 lost COMMIT acknowledgement does not retry the callback and replay recovers the hidden receipt',async()=>{
  const value=input(),client=await f.pool.connect(),original=client.query.bind(client);let commits=0,callbacks=0;
  const connect=vi.spyOn(f.pool,'connect').mockImplementation((async()=>client) as typeof f.pool.connect),release=vi.spyOn(client,'release').mockImplementation(()=>{});
  const query=vi.spyOn(client,'query').mockImplementation((async(...args:unknown[])=>{const result=await Reflect.apply(original,client,args);if(args[0]==='COMMIT'){commits++;throw Object.assign(new Error('Synthetic lost acknowledgement'),{code:'ECONNRESET'});}return result;}) as typeof client.query);
  try{await expect(api.transaction(teacher,permission(teacher),{kind:'CLASS',id:classId},'WRITE',c=>{callbacks++;return createClassModerationStore(c).hide(classId,messageId,value);})).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});expect(commits).toBe(1);expect(callbacks).toBe(1);}
  finally{query.mockRestore();release.mockRestore();connect.mockRestore();client.release();}
  const r=await hide(value);expect(r.command.replayed).toBe(true);expect(r.resource).toMatchObject({hidden:true});expect(r.resource).not.toHaveProperty('text');
});
test('MS12 counter overflow rolls back while already hidden NO_CHANGE needs no new sequence',async()=>{
  await f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"=9223372036854775807 WHERE id=$1',[classId]);const before=await facts();
  await expect(hide()).rejects.toMatchObject({code:'CLASS_STATE_CONFLICT'});expect(await facts()).toEqual(before);
  // Use another class: the counter guard never permits rewinding the first.
  await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE id=$1`,[classId]);
  classId=(await f.seedClass('LIVE',f.groupId)).id;messageId=(await send()).resource.id;await hide();
  await f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"=9223372036854775807 WHERE id=$1',[classId]);expect((await hide()).command.result).toBe('NO_CHANGE');
});
test('MS13 closed input rejects unknown fields and malformed IDs with no changes',async()=>{
  const before=await facts();for(const value of [{commandId:randomUUID(),text:'No original'},{commandId:'bad'},{}])await expect(hide(value as ClassHideInput)).rejects.toMatchObject({code:'VALIDATION_ERROR'});
  expect(await facts()).toEqual(before);
});
test('MS14 cancelled/prepared class is not a moderation capability, including an admin',async()=>{
  for(const state of ['PREPARED','CANCELLED'] as const){const id=(await f.seedClass(state,f.groupId)).id;await expect(hide(input(),admin,id)).rejects.toMatchObject({code:state==='CANCELLED'?'NOT_FOUND':'CLASS_STATE_CONFLICT'});}
});
test('MS15 read serialization never exposes originals to the manager after HIDE commits',async()=>{
  await hide();await projections();const before=await facts();await projections();expect(await facts()).toEqual(before);
});
