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
import type {ClassesTransactionContext} from '../../src/infrastructure/database/classes-transaction.js';
import type {SessionActor} from '../../src/modules/authorization/public/session.js';

let f:ClassesTemporalFixture,classId:string,financial:string;
let student:SessionActor,secondStudent:SessionActor,temporal:SessionActor,teacher:SessionActor,admin:SessionActor;
const foundation=(pool=f.pool)=>createClassesFoundation(f.environment,pool);
const permission=(actor:SessionActor)=>actor.role==='ADMIN'?'classes:manage-all' as const:actor.role==='TEACHER'?'classes:manage-own' as const:'classes:participate-enrolled' as const;
const input=()=>({commandId:randomUUID(),text:'Pregunta concurrente ficticia'});
const latch=()=>{let open!:()=>void;const wait=new Promise<void>(resolve=>{open=resolve;});return {open,wait};};
const outcome=<T>(work:Promise<T>)=>work.then(value=>({ok:true as const,value}),error=>({ok:false as const,error}));
async function setup(){
  f=await classesTemporalFixture();await f.set(f.confirmedAt+1n);financial=await financialFingerprint(f.pool);
  const sessions=new PostgresSessionStore(f.pool);
  [student,secondStudent,temporal,teacher,admin]=await Promise.all([f.student,f.secondStudent,f.temporalStudent,f.teacher,f.admin].map(async actor=>{
    const current=await sessions.lookup(actor.secret);if(!current)throw new Error('Synthetic race actor unavailable.');return current;
  }));
}
beforeAll(setup,120000);
beforeEach(async()=>{
  if(!f)await setup();
  // Finish at the CURRENT clock before moving back to the next isolated case:
  // a previous exact-expiry case can have created facts far in the future.
  await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE "groupId"=$1 AND state='LIVE'`,[f.groupId]);
  await f.set(f.confirmedAt+1n);classId=(await f.seedClass('LIVE',f.groupId)).id;
},120000);
afterEach(async()=>{
  if(!f)return;
  if((await f.pool.query('SELECT state FROM "AcademicGroup" WHERE id=$1',[f.groupId])).rows[0].state==='CANCELLED'){
    // Cancellation is terminal. Discard this schema, never reopen its group.
    const owned=f;f=undefined!;
    try{expect(await financialFingerprint(owned.pool)).toBe(financial);}finally{await owned.cleanup();}
    return;
  }
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.teacher.userId]);
  await f.pool.query('UPDATE "Session" SET "revokedAt"=NULL WHERE id=ANY($1::uuid[])',[[student.sessionId,teacher.sessionId,temporal.sessionId]]);
});
afterAll(async()=>{try{if(f)expect(await financialFingerprint(f.pool)).toBe(financial);}finally{await f?.cleanup();}});
async function blocked(waiter:number,holder:number){
  for(let attempt=0;attempt<200;attempt++){
    const row=(await f.pool.query<{blocked:boolean}>(`SELECT wait_event_type='Lock' AND $2::int=ANY(pg_blocking_pids(pid)) AS blocked FROM pg_stat_activity WHERE pid=$1`,[waiter,holder])).rows[0];
    if(row?.blocked)return;await pause(20);
  }
  throw new Error('The expected PostgreSQL lock dependency was not observed.');
}
async function effects(){
  const values:number[]=[];
  for(const table of ['ClassMessage','ClassCommand','ClassAuditEvent'])values.push((await f.pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE "classId"=$1${table==='ClassMessage'?'':" AND operation='SEND'"}`,[classId])).rows[0].n);
  const row=(await f.pool.query(`SELECT "lastEventSeq"::text AS seq,(SELECT COALESCE(max("eventSeq"),0)::text FROM "ClassChange" WHERE "classId"=$1) AS last FROM "ClassSession" WHERE id=$1`,[classId])).rows[0];
  expect(row.seq).toBe(row.last);return values;
}
type Change='finish'|'revoke'|'reassign'|'cancel'|'expiry';
type Operation='SEND'|'READ';
async function operate(c:ClassesTransactionContext,operation:Operation,command=input()){
  return operation==='SEND'?createClassChatStore(c).send(classId,command):createClassChatQueries(c).history(classId,{limit:50});
}
// Barriers pause real coordinator callbacks; no alternate authorization/store.
// Assignment/cancellation/time changes are fixture facts under owner lock order,
// not a claim about the academic owner's command validation. Finish is real.
async function change(pool:Pool,kind:Change,actor:SessionActor,entered:(pid:number)=>Promise<void>){
  if(kind==='finish')return foundation(pool).transaction(admin,'classes:manage-all',{kind:'CLASS',id:classId},'WRITE',async c=>{
    await entered((await c.client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
    return createClassSessionStore(c).commands.finish(classId,{commandId:randomUUID(),expectedRevision:'2'});
  });
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const ids=kind==='reassign'?[actor.userId,admin.userId,f.otherTeacher.userId].sort():[actor.userId];
    await client.query('SELECT id FROM "User" WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[ids]);
    if(kind==='revoke')await client.query('SELECT id FROM "Session" WHERE id=$1 FOR UPDATE',[actor.sessionId]);
    if(kind==='reassign'||kind==='cancel'){
      await client.query('SELECT id FROM "AcademicCourse" WHERE id=$1 FOR UPDATE',[f.courseId]);
      await client.query('SELECT id FROM "AcademicGroup" WHERE id=$1 FOR UPDATE',[f.groupId]);
    }
    await entered((await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
    if(kind==='revoke')await client.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[actor.sessionId]);
    if(kind==='reassign')await client.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.otherTeacher.userId]);
    if(kind==='cancel')await client.query(`UPDATE "AcademicGroup" SET state='CANCELLED',"cancelledAt"=clock_timestamp(),"cancellationReason"='Ensayo de carrera' WHERE id=$1`,[f.groupId]);
    if(kind==='expiry')await client.query('UPDATE "ClassesTestClock" SET instant=$1::timestamptz WHERE id=1',[instant(f.validUntil)]);
    await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
function instant(at:bigint){return new Date(Number(at/1000n)).toISOString().slice(0,19)+'.'+String(at%1000000n).padStart(6,'0')+'Z';}
const cases=(['finish','revoke','reassign','cancel','expiry'] as const).flatMap(kind=>(['SEND','READ'] as const).flatMap(operation=>[true,false].map(operationFirst=>({kind,operation,operationFirst}))));
test.each(cases)('CR60 $kind vs $operation, operation first=$operationFirst',async({kind,operation,operationFirst})=>{
  const actor=kind==='reassign'?teacher:kind==='expiry'?temporal:student;
  if(operation==='READ')await f.seedMessage(classId,actor.userId);
  if(kind==='expiry')await f.set(f.validUntil-1n);
  const other=new Pool({...f.pool.options,max:1}),waiter=(await other.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  const gate=latch(),entered=latch();let holder=0;
  const command=input(),mode=operation==='SEND'?'CLASS_WRITE':'READ';
  const hold=async(pid:number)=>{holder=pid;entered.open();await gate.wait;};
  const first=operationFirst
    ?outcome(foundation().transaction(actor,permission(actor),{kind:'CLASS',id:classId},mode,async c=>{
      await hold((await c.client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);return operate(c,operation,command);
    }))
    :outcome(change(f.pool,kind,actor,hold));
  let second:ReturnType<typeof outcome>|undefined;
  try{
    await Promise.race([entered.wait,first.then(()=>{throw new Error('The first operation did not reach its barrier.');})]);
    second=operationFirst?outcome(change(other,kind,actor,async()=>{}))
      :outcome(foundation(other).transaction(actor,permission(actor),{kind:'CLASS',id:classId},mode,c=>operate(c,operation,command)));
    await blocked(waiter,holder);gate.open();
    const a=await first,b=await second,op=operationFirst?a:b,owner=operationFirst?b:a;expect(owner.ok).toBe(true);
    const allowed=operationFirst||kind==='finish'&&operation==='READ';
    if(allowed){expect(op.ok).toBe(true);if(operation==='READ')expect(op).toMatchObject({value:{session:{state:!operationFirst&&kind==='finish'?'FINISHED':'LIVE'}}});}
    else expect(op).toMatchObject({ok:false,error:{code:kind==='revoke'?'AUTH_REQUIRED':kind==='finish'?'CLASS_STATE_CONFLICT':'NOT_FOUND'}});
    expect(await effects()).toEqual(operation==='READ'?[1,0,0]:allowed?[1,1,1]:[0,0,0]);
    // Check the committed owner's fact independently, then a NEW decision.
    if(kind==='finish')expect((await f.pool.query('SELECT state FROM "ClassSession" WHERE id=$1',[classId])).rows[0].state).toBe('FINISHED');
    if(kind==='revoke')expect((await f.pool.query('SELECT "revokedAt" IS NOT NULL AS changed FROM "Session" WHERE id=$1',[actor.sessionId])).rows[0].changed).toBe(true);
    if(kind==='reassign')expect((await f.pool.query('SELECT "teacherUserId" FROM "AcademicGroup" WHERE id=$1',[f.groupId])).rows[0].teacherUserId).toBe(f.otherTeacher.userId);
    if(kind==='cancel')expect((await f.pool.query('SELECT state FROM "AcademicGroup" WHERE id=$1',[f.groupId])).rows[0].state).toBe('CANCELLED');
    if(kind==='expiry')await f.pool.query('UPDATE "ClassesTestClock" SET instant=$1::timestamptz WHERE id=1',[instant(f.validUntil+1n)]);
    const later=operation==='SEND'?outcome(foundation().chat.send(actor,classId,input())):outcome(foundation().chat.history(actor,classId,{}));
    if(kind==='finish'&&operation==='READ')expect(await later).toMatchObject({ok:true,value:{session:{state:'FINISHED'}}});
    else expect(await later).toMatchObject({ok:false,error:{code:kind==='revoke'?'AUTH_REQUIRED':kind==='finish'?'CLASS_STATE_CONFLICT':'NOT_FOUND'}});
  }finally{gate.open();await Promise.allSettled([first,second]);await other.end();}
});

test.each([false,true])('CR61 two accounts serialize exact sequences, reverse actor order=%s',async reverse=>{
  const [one,two]=reverse?[secondStudent,student]:[student,secondStudent],other=new Pool({...f.pool.options,max:1});
  const gate=latch(),entered=latch(),waiter=(await other.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;let holder=0;
  const first=outcome(foundation().transaction(one,permission(one),{kind:'CLASS',id:classId},'CLASS_WRITE',async c=>{
    holder=(await c.client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;entered.open();await gate.wait;return operate(c,'SEND');
  }));let second:ReturnType<typeof outcome>|undefined;
  try{
    await Promise.race([entered.wait,first.then(()=>{throw new Error('Missing first sender barrier.');})]);
    second=outcome(foundation(other).chat.send(two,classId,input()));await blocked(waiter,holder);gate.open();
    expect(await first).toMatchObject({ok:true,value:{resource:{messageSeq:'1',author:{id:one.userId}}}});
    expect(await second).toMatchObject({ok:true,value:{resource:{messageSeq:'2',author:{id:two.userId}}}});expect(await effects()).toEqual([2,2,2]);
  }finally{gate.open();await Promise.allSettled([first,second]);await other.end();}
});

test.each(['SAME_COMMAND','LAST_QUOTA_SLOT','INDEPENDENT_QUOTAS'] as const)('CR62 concurrent %s never duplicates an effect or exceeds a per-actor quota',async scenario=>{
  const other=new Pool({...f.pool.options,max:1}),gate=latch(),entered=latch();let holder=0;
  const secondActor=scenario==='INDEPENDENT_QUOTAS'?secondStudent:student;
  if(scenario!=='SAME_COMMAND')for(let i=0;i<9;i++){
    await foundation().chat.send(student,classId,input());
    if(scenario==='INDEPENDENT_QUOTAS')await foundation().chat.send(secondStudent,classId,input());
  }
  const waiter=(await other.query('SELECT pg_backend_pid() AS pid')).rows[0].pid,command=input();
  const first=outcome(foundation().transaction(student,permission(student),{kind:'CLASS',id:classId},'CLASS_WRITE',async c=>{
    holder=(await c.client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;entered.open();await gate.wait;return operate(c,'SEND',command);
  }));let second:ReturnType<typeof outcome>|undefined;
  try{
    await Promise.race([entered.wait,first.then(()=>{throw new Error('Missing quota barrier.');})]);
    second=outcome(foundation(other).chat.send(secondActor,classId,scenario==='SAME_COMMAND'?command:input()));await blocked(waiter,holder);gate.open();
    expect(await first).toMatchObject({ok:true,value:{command:{replayed:false}}});
    if(scenario==='LAST_QUOTA_SLOT')expect(await second).toMatchObject({ok:false,error:{code:'RATE_LIMITED'}});
    else expect(await second).toMatchObject({ok:true,value:{command:{replayed:scenario==='SAME_COMMAND'}}});
    const count=scenario==='SAME_COMMAND'?1:scenario==='LAST_QUOTA_SLOT'?10:20;expect(await effects()).toEqual([count,count,count]);
    const counts=(await f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1 GROUP BY "authorId"',[classId])).rows.map(r=>r.n);
    expect(counts.every(n=>n<=10)).toBe(true);
  }finally{gate.open();await Promise.allSettled([first,second]);await other.end();}
});
