import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {Pool} from 'pg';
import {afterAll,afterEach,beforeAll,beforeEach,expect,test} from 'vitest';
import {classesTemporalFixture,type ClassesTemporalFixture} from '../support/classes-temporal.js';
import {financialFingerprint} from '../support/enrollment-maintenance.js';
import {createClassesFoundation} from '../../src/app.module.js';
import {PostgresSessionStore} from '../../src/modules/identity/infrastructure/session-store.js';
import {createClassChatStore} from '../../src/modules/classes/infrastructure/chat-store.js';
import {createClassChatQueries} from '../../src/modules/classes/infrastructure/chat-queries.js';
import {createClassSessionStore} from '../../src/modules/classes/infrastructure/class-store.js';
import {createClassModerationStore} from '../../src/modules/classes/infrastructure/moderation-store.js';
import {createClassRestrictionStore} from '../../src/modules/classes/infrastructure/restriction-store.js';
import type {ClassesTransactionContext} from '../../src/infrastructure/database/classes-transaction.js';
import type {ClassesMode,ClassesTarget} from '../../src/modules/classes/application/ports.js';
import type {SessionActor} from '../../src/modules/authorization/public/session.js';

let f:ClassesTemporalFixture,classId:string,messageId:string,financial:string;
let student:SessionActor,teacher:SessionActor,admin:SessionActor;
let sent:{commandId:string;text:string};
const foundation=(pool=f.pool)=>createClassesFoundation(f.environment,pool);
const permission=(actor:SessionActor)=>actor.role==='ADMIN'?'classes:manage-all' as const:actor.role==='TEACHER'?'classes:manage-own' as const:'classes:participate-enrolled' as const;
const command=()=>({commandId:randomUUID()});
const latch=()=>{let open!:()=>void;const wait=new Promise<void>(resolve=>{open=resolve;});return {open,wait};};
const outcome=<T>(work:Promise<T>)=>work.then(value=>({ok:true as const,value}),error=>({ok:false as const,error}));
type Barrier=(pid:number)=>Promise<void>;
type Action=(pool:Pool,barrier:Barrier)=>Promise<unknown>;
function operation(actor:SessionActor,target:ClassesTarget,mode:ClassesMode,work:(c:ClassesTransactionContext)=>Promise<unknown>):Action {
  return (pool,barrier)=>foundation(pool).transaction(actor,permission(actor),target,mode,async c=>{
    // Hold even a domain rejection until the other connection is observed
    // waiting. No alternate store/authorization and no timing-based ordering.
    const result=await outcome(work(c));await barrier((await c.client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
    if(!result.ok)throw result.error;return result.value;
  });
}
const classTarget=():ClassesTarget=>({kind:'CLASS',id:classId});
const hide=(input=command())=>operation(teacher,classTarget(),'CLASS_WRITE',c=>createClassModerationStore(c).hide(classId,messageId,input));
const restrict=(kind:'mute'|'unmute',expectedRevision=kind==='mute'?'0':'1',input=command())=>operation(teacher,{kind:'STUDENT',classId,studentId:student.userId},'CLASS_WRITE',
  c=>createClassRestrictionStore(c)[kind](classId,student.userId,{...input,expectedRevision}));
const send=()=>operation(student,classTarget(),'CLASS_WRITE',c=>createClassChatStore(c).send(classId,{...command(),text:'Envío concurrente T071'}));
async function blocked(waiter:number,holder:number){
  for(let i=0;i<200;i++){
    const row=(await f.pool.query<{blocked:boolean}>(`SELECT wait_event_type='Lock' AND $2::int=ANY(pg_blocking_pids(pid)) AS blocked FROM pg_stat_activity WHERE pid=$1`,[waiter,holder])).rows[0];
    if(row?.blocked)return;await pause(20);
  }throw new Error('Expected PostgreSQL moderation lock dependency was not observed.');
}
async function race(firstAction:Action,secondAction:Action){
  const other=new Pool({...f.pool.options,max:1}),waiter=(await other.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  const gate=latch(),entered=latch();let holder=0;
  const first=outcome(firstAction(f.pool,async pid=>{holder=pid;entered.open();await gate.wait;}));let second:ReturnType<typeof outcome>|undefined;
  try{
    await Promise.race([entered.wait,first.then(()=>{throw new Error('First moderation decision did not reach its barrier.');})]);
    second=outcome(secondAction(other,async()=>{}));await blocked(waiter,holder);gate.open();return [await first,await second] as const;
  }finally{gate.open();await Promise.allSettled([first,second]);await other.end();}
}
beforeAll(async()=>{
  f=await classesTemporalFixture();await f.set(f.confirmedAt+1n);financial=await financialFingerprint(f.pool);
  const sessions=new PostgresSessionStore(f.pool);[student,teacher,admin]=await Promise.all([f.student,f.teacher,f.admin].map(async a=>(await sessions.lookup(a.secret))!));
},120000);
beforeEach(async()=>{
  await f.set(f.confirmedAt+1n);
  await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE "groupId"=$1 AND state='LIVE'`,[f.groupId]);
  classId=(await f.seedClass('LIVE',f.groupId)).id;sent={...command(),text:'Original ficticio T071'};
  messageId=(await foundation().chat.send(student,classId,sent)).resource.id;
});
afterEach(async()=>{
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.teacher.userId]);
  const row=(await f.pool.query(`SELECT "lastEventSeq"::text AS seq,(SELECT max("eventSeq")::text FROM "ClassChange" WHERE "classId"=$1) AS last FROM "ClassSession" WHERE id=$1`,[classId])).rows[0];expect(row.seq).toBe(row.last);
  const counts=[];for(const table of ['ClassChange','ClassCommand','ClassAuditEvent'])counts.push((await f.pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE "classId"=$1`,[classId])).rows[0].n);
  expect(counts[1]).toBe(counts[2]);
});
afterAll(async()=>{try{if(f)expect(await financialFingerprint(f.pool)).toBe(financial);}finally{await f?.cleanup();}});

