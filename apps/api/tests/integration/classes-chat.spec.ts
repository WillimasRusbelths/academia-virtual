import { randomUUID } from 'node:crypto';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll,afterEach,beforeAll,beforeEach,expect,test,vi } from 'vitest';
import { classesTemporalFixture,type ClassesTemporalFixture } from '../support/classes-temporal.js';
import { us1Http } from '../support/us1-http.js';
import { financialFingerprint } from '../support/enrollment-maintenance.js';
import { SecurityEvents } from '../../src/infrastructure/logging/security-events.js';
import { createClassesFoundation } from '../../src/app.module.js';
import { PostgresSessionStore } from '../../src/modules/identity/infrastructure/session-store.js';
import type { ClassCommandResponse,ClassMessageView } from '../../src/modules/classes/public/classes.js';

// T042: real composition and PostgreSQL. A missing GET handler fails the
// positive gate before any negative test; no permissive test controller.
let f:ClassesTemporalFixture,http:Awaited<ReturnType<typeof us1Http>>,classId:string,financial:string;
let directory:string|undefined,logs:SecurityEvents|undefined;
beforeAll(async()=>{
  f=await classesTemporalFixture();await f.set(f.confirmedAt+1n);financial=await financialFingerprint(f.pool);
  directory=mkdtempSync(path.join(tmpdir(),'classes-chat-'));logs=new SecurityEvents(directory);
  http=await us1Http({context:f,clock:f.clock},f.environment.appOrigin,logs);
  expect((await request('GET','/groups',undefined,f.admin.secret)).status,'Existing classes routes must exist').toBe(200);
},120000);
beforeEach(async()=>{
  await f.set(f.confirmedAt+1n);
  await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE "groupId"=$1 AND state='LIVE'`,[f.groupId]);
  classId=(await f.seedClass('LIVE',f.groupId)).id;
  const response=await request('GET',route());
  expect(response.status,'T048 pending: real GET messages must exist before testing chat denials').toBe(200);
  expect((await response.json()).data.items).toEqual([]);
});
afterEach(async()=>{
  if(!f)return;
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.teacher.userId]);
  await f.pool.query('UPDATE "Session" SET "revokedAt"=NULL WHERE id=$1',[f.student.sessionId]);
});
afterAll(async()=>{
  try{if(f&&financial)expect(await financialFingerprint(f.pool)).toBe(financial);}
  finally{try{await http?.close();}finally{try{await f?.cleanup();}finally{
    logs?.onApplicationShutdown();if(directory&&path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});
  }}}
});
const route=(id=classId)=>`/sessions/${id}/messages`;
const input=(text='Pregunta ficticia')=>({commandId:randomUUID(),text});
function request(method:'GET'|'POST',target:string,body?:unknown,secret=f.student.secret,overrides:Record<string,string|undefined>={}) {
  const headers:Record<string,string>=http.headers(secret);
  for(const [key,value]of Object.entries(overrides)){if(value===undefined)delete headers[key];else headers[key]=value;}
  return fetch(http.url+'/api/v1/classes'+target,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
}
async function data(response:globalThis.Response,status=200) {
  expect(response.status).toBe(status);expect(response.headers.get('cache-control')).toContain('no-store');
  const body=await response.json();expect(Object.keys(body)).toEqual(['data']);return body.data;
}
async function confirmed(response:globalThis.Response,status=201):Promise<ClassCommandResponse<ClassMessageView>> {
  const r=await data(response,status);expect(Object.keys(r).sort()).toEqual(['command','resource']);
  expect(Object.keys(r.command).sort()).toEqual(['appliedEventSeq','appliedRevision','id','replayed','result']);
  expect(Object.keys(r.resource).sort()).toEqual((r.resource.hidden?['acceptedAt','author','hidden','id','messageSeq','viewVersion']:['acceptedAt','author','hidden','id','messageSeq','text','viewVersion']).sort());
  expect(Object.keys(r.resource.author).sort()).toEqual(['id','name','role']);expect(r.resource.acceptedAt).toMatch(/\.\d{6}Z$/);
  return r;
}
async function rejected(response:globalThis.Response,status:number,code:string) {
  expect(response.status).toBe(status);const body=await response.json();expect(body).not.toHaveProperty('data');
  expect(body.error).toMatchObject({code,requestId:expect.any(String),message:expect.any(String)});return body.error;
}
async function effects() {
  const result:Record<string,number>={};for(const table of ['ClassMessage','ClassChange','ClassCommand','ClassAuditEvent']){
    result[table]=(await f.pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE "classId"=$1`,[classId])).rows[0].n;
  }return result;
}
const one={ClassMessage:1,ClassChange:1,ClassCommand:1,ClassAuditEvent:1};
const zero={ClassMessage:0,ClassChange:0,ClassCommand:0,ClassAuditEvent:0};
async function finish(){await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE id=$1`,[classId]);}

test.each(['student','teacher','admin'] as const)('CH01 %s sends one closed inert projection with atomic message/event/receipt/audit',async actor=>{
  const payload=input(' \u00a0 <script>literal</script>\nPregunta 🎓 \u3000'),before=(await f.pool.query('SELECT revision::text,"updatedAt"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0];
  const r=await confirmed(await request('POST',route(),payload,f[actor].secret));
  expect(r.resource).toMatchObject({hidden:false,text:'<script>literal</script>\nPregunta 🎓',messageSeq:'1',viewVersion:'1',author:{id:f[actor].userId,role:actor.toUpperCase()}});
  expect(r.command).toEqual({id:payload.commandId,replayed:false,result:'APPLIED',appliedRevision:null,appliedEventSeq:'1'});
  expect(await effects()).toEqual(one);
  const session=(await f.pool.query('SELECT revision::text,"updatedAt"::text,"lastEventSeq"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0];
  expect(session).toEqual({...before,lastEventSeq:'1'});
  const event=(await f.pool.query('SELECT type,"messageId","eventSeq"::text FROM "ClassChange" WHERE "classId"=$1',[classId])).rows[0];
  expect(event).toEqual({type:'MESSAGE_SENT',messageId:r.resource.id,eventSeq:'1'});
  const ledger=JSON.stringify((await f.pool.query('SELECT to_jsonb(c) AS row FROM "ClassCommand" c WHERE "classId"=$1',[classId])).rows);
  expect(ledger).not.toContain('literal');
});
test('CH02 replay and own command lookup preserve one original message and one receipt',async()=>{
  const payload=input(),first=await confirmed(await request('POST',route(),payload));
  const replay=await confirmed(await request('POST',route(),payload),200);expect(replay).toEqual({...first,command:{...first.command,replayed:true}});
  expect(await data(await request('GET',`/commands/${payload.commandId}`))).toEqual({result:'APPLIED',response:replay});expect(await effects()).toEqual(one);
  expect(await data(await request('GET',`/commands/${payload.commandId}`,undefined,f.teacher.secret))).toEqual({result:'NOT_CONFIRMED'});
});
test('CH03 a changed text under the same actor/command key conflicts without another effect',async()=>{
  const payload=input();await confirmed(await request('POST',route(),payload));
  await rejected(await request('POST',route(),{...payload,text:'Otro texto'}),409,'IDEMPOTENCY_CONFLICT');expect(await effects()).toEqual(one);
});
test('CH04 concurrent delivery of the same intention commits one message and replays the other response',async()=>{
  const payload=input(),responses=await Promise.all([request('POST',route(),payload),request('POST',route(),payload)]);
  expect(responses.map(r=>r.status).sort()).toEqual([200,201]);
  const results=await Promise.all(responses.map(r=>confirmed(r,r.status)));expect(results.map(r=>r.resource.id)[0]).toBe(results[1].resource.id);expect(await effects()).toEqual(one);
});
test('CH05 two distinct concurrent intentions have ordered unique sequences without changing class revision',async()=>{
  const responses=await Promise.all([request('POST',route(),input('Uno')),request('POST',route(),input('Dos'))]);
  const results=await Promise.all(responses.map(r=>confirmed(r)));expect(results.map(r=>r.resource.messageSeq).sort()).toEqual(['1','2']);
  expect(await effects()).toEqual({ClassMessage:2,ClassChange:2,ClassCommand:2,ClassAuditEvent:2});
});
test('CH06 lost HTTP acknowledgement is recovered by the same command, never another ID',async()=>{
  const payload=input(),lost=await request('POST',route(),payload);expect(lost.status).toBe(201);await lost.body?.cancel();
  const lookup=await data(await request('GET',`/commands/${payload.commandId}`));expect(lookup).toMatchObject({result:'APPLIED',response:{command:{id:payload.commandId,replayed:true}}});
  const replay=await confirmed(await request('POST',route(),payload),200);expect(replay.resource.id).toBe(lookup.response.resource.id);expect(await effects()).toEqual(one);
});
test('CH07 confirmed replay remains readable in FINISHED while new intentions are rejected',async()=>{
  const payload=input();await confirmed(await request('POST',route(),payload));await finish();
  await confirmed(await request('POST',route(),payload),200);await rejected(await request('POST',route(),input('Nuevo')),409,'CLASS_STATE_CONFLICT');expect(await effects()).toEqual(one);
});
test('CH08 replay projects a current tombstone and never restores hidden original text',async()=>{
  const payload=input('Texto original que no debe reaparecer'),first=await confirmed(await request('POST',route(),payload));
  await f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"+1 WHERE id=$1',[classId]);
  await f.pool.query(`UPDATE "ClassMessage" SET "hiddenAt"=clock_timestamp(),"hiddenBy"=$2,"hiddenEventSeq"=2 WHERE id=$1`,[first.resource.id,f.teacher.userId]);
  await f.pool.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","messageId","occurredAt") VALUES ($1,2,'MESSAGE_HIDDEN',$2,$3,clock_timestamp())`,[classId,f.teacher.userId,first.resource.id]);
  const replay=await confirmed(await request('POST',route(),payload),200);expect(replay.resource).toMatchObject({hidden:true,viewVersion:'2'});expect(replay.resource).not.toHaveProperty('text');
  const lookup=await data(await request('GET',`/commands/${payload.commandId}`));expect(lookup.response.resource).not.toHaveProperty('text');expect((await effects()).ClassMessage).toBe(1);
});
test.each(['otherStudent','unEnrolledStudent','reservationStudent','historicalStudent','otherTeacher','previousTeacher'] as const)('CH09 %s never receives or creates a foreign message',async actor=>{
  await rejected(await request('POST',route(),input(),f[actor].secret),404,'NOT_FOUND');expect(await effects()).toEqual(zero);
});
test('CH10 visitor and a disabled account are denied before sending',async()=>{
  for(const secret of ['',f.disabledStudent.secret])await rejected(await request('POST',route(),input(),secret),401,'AUTH_REQUIRED');expect(await effects()).toEqual(zero);
});
test('CH11 expired original enrollment denies replay and command recovery as well as new messages',async()=>{
  const payload=input();await confirmed(await request('POST',route(),payload,f.temporalStudent.secret));await f.set(f.validUntil);
  await rejected(await request('POST',route(),payload,f.temporalStudent.secret),404,'NOT_FOUND');
  await rejected(await request('GET',`/commands/${payload.commandId}`,undefined,f.temporalStudent.secret),404,'NOT_FOUND');expect(await effects()).toEqual(one);
});
test('CH12 revocation denies the next delivery, including a formerly confirmed command',async()=>{
  const payload=input();await confirmed(await request('POST',route(),payload));await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.student.sessionId]);
  await rejected(await request('POST',route(),payload),401,'AUTH_REQUIRED');expect(await effects()).toEqual(one);
});
test('CH13 a former teacher cannot recover authorship-based access after reassignment',async()=>{
  const payload=input();await confirmed(await request('POST',route(),payload,f.teacher.secret));
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.otherTeacher.userId]);
  await rejected(await request('POST',route(),payload,f.teacher.secret),404,'NOT_FOUND');
  await confirmed(await request('POST',route(),input(),f.student.secret));
});
test.each([undefined,'',' \t\n','a\0b','\ud800','x'.repeat(1001),false,{},['texto']])('CH14 rejects invalid text %# without a receipt or event',async text=>{
  await rejected(await request('POST',route(),{commandId:randomUUID(),text}),400,'VALIDATION_ERROR');expect(await effects()).toEqual(zero);
});
test('CH15 body/query are closed and lifecycle revisions cannot be supplied to send',async()=>{
  for(const extra of [{authorId:f.teacher.userId},{expectedRevision:'2'},{classId},{replayed:true}])await rejected(await request('POST',route(),{...input(),...extra}),400,'VALIDATION_ERROR');
  await rejected(await request('POST',route()+'?text=otro',input()),400,'VALIDATION_ERROR');expect(await effects()).toEqual(zero);
});
test.each([{origin:undefined},{origin:'https://foreign.example.invalid'},{'x-csrf-protection':undefined}])('CH16 enforces write provenance %j',async headers=>{
  await rejected(await request('POST',route(),input(),f.student.secret,headers),403,'REQUEST_NOT_ALLOWED');expect(await effects()).toEqual(zero);
});
test('CH17 quota counts all connections, replay consumes no slot, and an expired window admits the rejected intention',async()=>{
  const first=input('Primero');await confirmed(await request('POST',route(),first));for(let i=1;i<10;i++)await confirmed(await request('POST',route(),input('Otro '+i)));
  const eleventh=input('Undécimo'),response=await request('POST',route(),eleventh);await rejected(response,429,'RATE_LIMITED');expect(response.headers.get('retry-after')).toBe('10');
  await confirmed(await request('POST',route(),first),200);expect((await effects()).ClassMessage).toBe(10);
  await f.set(f.confirmedAt+1n+10000000n);await confirmed(await request('POST',route(),eleventh));expect((await effects()).ClassMessage).toBe(11);
});
test('CH18 the last quota slot cannot be consumed twice by concurrent HTTP connections',async()=>{
  for(let i=0;i<9;i++)await confirmed(await request('POST',route(),input('Previo '+i)));
  const responses=await Promise.all([request('POST',route(),input('A')),request('POST',route(),input('B'))]);expect(responses.map(r=>r.status).sort()).toEqual([201,429]);
  await confirmed(responses.find(r=>r.status===201)!);await rejected(responses.find(r=>r.status===429)!,429,'RATE_LIMITED');
  expect(await effects()).toEqual({ClassMessage:10,ClassChange:10,ClassCommand:10,ClassAuditEvent:10});
});
test('CH19 audit failure rolls message, event, receipt and class counter back together',async()=>{
  await f.isolated.ownerQuery(`CREATE FUNCTION reject_chat_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW."classId"='${classId}'::uuid AND NEW.operation::text='SEND' THEN RAISE EXCEPTION 'Synthetic chat audit failure' USING ERRCODE='XX000'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER chat_audit_failure BEFORE INSERT ON "ClassAuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_chat_audit();`);
  await rejected(await request('POST',route(),input()),503,'TEMPORARILY_UNAVAILABLE');expect(await effects()).toEqual(zero);
  expect((await f.pool.query('SELECT "lastEventSeq"::text AS seq FROM "ClassSession" WHERE id=$1',[classId])).rows[0].seq).toBe('0');
});
test('CH20 lost COMMIT acknowledgement is not retried internally and its durable result is recoverable',async()=>{
  const actor=(await new PostgresSessionStore(f.pool).lookup(f.student.secret))!,payload=input(),client=await f.pool.connect(),original=client.query.bind(client);
  let commits=0,callbacks=0;const connect=vi.spyOn(f.pool,'connect').mockImplementation((async()=>client) as typeof f.pool.connect);
  const release=vi.spyOn(client,'release').mockImplementation(()=>{});
  const query=vi.spyOn(client,'query').mockImplementation((async(...args:unknown[])=>{
    const result=await Reflect.apply(original,client,args);if(args[0]==='COMMIT'){commits++;throw Object.assign(new Error('Synthetic lost COMMIT acknowledgement'),{code:'ECONNRESET'});}return result;
  }) as typeof client.query);
  try{
    await expect(createClassesFoundation(f.environment,f.pool).run(actor,'classes:participate-enrolled',{kind:'CLASS',id:classId},'CLASS_WRITE',c=>{callbacks++;return c.chat.send(classId,payload);})).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
    expect(commits).toBe(1);expect(callbacks).toBe(1);
  }finally{query.mockRestore();connect.mockRestore();release.mockRestore();client.release();}
  expect(await effects()).toEqual(one);const lookup=await data(await request('GET',`/commands/${payload.commandId}`));expect(lookup).toMatchObject({result:'APPLIED',response:{command:{id:payload.commandId,replayed:true}}});
  await confirmed(await request('POST',route(),payload),200);expect(await effects()).toEqual(one);
});
test('CH21 own snapshot includes no message from another class and foreign history is denied',async()=>{
  const sent=await confirmed(await request('POST',route(),input())),snapshot=await data(await request('GET',route()));
  expect(snapshot.items.map((message:ClassMessageView)=>message.id)).toEqual([sent.resource.id]);
  await rejected(await request('GET',route(f.otherLive.id)),404,'NOT_FOUND');
});
test.each([undefined,'not-a-uuid',{}])('CH22 invalid command identity %# is rejected before effects',async commandId=>{
  await rejected(await request('POST',route(),{commandId,text:'Pregunta válida'}),400,'VALIDATION_ERROR');expect(await effects()).toEqual(zero);
});
test('CH23 an actor cannot reuse a SEND key for a lifecycle command',async()=>{
  const payload=input();await confirmed(await request('POST',route(),payload,f.teacher.secret));
  await rejected(await request('POST',`/sessions/${classId}/finish`,{commandId:payload.commandId,expectedRevision:'2'},f.teacher.secret),409,'IDEMPOTENCY_CONFLICT');
  expect((await f.pool.query('SELECT state FROM "ClassSession" WHERE id=$1',[classId])).rows[0].state).toBe('LIVE');expect(await effects()).toEqual(one);
});
test.each(['prepared','finished','cancelled'] as const)('CH24 %s never accepts a new message',async state=>{
  await rejected(await request('POST',route(f[state].id),input()),state==='cancelled'?404:409,state==='cancelled'?'NOT_FOUND':'CLASS_STATE_CONFLICT');
  expect(await effects()).toEqual(zero);
});
