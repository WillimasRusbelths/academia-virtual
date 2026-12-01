import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {io,type Socket} from 'socket.io-client';
import {afterAll,afterEach,beforeAll,beforeEach,expect,test} from 'vitest';
import {classesChatFixture,type ClassesChatFixture} from '../support/classes-chat-fixture.js';
import {PostgresSessionStore} from '../../src/modules/identity/infrastructure/session-store.js';
import type {createClassesFoundation} from '../../src/app.module.js';
import type {SessionActor} from '../../src/modules/authorization/public/session.js';
import {createClassRestrictionStore} from '../../src/modules/classes/infrastructure/restriction-store.js';

// T067/T068 real composition, PostgreSQL and Socket.IO; invoke the application
// port directly until the HTTP write routes arrive in T069. Existing GETs are real.
let s:ClassesChatFixture,api:ReturnType<typeof createClassesFoundation>,classId:string,teacher:SessionActor,admin:SessionActor,student:SessionActor;
const sockets:Socket[]=[],notices=new Map<Socket,unknown[]>();
const input=(expectedRevision='0')=>({commandId:randomUUID(),expectedRevision});
const mute=(value=input(),target=s.f.student.userId,actor=teacher)=>api.moderation.mute(actor,classId,target,value);
const unmute=(value=input('1'),target=s.f.student.userId,actor=teacher)=>api.moderation.unmute(actor,classId,target,value);
beforeAll(async()=>{
  s=await classesChatFixture('socket');api=s.http.app.get('CLASSES_FOUNDATION');
  const sessions=new PostgresSessionStore(s.f.pool);teacher=(await sessions.lookup(s.f.teacher.secret))!;admin=(await sessions.lookup(s.f.admin.secret))!;student=(await sessions.lookup(s.f.student.secret))!;
},120000);
beforeEach(async()=>{classId=await s.freshClass();});
afterEach(async()=>{for(const socket of sockets.splice(0)){socket.removeAllListeners();socket.disconnect();}notices.clear();await s.restore();});
afterAll(async()=>{await s?.cleanup();});
async function data(route:string,secret=s.f.student.secret){const r=await s.request('GET',route,undefined,secret);expect(r.status).toBe(200);return (await r.json()).data;}
const history=(secret=s.f.student.secret)=>data(`/sessions/${classId}/messages`,secret);
const lookup=(commandId:string,secret=s.f.teacher.secret)=>data(`/commands/${commandId}`,secret);
const send=(actor=student,text='Pregunta ficticia')=>api.chat.send(actor,classId,{commandId:randomUUID(),text});
async function facts(){
  const rows:Record<string,unknown>={};for(const table of ['ClassSession','ClassStudentRestriction','ClassChange','ClassCommand','ClassAuditEvent']){
    rows[table]=(await s.f.pool.query(`SELECT to_jsonb(t) AS row FROM "${table}" t WHERE ${table==='ClassSession'?'id':'"classId"'}=$1 ORDER BY to_jsonb(t)::text`,[classId])).rows;
  }return rows;
}
function event(socket:Socket){
  return new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{socket.off('sync.required',done);reject(new Error('Expected empty class notice did not arrive.'));},7000);
    const done=()=>{clearTimeout(timer);resolve();};socket.once('sync.required',done);});
}
async function connect(secret=s.f.student.secret,id=classId){
  const response=await s.request('POST',`/sessions/${id}/socket-tickets`,{},secret);expect(response.status).toBe(200);const {data:ticket}=await response.json();
  const socket=io(s.http.url+'/classes',{path:'/api/v1/classes/socket.io',transports:['websocket'],forceNew:true,reconnection:false,autoConnect:false,timeout:2500,
    extraHeaders:{Origin:s.http.origin,Cookie:`${s.http.cookie.name}=${secret}`},auth:{classId:id,ticket:ticket.ticket}});
  sockets.push(socket);notices.set(socket,[]);socket.on('sync.required',p=>notices.get(socket)?.push(p));const first=event(socket);void first.catch(()=>{});
  await new Promise<void>((resolve,reject)=>{const timer=setTimeout(failed,4000);function cleanup(){clearTimeout(timer);socket.off('connect_error',failed);socket.off('connect',done);}function done(){cleanup();resolve();}function failed(){cleanup();reject(new Error('Positive class socket admission failed; transport details omitted.'));}socket.once('connect',done);socket.once('connect_error',failed);socket.connect();});
  await first;notices.set(socket,[]);return socket;
}
test.each(['teacher','admin'] as const)('RS01 %s persists restriction/event/receipt/audit, changes only this class and restores sending',async actor=>{
  const manager=actor==='teacher'?teacher:admin,metadata=(await s.f.pool.query('SELECT revision::text,"updatedAt"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0];
  const r=await mute(input(),s.f.student.userId,manager);expect(r.resource).toEqual({studentId:s.f.student.userId,muted:true,revision:'1',viewVersion:'1'});expect(r.command).toMatchObject({result:'APPLIED',appliedRevision:'1',appliedEventSeq:'1'});
  const row=(await s.f.pool.query('SELECT "updatedBy",(extract(epoch FROM "updatedAt")*1000000)::numeric(30,0)::text AS at FROM "ClassStudentRestriction" WHERE "classId"=$1',[classId])).rows[0];expect(row).toEqual({updatedBy:manager.userId,at:(s.f.confirmedAt+1n).toString()});
  for(const table of ['ClassChange','ClassCommand','ClassAuditEvent'])expect((await s.f.pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE "classId"=$1`,[classId])).rows[0].n).toBe(1);
  await expect(send()).rejects.toMatchObject({code:'CHAT_MUTED'});expect((await history()).ownRestriction).toMatchObject({muted:true});
  const restored=await unmute(input('1'),s.f.student.userId,manager);expect(restored.resource).toMatchObject({muted:false,revision:'2',viewVersion:'2'});await send();
  expect((await s.f.pool.query('SELECT revision::text,"updatedAt"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0]).toEqual(metadata);
});
test('RS02 absent UNMUTE keeps virtual zero with receipt/audit but no restriction or event',async()=>{
  const value=input(),r=await unmute(value);expect(r.resource).toEqual({studentId:s.f.student.userId,muted:false,revision:'0',viewVersion:'0'});expect(r.command).toMatchObject({result:'NO_CHANGE',appliedRevision:null,appliedEventSeq:null});
  const before=await facts();expect(before.ClassStudentRestriction).toEqual([]);expect(before.ClassChange).toEqual([]);expect((await unmute(value)).command.replayed).toBe(true);expect(await facts()).toEqual(before);
  expect((await lookup(value.commandId)).response.resource).toEqual(r.resource);
});
test('RS03 NO_CHANGE preserves attribution, event counter and revision; stale revision is still a conflict',async()=>{
  await mute();const before=await facts(),r=await mute(input('1'),s.f.student.userId,admin);expect(r.command).toMatchObject({result:'NO_CHANGE',appliedRevision:'1',appliedEventSeq:null});const after=await facts();
  for(const table of ['ClassSession','ClassStudentRestriction','ClassChange'])expect(after[table]).toEqual(before[table]);
  const stable=await facts();await expect(mute(input('0'))).rejects.toMatchObject({code:'CLASS_VERSION_CONFLICT'});expect(await facts()).toEqual(stable);
});
test('RS04 replay and GET command keep the original receipt but project the current restriction',async()=>{
  const value=input(),first=await mute(value);await unmute();const before=await facts(),replay=await mute(value),read=await lookup(value.commandId);
  expect(replay.command).toEqual({...first.command,replayed:true});expect(replay.resource).toMatchObject({muted:false,revision:'2'});expect(read.response).toEqual(replay);expect(await facts()).toEqual(before);
  expect(await lookup(value.commandId,s.f.admin.secret)).toEqual({result:'NOT_CONFIRMED'});
});
test('RS05 old change events expose the current restriction and students only receive their own',async()=>{
  await mute();await unmute();const second=input();await mute(second,s.f.secondStudent.userId);
  const manager=await data(`/sessions/${classId}/changes?after=0`,s.f.teacher.secret);expect(manager.items.filter((i:{restriction:{studentId:string}})=>i.restriction.studentId===s.f.student.userId).map((i:{restriction:unknown})=>i.restriction)).toEqual([expect.objectContaining({muted:false,revision:'2'}),expect.objectContaining({muted:false,revision:'2'})]);
  const own=await data(`/sessions/${classId}/changes?after=0`);expect(own.items).toHaveLength(2);expect(own.nextCursor).toBe('3');expect(JSON.stringify(own)).not.toContain(s.f.secondStudent.userId);
  const snapshot=await history();expect(snapshot).not.toHaveProperty('restrictions');expect(JSON.stringify(snapshot.ownRestriction)).not.toMatch(/updatedBy|updatedAt|reason|status|email/i);
});
test.each(['teacher','admin','unEnrolledStudent','disabledStudent','otherStudent'] as const)('RS06 target %s is not an eligible current student of this group',async target=>{
  const before=await facts();for(const action of [api.moderation.mute,api.moderation.unmute])await expect(action(teacher,classId,s.f[target].userId,input())).rejects.toMatchObject({code:'NOT_FOUND'});expect(await facts()).toEqual(before);
});
test('RS07 target expiration is exact and also invalidates replay and GET command recovery',async()=>{
  const value=input();await mute(value,s.f.temporalStudent.userId);await s.f.set(s.f.validUntil-1n);expect((await mute(value,s.f.temporalStudent.userId)).command.replayed).toBe(true);
  await s.f.set(s.f.validUntil);await expect(mute(value,s.f.temporalStudent.userId)).rejects.toMatchObject({code:'NOT_FOUND'});
  const r=await s.request('GET',`/commands/${value.commandId}`,undefined,s.f.teacher.secret);expect(r.status).toBe(404);await r.body?.cancel();await s.f.set(s.f.confirmedAt+1n);
});
test('RS08 current responsibility is required before replay and lookup',async()=>{
  const value=input();await mute(value);const before=await facts();await s.f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[s.f.groupId,s.f.otherTeacher.userId]);
  await expect(mute(value)).rejects.toMatchObject({code:'NOT_FOUND'});const r=await s.request('GET',`/commands/${value.commandId}`,undefined,s.f.teacher.secret);expect(r.status).toBe(404);await r.body?.cancel();expect(await facts()).toEqual(before);
});
test('RS09 a CLASS-only, READ, mismatched or expired capability cannot modify a restriction',async()=>{
  const permission='classes:manage-own' as const;
  await api.transaction(teacher,permission,{kind:'CLASS',id:classId},'WRITE',async c=>{await expect(createClassRestrictionStore(c).mute(classId,s.f.student.userId,input())).rejects.toMatchObject({code:'NOT_FOUND'});});
  let escaped!:ReturnType<typeof createClassRestrictionStore>;
  await api.transaction(teacher,permission,{kind:'STUDENT',classId,studentId:s.f.student.userId},'READ',async c=>{escaped=createClassRestrictionStore(c);await expect(escaped.mute(classId,s.f.student.userId,input())).rejects.toMatchObject({code:'FORBIDDEN'});});
  await expect(escaped.mute(classId,s.f.student.userId,input())).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
  await api.transaction(teacher,permission,{kind:'STUDENT',classId,studentId:s.f.student.userId},'WRITE',async c=>{await expect(createClassRestrictionStore(c).mute(classId,s.f.secondStudent.userId,input())).rejects.toMatchObject({code:'NOT_FOUND'});});
});
test('RS10 no student role, unknown field or noncanonical revision may initiate moderation',async()=>{
  await expect(api.moderation.mute(student,classId,s.f.secondStudent.userId,input())).rejects.toMatchObject({code:'FORBIDDEN'});
  for(const expectedRevision of [0,'00','1\n',' 1','9223372036854775808'])await expect(api.moderation.mute(teacher,classId,s.f.student.userId,{...input(),expectedRevision})).rejects.toMatchObject({code:'VALIDATION_ERROR'});
  await expect(api.moderation.mute(teacher,classId,s.f.student.userId,{...input(),reason:'private'})).rejects.toMatchObject({code:'VALIDATION_ERROR'});
});
test('RS11 same intention is idempotent, changed target or operation conflicts',async()=>{
  const value=input(),both=await Promise.all([mute(value),mute(value)]);expect(both.map(r=>r.command.replayed).sort()).toEqual([false,true]);
  const before=await facts();await expect(mute(value,s.f.secondStudent.userId)).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'});await expect(unmute({...value,expectedRevision:'1'})).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'});expect(await facts()).toEqual(before);
});
test('RS12 FINISHED rejects new restriction intentions but preserves historical reads and authorized replay',async()=>{
  const value=input();await mute(value);await api.management.finish(teacher,classId,{...input('2')});
  const before=await facts();await expect(unmute()).rejects.toMatchObject({code:'CLASS_STATE_CONFLICT'});expect((await mute(value)).command.replayed).toBe(true);expect((await lookup(value.commandId)).response.resource.muted).toBe(true);expect((await history()).session.state).toBe('FINISHED');expect(await facts()).toEqual(before);
});
test('RS13 another class does not inherit the restriction',async()=>{await mute();classId=await s.freshClass();expect((await history()).ownRestriction).toBeNull();await send();});
test('RS14 audit failure rolls back restriction, event, receipt and counter',async()=>{
  const before=await facts();await s.f.isolated.ownerQuery(`CREATE FUNCTION reject_restriction_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic audit failure'; END $$; CREATE TRIGGER restriction_audit_failure BEFORE INSERT ON "ClassAuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_restriction_audit();`);
  try{await expect(mute()).rejects.toBeDefined();expect(await facts()).toEqual(before);}finally{await s.f.isolated.ownerQuery('DROP TRIGGER restriction_audit_failure ON "ClassAuditEvent"; DROP FUNCTION reject_restriction_audit();');}
});
test('RS15 MUTE/UNMUTE/HIDE produce only empty post-commit notices on all same-account sockets',async()=>{
  const one=await connect(),two=await connect(),sent=await send();await pause(100);notices.set(one,[]);notices.set(two,[]);
  for(const change of [()=>mute(),()=>unmute(),()=>api.moderation.hide(teacher,classId,sent.resource.id,{commandId:randomUUID()})]){
    const waits=[event(one),event(two)];await change();await Promise.all(waits);for(const socket of [one,two])for(const payload of notices.get(socket)??[])expect(payload).toEqual({});
  }
  expect(one.connected&&two.connected).toBe(true);
});
test('RS16 silence blocks sends while preserving reading, video access and every class socket connection',async()=>{
  const one=await connect(),two=await connect(),video=await data(`/sessions/${classId}/video`);await mute();
  for(let i=0;i<2;i++){const response=await s.request('POST',`/sessions/${classId}/messages`,{commandId:randomUUID(),text:'Bloqueado'});expect(response.status).toBe(409);await response.body?.cancel();}
  expect((await history()).ownRestriction.muted).toBe(true);expect(await data(`/sessions/${classId}/video`)).toEqual(video);expect(one.connected&&two.connected).toBe(true);const third=await connect();expect(third.connected).toBe(true);
});
test('RS17 replay, NO_CHANGE and rolled-back changes emit no new notice in a quiet observation window',async()=>{
  const socket=await connect(),value=input(),notice=event(socket);await mute(value);await notice;notices.set(socket,[]);
  await mute(value);await mute(input('1'));await expect(unmute(input('0'))).rejects.toMatchObject({code:'CLASS_VERSION_CONFLICT'});await pause(200);expect(notices.get(socket)).toEqual([]);
});
test('RS18 composed HIDE and command lookup reproject a tombstone, never its original',async()=>{
  const sent=await send(student,'Original privado ficticio'),value={commandId:randomUUID()};await api.moderation.hide(teacher,classId,sent.resource.id,value);
  const r=await lookup(value.commandId);expect(r.response.resource).toMatchObject({hidden:true});expect(r.response.resource).not.toHaveProperty('text');expect(JSON.stringify(await history(s.f.teacher.secret))).not.toContain('Original privado ficticio');
});
test('RS19 an exhausted counter still permits NO_CHANGE; stale revisions take precedence without mutations',async()=>{
  await mute();await s.f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"=9223372036854775807 WHERE id=$1',[classId]);
  const r=await mute(input('1'));expect(r.command.result).toBe('NO_CHANGE');const before=await facts();
  await expect(unmute(input('0'))).rejects.toMatchObject({code:'CLASS_VERSION_CONFLICT'});await expect(unmute(input('1'))).rejects.toMatchObject({code:'CLASS_STATE_CONFLICT'});expect(await facts()).toEqual(before);
});
test('RS20 disabling a target invalidates replay/lookup without changing persisted restriction',async()=>{
  const value=input();await mute(value);const before=await facts();
  await s.f.pool.query(`UPDATE "User" SET status='DISABLED',"disabledAt"=clock_timestamp() WHERE id=$1`,[s.f.student.userId]);
  try{await expect(mute(value)).rejects.toMatchObject({code:'NOT_FOUND'});const r=await s.request('GET',`/commands/${value.commandId}`,undefined,s.f.teacher.secret);expect(r.status).toBe(404);await r.body?.cancel();expect(await facts()).toEqual(before);}
  finally{await s.f.pool.query(`UPDATE "User" SET status='ACTIVE',"disabledAt"=NULL WHERE id=$1`,[s.f.student.userId]);}
});