test.each((['HISTORY','DELTA','SEND_REPLAY','LOOKUP'] as const).flatMap(kind=>[true,false].map(hideFirst=>({kind,hideFirst}))))('MR71A HIDE vs $kind, hide first=$hideFirst',async({kind,hideFirst})=>{
  const read=kind==='LOOKUP'?operation(student,{kind:'COMMAND',id:sent.commandId},'READ',c=>createClassSessionStore(c).command(sent.commandId))
    :operation(student,classTarget(),kind==='SEND_REPLAY'?'CLASS_WRITE':'READ',c=>kind==='HISTORY'?createClassChatQueries(c).history(classId,{limit:50})
      :kind==='DELTA'?createClassChatQueries(c).changes(classId,{after:'0',limit:50}):createClassChatStore(c).send(classId,sent));
  const [a,b]=await race(hideFirst?hide():read,hideFirst?read:hide()),projection=hideFirst?b:a;
  expect(a.ok).toBe(true);expect(b.ok).toBe(true);
  // Bytes already authorized before HIDE can remain in an in-flight response.
  // Every NEW decision, including SEND replay and command lookup, is current.
  expect(JSON.stringify(projection)).toContain(hideFirst?'"hidden":true':sent.text);
  if(hideFirst)expect(JSON.stringify(projection)).not.toContain(sent.text);
  for(const actor of [student,teacher,admin]){
    const api=foundation(),history=await api.chat.history(actor,classId,{}),delta=await api.chat.changes(actor,classId,{after:'0'});
    expect(JSON.stringify([history,delta])).not.toContain(sent.text);expect(history.items.find(m=>m.id===messageId)).toMatchObject({hidden:true});
  }
  const replay=await foundation().chat.send(student,classId,sent),lookup=await foundation().management.command(student,sent.commandId);
  expect(JSON.stringify([replay,lookup])).not.toContain(sent.text);expect(replay.command.replayed).toBe(true);
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1',[classId])).rows[0].n).toBe(1);
});

test.each((['mute','unmute'] as const).flatMap(kind=>[true,false].map(restrictionFirst=>({kind,restrictionFirst}))))('MR71B $kind vs SEND, restriction first=$restrictionFirst',async({kind,restrictionFirst})=>{
  if(kind==='unmute')await foundation().moderation.mute(teacher,classId,student.userId,{...command(),expectedRevision:'0'});
  const [a,b]=await race(restrictionFirst?restrict(kind):send(),restrictionFirst?send():restrict(kind));
  expect((restrictionFirst?a:b).ok).toBe(true);const result=restrictionFirst?b:a,allowed=kind==='unmute'?restrictionFirst:!restrictionFirst;
  if(allowed)expect(result).toMatchObject({ok:true,value:{command:{replayed:false}}});else expect(result).toMatchObject({ok:false,error:{code:'CHAT_MUTED'}});
  const api=foundation(),history=await api.chat.history(student,classId,{});expect(history.ownRestriction).toMatchObject({muted:kind==='mute'});
  expect(history.items.filter(m=>m.text==='Envío concurrente T071')).toHaveLength(allowed?1:0);
  if(kind==='mute')await expect(api.chat.send(student,classId,{...command(),text:'Nuevo envío denegado'})).rejects.toMatchObject({code:'CHAT_MUTED'});
  else expect((await api.chat.send(student,classId,{...command(),text:'Nuevo envío permitido'})).command.replayed).toBe(false);
});

