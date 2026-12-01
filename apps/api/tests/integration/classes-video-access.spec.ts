import { randomUUID } from 'node:crypto';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach,beforeEach,expect,test,vi } from 'vitest';
import { classesTemporalFixture,type ClassesTemporalFixture } from '../support/classes-temporal.js';
import { us1Http } from '../support/us1-http.js';
import { financialFingerprint } from '../support/enrollment-maintenance.js';
import { SecurityEvents } from '../../src/infrastructure/logging/security-events.js';
import type { ClassCommandResponse,ClassVideoReferenceView } from '../../src/modules/classes/public/classes.js';

// T036: real HTTP/PG, synthetic facts only. A positive reference-route probe
// prevents a missing handler's 404 from passing any authorization negative.
const videoId='test_id0001',otherVideoId='test_id0002';
let f:ClassesTemporalFixture,http:Awaited<ReturnType<typeof us1Http>>;
let financialBefore:string|undefined,directory:string|undefined,logs:SecurityEvents|undefined;
beforeEach(async()=>{
  f=await classesTemporalFixture();await f.set(f.confirmedAt+1n);
  financialBefore=await financialFingerprint(f.pool);
  directory=mkdtempSync(path.join(tmpdir(),'classes-video-access-'));logs=new SecurityEvents(directory);
  http=await us1Http({context:f,clock:f.clock},f.environment.appOrigin,logs);
  expect((await request('GET','/groups',undefined,f.admin.secret)).status,'Existing classes routes must be installed').toBe(200);
},120000);
afterEach(async()=>{
  try{if(f&&financialBefore)expect(await financialFingerprint(f.pool)).toBe(financialBefore);}
  finally{try{await http?.close();}finally{try{await f?.cleanup();}finally{
    logs?.onApplicationShutdown();if(directory&&path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});
    f=undefined!;http=undefined!;financialBefore=undefined;directory=undefined;logs=undefined;
  }}}
});
function request(method:'GET'|'PUT'|'POST',route:string,body?:unknown,secret=f.teacher.secret,overrides:Record<string,string|undefined>={}) {
  const headers:Record<string,string>=http.headers(secret);
  for(const [key,value] of Object.entries(overrides)){if(value===undefined)delete headers[key];else headers[key]=value;}
  return fetch(http.url+'/api/v1/classes'+route,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
}
const reference=(id=f.prepared.id)=>`/sessions/${id}/video-reference`;
const access=(id=f.live.id)=>`/sessions/${id}/video`;
const input=(expectedRevision='0',value:string|null=videoId)=>({commandId:randomUUID(),expectedRevision,videoId:value});
async function installed(id=f.prepared.id){expect((await request('GET',reference(id))).status,'T037 pending: GET video-reference must exist before testing negatives').toBe(200);}
async function data(response:globalThis.Response){expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toContain('no-store');
  const body=await response.json();expect(Object.keys(body)).toEqual(['data']);return body.data;}
async function confirmed(response:globalThis.Response):Promise<ClassCommandResponse<ClassVideoReferenceView>> {
  const value=await data(response);expect(Object.keys(value).sort()).toEqual(['command','resource']);
  expect(Object.keys(value.resource).sort()).toEqual(['classId','provider','revision','updatedAt','videoId']);
  expect(Object.keys(value.command).sort()).toEqual(['appliedEventSeq','appliedRevision','id','replayed','result']);return value;
}
async function rejected(response:globalThis.Response,status:number,code:string){expect(response.status).toBe(status);const body=await response.json();
  expect(body).not.toHaveProperty('data');expect(body.error).toMatchObject({code,requestId:expect.any(String),message:expect.any(String)});return body.error;}
async function counts(id=f.prepared.id){const result:Record<string,number>={};for(const table of ['ClassVideoReference','ClassChange','ClassCommand','ClassAuditEvent']){
  result[table]=(await f.pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE "classId"=$1`,[id])).rows[0].n;
}return result;}
async function metadata(id=f.prepared.id){return (await f.pool.query('SELECT title,description,state,revision::text,"createdAt"::text,"updatedAt"::text,"createdBy","updatedBy" FROM "ClassSession" WHERE id=$1',[id])).rows[0];}
async function seedReference(id=f.live.id){
  // Read-side fixture, not an alternative command implementation or provider call.
  // The reference predates all six boundary probes. A later fixture timestamp
  // would exercise clock regression instead of the original enrollment start.
  await f.pool.query(`INSERT INTO "ClassVideoReference" ("classId","videoId","updatedBy","updatedAt") VALUES ($1,$2,$3,TIMESTAMPTZ 'epoch'+($4::text||' microseconds')::interval)`,[id,videoId,f.teacher.userId,f.base.toString()]);
}

test('VR01 absent configuration is a closed virtual revision zero, without creating a row',async()=>{
  expect(await data(await request('GET',reference()))).toEqual({classId:f.prepared.id,provider:'YOUTUBE_DEMO',videoId:null,revision:'0',updatedAt:null});
  expect((await counts()).ClassVideoReference).toBe(0);
});
test.each(['teacher','admin'] as const)('VR02 %s configures PREPARED with atomic facts and unchanged class metadata',async actor=>{
  await installed();const before=await metadata(),payload=input(),result=await confirmed(await request('PUT',reference(),payload,f[actor].secret));
  expect(result.resource).toMatchObject({classId:f.prepared.id,provider:'YOUTUBE_DEMO',videoId,revision:'1'});expect(result.resource.updatedAt).toMatch(/\.\d{6}Z$/);
  expect(result.command).toEqual({id:payload.commandId,replayed:false,result:'APPLIED',appliedRevision:'1',appliedEventSeq:'1'});
  expect(await metadata()).toEqual(before);expect(await counts()).toEqual({ClassVideoReference:1,ClassChange:1,ClassCommand:1,ClassAuditEvent:1});
  expect((await f.pool.query('SELECT "updatedBy" FROM "ClassVideoReference" WHERE "classId"=$1',[f.prepared.id])).rows[0].updatedBy).toBe(f[actor].userId);
  expect((await f.pool.query('SELECT type FROM "ClassChange" WHERE "classId"=$1',[f.prepared.id])).rows).toEqual([{type:'VIDEO_REFERENCE_CHANGED'}]);
});
test('VR03 null on absent reference is NO_CHANGE with receipt/audit and no row/event',async()=>{
  await installed();const result=await confirmed(await request('PUT',reference(),input('0',null)));
  expect(result.resource).toEqual({classId:f.prepared.id,provider:'YOUTUBE_DEMO',videoId:null,revision:'0',updatedAt:null});
  expect(result.command).toMatchObject({result:'NO_CHANGE',appliedRevision:null,appliedEventSeq:null});
  expect(await counts()).toEqual({ClassVideoReference:0,ClassChange:0,ClassCommand:1,ClassAuditEvent:1});
});
test('VR04 same ID is NO_CHANGE without changing attribution or timestamps',async()=>{
  await installed();await confirmed(await request('PUT',reference(),input()));const before=await data(await request('GET',reference()));
  const result=await confirmed(await request('PUT',reference(),input('1'),f.admin.secret));expect(result.resource).toEqual(before);
  expect(result.command).toMatchObject({result:'NO_CHANGE',appliedRevision:'1',appliedEventSeq:null});
  expect((await counts()).ClassChange).toBe(1);expect((await counts()).ClassAuditEvent).toBe(2);
  expect((await f.pool.query('SELECT "updatedBy" FROM "ClassVideoReference" WHERE "classId"=$1',[f.prepared.id])).rows[0].updatedBy).toBe(f.teacher.userId);
});
test('VR05 clear retains the row; clearing twice is NO_CHANGE',async()=>{
  await installed();await confirmed(await request('PUT',reference(),input()));
  const cleared=await confirmed(await request('PUT',reference(),input('1',null)));expect(cleared.resource).toMatchObject({videoId:null,revision:'2'});
  expect((await confirmed(await request('PUT',reference(),input('2',null)))).command).toMatchObject({result:'NO_CHANGE',appliedEventSeq:null});
  expect(await counts()).toEqual({ClassVideoReference:1,ClassChange:2,ClassCommand:3,ClassAuditEvent:3});
});
test('VR06 stale revision conflicts even when the desired ID already matches',async()=>{
  await installed();await confirmed(await request('PUT',reference(),input()));const before=await counts();
  await rejected(await request('PUT',reference(),input()),409,'CLASS_VERSION_CONFLICT');expect(await counts()).toEqual(before);
});
test('VR07 replay and command recovery project the current reference, never restore the original ID',async()=>{
  await installed();const payload=input(),first=await confirmed(await request('PUT',reference(),payload));
  await confirmed(await request('PUT',reference(),input('1',otherVideoId)));const before=await counts();
  const replay=await confirmed(await request('PUT',reference(),payload));expect(replay.resource).toMatchObject({videoId:otherVideoId,revision:'2'});
  expect(replay.command).toEqual({...first.command,replayed:true});expect(await counts()).toEqual(before);
  const lookup=await data(await request('GET',`/commands/${payload.commandId}`));expect(lookup).toMatchObject({result:'APPLIED',response:{resource:replay.resource,command:replay.command}});
  const internals=JSON.stringify((await f.pool.query('SELECT to_jsonb(c) AS value FROM "ClassCommand" c WHERE "classId"=$1',[f.prepared.id])).rows);
  expect(internals).not.toContain(videoId);expect(internals).not.toContain(otherVideoId);
});
test('VR08 changed payload reusing an actor command key conflicts without effects',async()=>{
  await installed();const payload=input();await confirmed(await request('PUT',reference(),payload));const before=await counts();
  await rejected(await request('PUT',reference(),{...payload,videoId:otherVideoId}),409,'IDEMPOTENCY_CONFLICT');expect(await counts()).toEqual(before);
});
test('VR09 command keys cannot be reused across management and video operations',async()=>{
  await installed();const payload=input();await confirmed(await request('PUT',reference(),payload));const before=await metadata();
  await rejected(await request('POST',`/sessions/${f.prepared.id}/cancel`,{commandId:payload.commandId,expectedRevision:'1'}),409,'IDEMPOTENCY_CONFLICT');expect(await metadata()).toEqual(before);
});
test('VR10 audit failure rolls back reference, event, receipt and class sequence',async()=>{
  await installed();await f.isolated.ownerQuery(`CREATE FUNCTION reject_video_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.operation::text='VIDEO_REFERENCE_SET' THEN RAISE EXCEPTION 'Synthetic audit failure' USING ERRCODE='XX000'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER video_audit_failure BEFORE INSERT ON "ClassAuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_video_audit();`);
  await rejected(await request('PUT',reference(),input()),503,'TEMPORARILY_UNAVAILABLE');
  expect(await counts()).toEqual({ClassVideoReference:0,ClassChange:0,ClassCommand:0,ClassAuditEvent:0});
  expect((await f.pool.query('SELECT "lastEventSeq"::text AS seq FROM "ClassSession" WHERE id=$1',[f.prepared.id])).rows[0].seq).toBe('0');
});
test.each([undefined,'',' ','test_id000','test_id00012',' test_id0001','test_id0001 ','https://www.youtube.com/watch?v=test_id0001','javascript:x','<iframe/>','test_id000!','tést_id0001','\ud800',123,{},['test_id0001']])('VR11 rejects non-ID input %j',async value=>{
  await installed();const before=await counts();await rejected(await request('PUT',reference(),{...input(),videoId:value}),400,'VALIDATION_ERROR');expect(await counts()).toEqual(before);
});
test.each([undefined,0,-1,'-1','01','+1',' 0','9223372036854775808'])('VR12 rejects noncanonical or overflowing revision %j',async value=>{
  await installed();await rejected(await request('PUT',reference(),{...input(),expectedRevision:value}),400,'VALIDATION_ERROR');
});
test('VR13 unknown body fields and reference queries are rejected',async()=>{
  await installed();await rejected(await request('PUT',reference(),{...input(),provider:'unsafe'}),400,'VALIDATION_ERROR');
  await rejected(await request('GET',reference()+'?videoId='+videoId),400,'VALIDATION_ERROR');
});
test.each([{origin:undefined},{origin:'https://foreign.example.invalid'},{'x-csrf-protection':undefined},{'x-csrf-protection':'0'}])('VR14 enforces Origin/CSRF %j',async headers=>{
  await installed();await rejected(await request('PUT',reference(),input(),f.teacher.secret,headers),403,'REQUEST_NOT_ALLOWED');expect((await counts()).ClassVideoReference).toBe(0);
});
test.each(['student','previousTeacher','otherTeacher','disabledTeacher'] as const)('VR15 %s cannot manage the reference',async actor=>{
  await installed();const expected=actor==='student'?403:actor==='disabledTeacher'?401:404;
  const code=expected===403?'FORBIDDEN':expected===401?'AUTH_REQUIRED':'NOT_FOUND';
  for(const method of ['GET','PUT'] as const)await rejected(await request(method,reference(),method==='PUT'?input():undefined,f[actor].secret),expected,code);
});
test('VR16 visitor cannot read or write reference',async()=>{
  await installed();for(const method of ['GET','PUT'] as const)await rejected(await request(method,reference(),method==='PUT'?input():undefined,''),401,'AUTH_REQUIRED');
});
test('VR17 LIVE configured access is a closed DTO and remains passive',async()=>{
  await seedReference();const activity=async()=>(await f.pool.query('SELECT "lastAcceptedAt"::text,"absoluteExpiresAt"::text FROM "Session" WHERE id=$1',[f.student.sessionId])).rows[0];const before=await activity();
  const response=await request('GET',access(),undefined,f.student.secret),value=await data(response);
  expect(Object.keys(value).sort()).toEqual(['checkedAt','externalAccessLimited','provider','revision','status','videoId']);
  expect(value).toMatchObject({status:'CONFIGURED',provider:'YOUTUBE_DEMO',videoId,revision:'1',externalAccessLimited:true});expect(value.checkedAt).toMatch(/\.\d{6}Z$/);
  expect(response.headers.get('set-cookie')).toBeNull();expect(await activity()).toEqual(before);
});
test.each(['prepared','finished','cancelled'] as const)('VR18 %s never delivers configured playback',async state=>{
  await installed(f[state].id);await seedReference(f[state].id);
  if(state==='cancelled')await rejected(await request('GET',access(f[state].id),undefined,f.student.secret),404,'NOT_FOUND');
  else expect(await data(await request('GET',access(f[state].id),undefined,f.student.secret))).toEqual({status:'CLASS_NOT_LIVE'});
});
test.each(['finished','cancelled'] as const)('VR19 %s allows historical manager view but rejects new writes',async state=>{
  await installed(f[state].id);await seedReference(f[state].id);expect(await data(await request('GET',reference(f[state].id)))).toMatchObject({videoId,revision:'1'});
  await rejected(await request('PUT',reference(f[state].id),input('1',null)),409,'CLASS_STATE_CONFLICT');
});
test('VR20 a confirmed write can replay after finalization without mutating the terminal class',async()=>{
  await installed(f.live.id);const payload=input();await confirmed(await request('PUT',reference(f.live.id),payload));
  expect((await request('POST',`/sessions/${f.live.id}/finish`,{commandId:randomUUID(),expectedRevision:'2'})).status).toBe(200);
  const before=await counts(f.live.id);expect((await confirmed(await request('PUT',reference(f.live.id),payload))).command.replayed).toBe(true);
  expect(await counts(f.live.id)).toEqual(before);expect((await metadata(f.live.id)).state).toBe('FINISHED');
});
test.each([['start',-1n],['start',0n],['start',1n],['end',-1n],['end',0n],['end',1n]] as const)('VR21 original %s boundary %+s microseconds controls each new delivery',async(bound,delta)=>{
  await seedReference();expect(await data(await request('GET',access(),undefined,f.student.secret))).toMatchObject({status:'CONFIGURED'});
  await f.set((bound==='start'?f.confirmedAt:f.validUntil)+delta);
  const allowed=bound==='start'?delta>=0n:delta<0n,response=await request('GET',access(),undefined,f.temporalStudent.secret);
  if(allowed)expect(await data(response)).toMatchObject({status:'CONFIGURED',videoId});else await rejected(response,404,'NOT_FOUND');
});
test.each(['otherStudent','unEnrolledStudent','reservationStudent','pendingStudent','historicalStudent'] as const)('VR22 %s never receives a configured reference',async actor=>{
  await seedReference();expect(await data(await request('GET',access(),undefined,f.student.secret))).toMatchObject({status:'CONFIGURED'});
  await rejected(await request('GET',access(),undefined,f[actor].secret),404,'NOT_FOUND');
});
test('VR23 reassignment denies former manager/replay but preserves the enrolled student right',async()=>{
  await installed(f.live.id);const payload=input();await confirmed(await request('PUT',reference(f.live.id),payload));
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.otherTeacher.userId]);
  await rejected(await request('GET',reference(f.live.id)),404,'NOT_FOUND');await rejected(await request('PUT',reference(f.live.id),payload),404,'NOT_FOUND');
  await rejected(await request('GET',`/commands/${payload.commandId}`),404,'NOT_FOUND');expect(await data(await request('GET',access(),undefined,f.student.secret))).toMatchObject({status:'CONFIGURED'});
});
test('VR24 cancelled group denies configuration/playback even to admin',async()=>{
  await installed(f.live.id);await seedReference();await f.pool.query(`UPDATE "AcademicGroup" SET state='CANCELLED',"cancellationReason"='Synthetic cancellation',"cancelledAt"=clock_timestamp() WHERE id=$1`,[f.groupId]);
  for(const actor of [f.student,f.teacher,f.admin]){await rejected(await request('GET',access(),undefined,actor.secret),404,'NOT_FOUND');await rejected(await request('GET',reference(f.live.id),undefined,actor.secret),actor===f.student?403:404,actor===f.student?'FORBIDDEN':'NOT_FOUND');}
});
test('VR25 withdrawn offering preserves the configured student right',async()=>{
  await seedReference(f.withdrawnLive.id);expect(await data(await request('GET',access(f.withdrawnLive.id),undefined,f.withdrawnStudent.secret))).toMatchObject({status:'CONFIGURED',videoId});
});
test('VR26 revocation after authorized playback denies the next delivery',async()=>{
  await seedReference();expect(await data(await request('GET',access(),undefined,f.student.secret))).toMatchObject({status:'CONFIGURED'});
  await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.student.sessionId]);await rejected(await request('GET',access(),undefined,f.student.secret),401,'AUTH_REQUIRED');
});
test('VR27 a supplied URL is rejected without invoking a provider fetch',async()=>{
  await installed();const original=globalThis.fetch,external:string[]=[];
  const spy=vi.spyOn(globalThis,'fetch').mockImplementation(async(url,options)=>{
    const target=typeof url==='string'?url:url instanceof URL?url.href:url.url;
    if(new URL(target).origin!==new URL(http.url).origin){external.push('external attempt');throw new Error('External test traffic prohibited');}
    return original(url,options);
  });
  try{await rejected(await request('PUT',reference(),input('0','https://foreign.example.invalid/video')),400,'VALIDATION_ERROR');expect(external).toEqual([]);}
  finally{spy.mockRestore();}
});
test('VR28 a clock behind a known reference fails closed, then recovers without changing the reference',async()=>{
  await seedReference();await f.set(f.base-1n);
  await rejected(await request('GET',access(),undefined,f.student.secret),503,'TEMPORARILY_UNAVAILABLE');
  await f.set(f.confirmedAt+1n);expect(await data(await request('GET',access(),undefined,f.student.secret))).toMatchObject({status:'CONFIGURED',videoId});
});
test.each([{videoId:'test_id0001\n'},{expectedRevision:'0\n'}])('VR29 trailing newline is invalid input, never a database failure: %j',async suffix=>{
  await installed();await rejected(await request('PUT',reference(),{...input(),...suffix}),400,'VALIDATION_ERROR');
  expect(await counts()).toEqual({ClassVideoReference:0,ClassChange:0,ClassCommand:0,ClassAuditEvent:0});
});
test('VR30 competing managers with the same revision commit exactly one reference and one audit',async()=>{
  await installed();const responses=await Promise.all([
    request('PUT',reference(),input(),f.teacher.secret),request('PUT',reference(),input('0',otherVideoId),f.admin.secret),
  ]);
  expect(responses.map(r=>r.status).sort()).toEqual([200,409]);
  await confirmed(responses.find(r=>r.status===200)!);await rejected(responses.find(r=>r.status===409)!,409,'CLASS_VERSION_CONFLICT');
  expect(await counts()).toEqual({ClassVideoReference:1,ClassChange:1,ClassCommand:1,ClassAuditEvent:1});
});
test('VR31 concurrent delivery of the same command replays without duplicating persisted effects',async()=>{
  await installed();const payload=input(),responses=await Promise.all([request('PUT',reference(),payload),request('PUT',reference(),payload)]);
  const results=await Promise.all(responses.map(confirmed));expect(results.map(r=>r.command.replayed).sort()).toEqual([false,true]);
  expect(await counts()).toEqual({ClassVideoReference:1,ClassChange:1,ClassCommand:1,ClassAuditEvent:1});
});
