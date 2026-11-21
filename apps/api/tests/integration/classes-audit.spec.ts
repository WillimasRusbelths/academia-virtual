import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,readdirSync,rmSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterAll,afterEach,beforeAll,beforeEach,expect,test,vi} from 'vitest';
import {classesTemporalFixture,type ClassesTemporalFixture} from '../support/classes-temporal.js';
import {us1Http,type Us1Http} from '../support/us1-http.js';
import {financialFingerprint} from '../support/enrollment-maintenance.js';
import {SecurityEvents} from '../../src/infrastructure/logging/security-events.js';

let f:ClassesTemporalFixture,http:Us1Http,logs:SecurityEvents,directory:string,financial:string,classId:string,messageId:string;
let privateValues:string[];
const canary='PRIVATE_CLASS_AUDIT_BODY',videoId='A0b1C2d3E4f';
const command=(expectedRevision='2')=>({commandId:randomUUID(),expectedRevision});
const auditFields=['id','actorId','classId','groupId','operation','commandId','result','revision','eventSeq','occurredAt'].sort();
const ledgerFields=['actorId','commandId','classId','groupId','operation','payloadDigest','messageId','targetStudentId','appliedRevision','appliedEventSeq','result','appliedAt'].sort();
const logFields=['eventId','correlationId','occurredAt','category','action','result','reasonCode','actorKind','actorUserId','targetKind','requestedTargetId','routeTemplate','commandId'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Actor='teacher'|'admin'|'student'|'otherTeacher';
function noPrivate(value:unknown){const text=typeof value==='string'?value:JSON.stringify(value);for(const secret of privateValues)expect(text.includes(secret),'Private input must not escape its permitted resource.').toBe(false);}
async function request(method:string,route:string,body?:unknown,actor:Actor='teacher',extra:Record<string,string>={}){
  return fetch(http.url+'/api/v1/classes'+route,{method,headers:{...http.headers(f[actor].secret),'x-request-id':randomUUID(),'x-debug':canary,...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
async function data(response:Response,status=200){expect(response.status).toBe(status);expect(response.headers.get('cache-control')).toContain('no-store');const body=await response.json();expect(Object.keys(body)).toEqual(['data']);return body.data;}
async function rejected(response:Response,status:number,code:string){
  expect(response.status).toBe(status);expect(response.headers.get('cache-control')).toContain('no-store');const body=await response.json();
  expect(Object.keys(body)).toEqual(['error']);expect(Object.keys(body.error).every(k=>['code','message','requestId','fields'].includes(k))).toBe(true);
  expect(body.error.code).toBe(code);expect(body.error.requestId).toMatch(uuid);noPrivate(body);return body.error;
}
async function rows(id=classId){
  const result:Record<string,unknown>={};for(const table of ['ClassSession','ClassMessage','ClassStudentRestriction','ClassChange','ClassCommand','ClassAuditEvent'])
    result[table]=(await f.pool.query(`SELECT to_jsonb(t) AS row FROM "${table}" t WHERE ${table==='ClassSession'?'id':'"classId"'}=$1 ORDER BY to_jsonb(t)::text`,[id])).rows;
  return result;
}
function events(){
  return readdirSync(directory).filter(n=>n.endsWith('.jsonl')).flatMap(n=>{
    const text=readFileSync(path.join(directory,n),'utf8');noPrivate(text);
    return text.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line) as Record<string,unknown>);
  });
}
async function receipt(id:string,actor:Actor,operation:string,result:'APPLIED'|'NO_CHANGE',response:Record<string,unknown>){
  const rows=(await f.pool.query(`SELECT to_jsonb(a) AS audit,to_jsonb(c) AS ledger,
    a."occurredAt"=c."appliedAt" AS "sameTime",a.revision IS NOT DISTINCT FROM c."appliedRevision" AS "sameRevision",
    a."eventSeq" IS NOT DISTINCT FROM c."appliedEventSeq" AS "sameEvent",
    (extract(epoch FROM a."occurredAt")*1000000)::numeric(30,0)::text AS at
    FROM "ClassAuditEvent" a JOIN "ClassCommand" c ON c."actorId"=a."actorId" AND c."commandId"=a."commandId"
    WHERE a."commandId"=$1 AND a."actorId"=$2`,[id,f[actor].userId])).rows;
  expect(rows).toHaveLength(1);const row=rows[0];expect(Object.keys(row.audit).sort()).toEqual(auditFields);expect(Object.keys(row.ledger).sort()).toEqual(ledgerFields);
  expect(row.audit).toMatchObject({actorId:f[actor].userId,classId:row.ledger.classId,groupId:f.groupId,operation,result,commandId:id});
  expect(row.ledger).toMatchObject({actorId:f[actor].userId,operation,result,commandId:id});expect(row).toMatchObject({sameTime:true,sameRevision:true,sameEvent:true,at:(f.confirmedAt+1n).toString()});
  const digest=(await f.pool.query('SELECT "payloadDigest" FROM "ClassCommand" WHERE "actorId"=$1 AND "commandId"=$2',[f[actor].userId,id])).rows[0].payloadDigest;
  expect(Buffer.isBuffer(digest)&&digest.length===32).toBe(true);noPrivate(rows);
  expect(response.command).toMatchObject({id,result,replayed:false,appliedRevision:row.ledger.appliedRevision===null?null:String(row.ledger.appliedRevision),appliedEventSeq:row.ledger.appliedEventSeq===null?null:String(row.ledger.appliedEventSeq)});
  if(result==='APPLIED'){
    const change=(await f.pool.query('SELECT "actorId",revision::text FROM "ClassChange" WHERE "classId"=$1 AND "eventSeq"=$2',[row.ledger.classId,row.ledger.appliedEventSeq])).rows;
    expect(change).toEqual([{actorId:f[actor].userId,revision:row.ledger.appliedRevision===null?null:String(row.ledger.appliedRevision)}]);
  }
}
beforeAll(async()=>{
  f=await classesTemporalFixture();await f.set(f.confirmedAt+1n);financial=await financialFingerprint(f.pool);
  directory=mkdtempSync(path.join(tmpdir(),'classes-audit-private-'));logs=new SecurityEvents(directory);
  http=await us1Http({context:f,clock:f.clock},f.environment.appOrigin,logs);
  const emails=(await f.pool.query('SELECT email FROM "User"')).rows.map(r=>r.email as string);
  privateValues=[canary,videoId,...emails,f.teacher.secret,f.student.secret,f.admin.secret,f.otherTeacher.secret,f.teacher.sessionId,f.student.sessionId,f.environment.databaseSchema,'PRIVATE_CLASS_SQL_CAUSE'];
},120000);
beforeEach(async()=>{
  await f.set(f.confirmedAt+1n);await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE "groupId"=$1 AND state='LIVE'`,[f.groupId]);
  classId=(await f.seedClass('LIVE',f.groupId)).id;messageId=(await f.seedMessage(classId,f.student.userId)).id;
  for(const name of readdirSync(directory)){expect(name).toMatch(/^\d{4}-\d{2}-\d{2}\.jsonl$/);unlinkSync(path.join(directory,name));}
});
afterEach(async()=>{vi.restoreAllMocks();expect(await financialFingerprint(f.pool)).toBe(financial);});
afterAll(async()=>{try{await http?.close();}finally{try{await f?.cleanup();}finally{logs?.onApplicationShutdown();if(directory&&path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});}}});

type Operation='START'|'FINISH'|'CANCEL'|'HIDE'|'MUTE'|'UNMUTE';
async function intent(operation:Operation){
  let id=classId;if(operation==='START'||operation==='CANCEL'){
    if(operation==='START')await data(await request('POST',`/sessions/${classId}/finish`,command()));
    id=(await f.seedClass('PREPARED',f.groupId)).id;
  }
  if(operation==='UNMUTE')await data(await request('POST',`/sessions/${id}/students/${f.student.userId}/mute`,command('0')));
  const body=operation==='HIDE'?{commandId:randomUUID()}:command(operation==='START'||operation==='CANCEL'?'1':operation==='MUTE'?'0':operation==='UNMUTE'?'1':'2');
  const route=`/sessions/${id}/`+(operation==='HIDE'?`messages/${messageId}/hide`:operation==='MUTE'||operation==='UNMUTE'?`students/${f.student.userId}/${operation.toLowerCase()}`:operation.toLowerCase());
  return {id,body,route};
}
test.each((['START','FINISH','CANCEL','HIDE','MUTE','UNMUTE'] as const).flatMap(operation=>(['teacher','admin'] as const).map(actor=>({operation,actor}))))('CA73A $actor $operation keeps exact actor/time/result and one immutable receipt on replay',async({operation,actor})=>{
  const value=await intent(operation),response=await data(await request('POST',value.route,value.body,actor));await receipt(value.body.commandId,actor,operation,'APPLIED',response);
  const before=await rows(value.id),replay=await data(await request('POST',value.route,value.body,actor));expect(replay.command).toEqual({...response.command,replayed:true});expect(await rows(value.id)).toEqual(before);
});

test.each(['HIDE','MUTE','UNMUTE'] as const)('CA73B %s NO_CHANGE has its own receipt/audit and preserves effective attribution',async operation=>{
  const value=await intent(operation);if(operation!=='UNMUTE')await data(await request('POST',value.route,value.body));
  const body:{commandId:string;expectedRevision?:string}=operation==='HIDE'?{commandId:randomUUID()}:command('1');
  // UNMUTE first changes the seeded mute; a fresh revision then makes no change.
  if(operation==='UNMUTE'){await data(await request('POST',value.route,value.body));body.expectedRevision='2';}
  const before=await rows(),response=await data(await request('POST',value.route,body,'admin'));expect(response.command.result).toBe('NO_CHANGE');await receipt(body.commandId,'admin',operation,'NO_CHANGE',response);
  const after=await rows();for(const table of ['ClassSession','ClassMessage','ClassStudentRestriction','ClassChange'])expect(after[table]).toEqual(before[table]);
});

test('CA73C absent UNMUTE has null applied references without manufacturing a restriction or event',async()=>{
  const body=command('0'),response=await data(await request('POST',`/sessions/${classId}/students/${f.student.userId}/unmute`,body));await receipt(body.commandId,'teacher','UNMUTE','NO_CHANGE',response);
  expect(response.command).toMatchObject({appliedRevision:null,appliedEventSeq:null});expect(response.resource).toMatchObject({muted:false,revision:'0',viewVersion:'0'});
  expect((await f.pool.query('SELECT 1 FROM "ClassStudentRestriction" WHERE "classId"=$1',[classId])).rows).toHaveLength(0);
});

test('CA73D create/edit/video/SEND keep private bodies and references out of audit and ledger',async()=>{
  const create={commandId:randomUUID(),title:canary,description:canary},made=await data(await request('POST',`/groups/${f.groupId}/sessions`,create),201);await receipt(create.commandId,'teacher','CREATE','APPLIED',made);
  const edit={...command('1'),title:canary+' editado',description:canary},edited=await data(await request('PATCH',`/sessions/${made.resource.id}`,edit));await receipt(edit.commandId,'teacher','EDIT','APPLIED',edited);
  const video={...command('0'),videoId},associated=await data(await request('PUT',`/sessions/${made.resource.id}/video-reference`,video));await receipt(video.commandId,'teacher','VIDEO_REFERENCE_SET','APPLIED',associated);
  const send={commandId:randomUUID(),text:canary},sent=await data(await request('POST',`/sessions/${classId}/messages`,send,'student'),201);await receipt(send.commandId,'student','SEND','APPLIED',sent);
  await data(await request('POST',`/sessions/${classId}/messages/${sent.resource.id}/hide`,{commandId:randomUUID()}));
  const old=await data(await request('POST',`/sessions/${classId}/messages`,send,'student'));expect(old.resource.hidden).toBe(true);noPrivate(old);
  for(const actor of ['teacher','admin','student'] as const){
    const history=await data(await request('GET',`/sessions/${classId}/messages`,undefined,actor)),delta=await data(await request('GET',`/sessions/${classId}/changes?after=0`,undefined,actor));noPrivate([history,delta]);
  }
});

test.each(['stale','state','foreign','student','missing','validation','muted','csrf'] as const)('CA73E %s rejection has safe attributable logs and no business receipt/effect',async kind=>{
  if(kind==='muted')await data(await request('POST',`/sessions/${classId}/students/${f.student.userId}/mute`,command('0')));
  const before=await rows(),body=kind==='muted'?{commandId:randomUUID(),text:canary}:kind==='validation'?{commandId:randomUUID(),expectedRevision:canary}:command(kind==='stale'?'1':'2');
  const route=kind==='muted'?`/sessions/${classId}/messages`:kind==='state'?`/sessions/${classId}/cancel`:kind==='missing'?`/sessions/${classId}/messages/${randomUUID()}/hide`:kind==='validation'?`/sessions/${classId}/students/${f.student.userId}/mute`:`/sessions/${classId}/finish`;
  if(kind==='missing')delete (body as Record<string,unknown>).expectedRevision;
  const actor=kind==='foreign'?'otherTeacher':kind==='student'||kind==='muted'?'student':'teacher',spoof=randomUUID(),start=Date.now();
  const activity=(await f.pool.query('SELECT "lastAcceptedAt"::text AS at FROM "Session" WHERE id=$1',[f[actor].sessionId])).rows[0];
  const error=await rejected(await request('POST',route,body,actor,{'x-request-id':spoof,...(kind==='csrf'?{'x-csrf-protection':'0'}:{})}),
    {stale:409,state:409,foreign:404,student:403,missing:404,validation:400,muted:409,csrf:403}[kind],
    {stale:'CLASS_VERSION_CONFLICT',state:'CLASS_STATE_CONFLICT',foreign:'NOT_FOUND',student:'FORBIDDEN',missing:'NOT_FOUND',validation:'VALIDATION_ERROR',muted:'CHAT_MUTED',csrf:'REQUEST_NOT_ALLOWED'}[kind]);
  expect(await rows()).toEqual(before);expect((await f.pool.query('SELECT "lastAcceptedAt"::text AS at FROM "Session" WHERE id=$1',[f[actor].sessionId])).rows[0]).toEqual(activity);
  const records=events().filter(e=>e.correlationId===error.requestId);expect(records).toHaveLength(1);const event=records[0];
  expect(error.requestId).not.toBe(spoof);expect(Object.keys(event).every(k=>logFields.includes(k))).toBe(true);
  expect(event).toMatchObject({result:'DENIED',reasonCode:error.code});expect(event.eventId).toMatch(uuid);
  expect(Date.parse(event.occurredAt as string)).toBeGreaterThanOrEqual(start);expect(Date.parse(event.occurredAt as string)).toBeLessThanOrEqual(Date.now());
  if(kind!=='csrf'){expect(typeof event.routeTemplate).toBe('string');expect(event).toMatchObject({actorKind:'ACCOUNT',actorUserId:f[actor].userId,targetKind:'CLASS',requestedTargetId:classId});}
  else{expect(event).toMatchObject({actorKind:'ANONYMOUS',targetKind:'NONE'});expect(event).not.toHaveProperty('actorUserId');} // Before session/route resolution; never invent an actor.
});

test.each(['ClassCommand','ClassAuditEvent'] as const)('CA73F %s append-only protection preserves attribution',async table=>{
  const value=await intent('HIDE');await data(await request('POST',value.route,value.body));const before=await rows();
  await expect(f.pool.query(`UPDATE "${table}" SET result='NO_CHANGE' WHERE "commandId"=$1`,[value.body.commandId])).rejects.toMatchObject({code:'23514'});
  await expect(f.pool.query(`DELETE FROM "${table}" WHERE "commandId"=$1`,[value.body.commandId])).rejects.toMatchObject({code:'23514'});expect(await rows()).toEqual(before);
});

test.each((['HIDE','MUTE','FINISH'] as const).flatMap(operation=>(['ClassCommand','ClassAuditEvent'] as const).map(table=>({operation,table}))))('CA73G $operation rolls back when $table fails; public/log errors omit SQL cause',async({operation,table})=>{
  const value=await intent(operation),before=await rows();
  await f.isolated.ownerQuery(`CREATE FUNCTION fail_class_audit_case() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'PRIVATE_CLASS_SQL_CAUSE'; END $$; CREATE TRIGGER class_audit_case BEFORE INSERT ON "${table}" FOR EACH ROW EXECUTE FUNCTION fail_class_audit_case();`);
  try{const error=await rejected(await request('POST',value.route,value.body),503,'TEMPORARILY_UNAVAILABLE');expect(await rows()).toEqual(before);expect(events().filter(e=>e.correlationId===error.requestId)).toMatchObject([{action:'RUNTIME_FAILURE',result:'FAILED',actorKind:'ACCOUNT',actorUserId:f.teacher.userId,reasonCode:'TEMPORARILY_UNAVAILABLE'}]);}
  finally{await f.isolated.ownerQuery(`DROP TRIGGER class_audit_case ON "${table}"; DROP FUNCTION fail_class_audit_case();`);}
});

test.each(['throw','unavailable'] as const)('CA73H %s rejection logging never rewrites an already applied decision',async kind=>{
  const value=await intent('HIDE'),response=await data(await request('POST',value.route,value.body)),before=await rows();let restore:()=>void,attempts=0;
  if(kind==='throw'){const spy=vi.spyOn(logs,'record').mockImplementation(()=>{attempts++;throw new Error(canary);});restore=()=>spy.mockRestore();}
  else{
    const blocked=path.join(directory,'blocked');writeFileSync(blocked,'private synthetic destination');const unavailable=new SecurityEvents(blocked),warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
    const spy=vi.spyOn(logs,'record').mockImplementation((input,correlation)=>{attempts++;return unavailable.record(input,correlation);});restore=()=>{expect(warn).toHaveBeenCalledWith('Registro privado no disponible. Detalles omitidos.');noPrivate(warn.mock.calls);spy.mockRestore();warn.mockRestore();unlinkSync(blocked);};
  }
  try{
    const other=(await f.seedMessage(classId,f.student.userId)).id,stable=await rows();
    await rejected(await request('POST',`/sessions/${classId}/messages/${other}/hide`,value.body),409,'IDEMPOTENCY_CONFLICT');expect(attempts).toBe(1);expect(await rows()).toEqual(stable);
    const replay=await data(await request('POST',value.route,value.body));expect(replay.command).toEqual({...response.command,replayed:true});
    expect((await f.pool.query('SELECT result FROM "ClassCommand" WHERE "commandId"=$1',[value.body.commandId])).rows).toEqual([{result:'APPLIED'}]);
    expect((await rows()).ClassAuditEvent).toEqual(before.ClassAuditEvent);
  }finally{restore();}
});