const finish=()=>operation(admin,classTarget(),'WRITE',c=>createClassSessionStore(c).commands.finish(classId,{...command(),expectedRevision:'2'}));
// Academic assignment is a fixture owner fact using the established lock order;
// this does not claim to test the academic owner's reassignment command.
const reassign:Action=async(pool,barrier)=>{
  const client=await pool.connect();try{
    await client.query('BEGIN');await client.query('SELECT id FROM "User" WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[[teacher.userId,admin.userId,f.otherTeacher.userId].sort()]);
    await client.query('SELECT id FROM "AcademicCourse" WHERE id=$1 FOR UPDATE',[f.courseId]);await client.query('SELECT id FROM "AcademicGroup" WHERE id=$1 FOR UPDATE',[f.groupId]);
    await client.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.otherTeacher.userId]);
    await barrier((await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
};
test.each((['HIDE','mute','unmute'] as const).flatMap(kind=>(['finish','reassign'] as const).flatMap(change=>[true,false].map(moderationFirst=>({kind,change,moderationFirst})))))('MR71C $kind vs $change, moderation first=$moderationFirst',async({kind,change,moderationFirst})=>{
  if(kind==='unmute')await foundation().moderation.mute(teacher,classId,student.userId,{...command(),expectedRevision:'0'});
  const moderation=kind==='HIDE'?hide():restrict(kind),owner=change==='finish'?finish():reassign;
  const [a,b]=await race(moderationFirst?moderation:owner,moderationFirst?owner:moderation),decision=moderationFirst?a:b;
  expect((moderationFirst?b:a).ok).toBe(true);
  const allowed=moderationFirst||kind==='HIDE'&&change==='finish';
  if(allowed)expect(decision).toMatchObject({ok:true,value:{command:{result:'APPLIED'}}});
  else expect(decision).toMatchObject({ok:false,error:{code:change==='finish'?'CLASS_STATE_CONFLICT':'NOT_FOUND'}});
  const hidden=(await f.pool.query('SELECT "hiddenAt" IS NOT NULL AS hidden FROM "ClassMessage" WHERE id=$1',[messageId])).rows[0].hidden;
  expect(hidden).toBe(kind==='HIDE'&&allowed);
  const restriction=(await f.pool.query('SELECT muted,revision::text FROM "ClassStudentRestriction" WHERE "classId"=$1 AND "studentId"=$2',[classId,student.userId])).rows[0];
  if(kind!=='HIDE')expect(restriction??null).toEqual(allowed?{muted:kind==='mute',revision:kind==='mute'?'1':'2'}:kind==='unmute'?{muted:true,revision:'1'}:null);
  if(change==='reassign')await expect(foundation().moderation.hide(teacher,classId,messageId,command())).rejects.toMatchObject({code:'NOT_FOUND'});
  else if(kind!=='HIDE')await expect(foundation().moderation[kind](teacher,classId,student.userId,{...command(),expectedRevision:restriction?.revision??'0'})).rejects.toMatchObject({code:'CLASS_STATE_CONFLICT'});
});

test.each(['SAME_HIDE','DISTINCT_HIDE','STALE_MUTE'] as const)('MR71D simultaneous $kind produces one effective change',async kind=>{
  const input=command(),first=kind==='STALE_MUTE'?restrict('mute','0',input):hide(input),second=kind==='STALE_MUTE'?restrict('mute'):hide(kind==='SAME_HIDE'?input:command());
  const [a,b]=await race(first,second);expect(a).toMatchObject({ok:true,value:{command:{result:'APPLIED',replayed:false}}});
  if(kind==='STALE_MUTE')expect(b).toMatchObject({ok:false,error:{code:'CLASS_VERSION_CONFLICT'}});
  else expect(b).toMatchObject({ok:true,value:{command:{result:kind==='SAME_HIDE'?'APPLIED':'NO_CHANGE',replayed:kind==='SAME_HIDE'}}});
  expect((await f.pool.query('SELECT "lastEventSeq"::text AS seq FROM "ClassSession" WHERE id=$1',[classId])).rows[0].seq).toBe('2');
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassChange" WHERE "classId"=$1 AND type=$2',[classId,kind==='STALE_MUTE'?'STUDENT_MUTED':'MESSAGE_HIDDEN'])).rows[0].n).toBe(1);
});
