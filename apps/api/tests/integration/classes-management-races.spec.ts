import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { Pool,type PoolClient } from 'pg';
import { afterAll,beforeAll,expect,test } from 'vitest';
import { classesFixture,type ClassesFixture } from '../support/classes.js';
import { financialFingerprint } from '../support/enrollment-maintenance.js';
import { createClassesFoundation } from '../../src/app.module.js';
import { createClassSessionStore } from '../../src/modules/classes/infrastructure/class-store.js';
import type { ClassesTransactionContext } from '../../src/infrastructure/database/classes-transaction.js';
import { PostgresSessionStore } from '../../src/modules/identity/infrastructure/session-store.js';
import type { SessionActor } from '../../src/modules/authorization/public/session.js';

let f:ClassesFixture,admin:SessionActor,secondAdmin:SessionActor,teacher:SessionActor,financial:string;
beforeAll(async()=>{
  f=await classesFixture();financial=await financialFingerprint(f.pool);const sessions=new PostgresSessionStore(f.pool);
  admin=(await sessions.lookup(f.admin.secret))!;secondAdmin=(await sessions.lookup(f.secondAdmin.secret))!;teacher=(await sessions.lookup(f.teacher.secret))!;
},120000);
afterAll(async()=>{try{if(f)expect(await financialFingerprint(f.pool)).toBe(financial);}finally{await f?.cleanup();}});
const foundation=(pool=f.pool)=>createClassesFoundation(f.environment,pool);
const latch=()=>{let open!:()=>void;const wait=new Promise<void>(resolve=>{open=resolve;});return {open,wait};};
const outcome=<T>(work:Promise<T>)=>work.then(value=>({ok:true as const,value}),error=>({ok:false as const,error}));
async function blocked(waiter:number,holder:number){
  for(let attempt=0;attempt<60;attempt++){
    const row=(await f.pool.query<{blocked:boolean}>(`SELECT wait_event_type='Lock' AND $2::int=ANY(pg_blocking_pids(pid)) AS blocked FROM pg_stat_activity WHERE pid=$1`,[waiter,holder])).rows[0];
    if(row?.blocked)return;await pause(20);
  }
  throw new Error('No se observó el bloqueo PostgreSQL entre las operaciones ensayadas.');
}
async function rows(classId:string){return (await f.pool.query('SELECT title,state,revision::text,"lastEventSeq"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0];}
async function effects(classIds:string[]){
  const counts:number[]=[];
  for(const table of ['ClassChange','ClassCommand','ClassAuditEvent'])counts.push((await f.pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE "classId"=ANY($1::uuid[])`,[classIds])).rows[0].n);
  return counts;
}
type Operation='start'|'edit'|'finish';
function command(context:ClassesTransactionContext,operation:Operation,id:string,commandId:string,revision:string){
  const store=createClassSessionStore(context),input={commandId,expectedRevision:revision};
  return operation==='edit'?store.commands.edit(id,{...input,title:'Edición concurrente ficticia',description:null}):store.commands[operation](id,input);
}

// Artificial barriers exist only in the test callback. Real coordinator, ordered
// locks, store/domain, ledger, audit and COMMIT are unchanged.
test.each([false,true])('dos inicios: el primero que obtiene los locks gana (orden invertido=%s)',async reverse=>{
  const groupId=await f.seedGroup(),one=await f.seedClass('PREPARED',groupId),two=await f.seedClass('PREPARED',groupId);
  const winner=reverse?two:one,loser=reverse?one:two,who=reverse?secondAdmin:admin,other=reverse?admin:secondAdmin;
  const otherPool=new Pool({...f.pool.options,max:1}),gate=latch(),entered=latch();let holder=0;
  const waiter=(await otherPool.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  const first=outcome(foundation().transaction(who,'classes:manage-all',{kind:'CLASS',id:winner.id},'WRITE',async context=>{
    holder=(await context.client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;entered.open();await gate.wait;
    return command(context,'start',winner.id,randomUUID(),'1');
  }));
  let second:ReturnType<typeof outcome>|undefined;
  try{
    await Promise.race([entered.wait,first.then(()=>{throw new Error('La primera operación no alcanzó su barrera.');})]);
    second=outcome(foundation(otherPool).management.start(other,loser.id,{commandId:randomUUID(),expectedRevision:'1'}));
    await blocked(waiter,holder);gate.open();expect((await first).ok).toBe(true);
    expect(await second).toMatchObject({ok:false,error:{code:'CLASS_ALREADY_LIVE'}});
    expect(await rows(winner.id)).toMatchObject({state:'LIVE',revision:'2',lastEventSeq:'1'});
    expect(await rows(loser.id)).toMatchObject({state:'PREPARED',revision:'1',lastEventSeq:'0'});
    expect(await effects([winner.id,loser.id])).toEqual([1,1,1]);
    expect((await f.pool.query(`SELECT count(*)::int AS n FROM "ClassSession" WHERE "groupId"=$1 AND state='LIVE'`,[groupId])).rows[0].n).toBe(1);
  }finally{gate.open();await Promise.allSettled([first,second]);await otherPool.end();}
});

test.each(['edit','finish'] as const)('%s primero: el otro comando con revisión anterior no revierte el estado confirmado',async firstOperation=>{
  const groupId=await f.seedGroup(),session=await f.seedClass('LIVE',groupId),otherOperation=firstOperation==='edit'?'finish':'edit';
  const otherPool=new Pool({...f.pool.options,max:1}),gate=latch(),entered=latch();let holder=0;
  const waiter=(await otherPool.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  const first=outcome(foundation().transaction(admin,'classes:manage-all',{kind:'CLASS',id:session.id},'WRITE',async context=>{
    holder=(await context.client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;entered.open();await gate.wait;
    return command(context,firstOperation,session.id,randomUUID(),'2');
  }));
  let second:ReturnType<typeof outcome>|undefined;
  try{
    await Promise.race([entered.wait,first.then(()=>{throw new Error('La primera operación no alcanzó su barrera.');})]);
    const api=foundation(otherPool).management,input={commandId:randomUUID(),expectedRevision:'2'};
    second=outcome(otherOperation==='edit'?api.edit(secondAdmin,session.id,{...input,title:'Rechazada',description:null}):api.finish(secondAdmin,session.id,input));
    await blocked(waiter,holder);gate.open();expect((await first).ok).toBe(true);
    expect(await second).toMatchObject({ok:false,error:{code:'CLASS_VERSION_CONFLICT'}});
    expect(await rows(session.id)).toMatchObject({state:firstOperation==='finish'?'FINISHED':'LIVE',revision:'3',lastEventSeq:'1',title:firstOperation==='edit'?'Edición concurrente ficticia':'Clase ficticia'});
    expect(await effects([session.id])).toEqual([1,1,1]);
  }finally{gate.open();await Promise.allSettled([first,second]);await otherPool.end();}
});

type AuthorityChange='revocation'|'assignment';
async function ownerLocks(client:PoolClient,kind:AuthorityChange,groupId:string){
  await client.query('BEGIN');
  const ids=kind==='revocation'?[teacher.userId]:[admin.userId,teacher.userId,f.otherTeacher.userId].sort();
  await client.query('SELECT id FROM "User" WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[ids]);
  if(kind==='revocation')await client.query('SELECT id FROM "Session" WHERE id=$1 FOR UPDATE',[teacher.sessionId]);
  else{
    await client.query('SELECT id FROM "AcademicCourse" WHERE id=$1 FOR UPDATE',[f.courseId]);
    await client.query('SELECT id FROM "AcademicGroup" WHERE id=$1 FOR UPDATE',[groupId]);
  }
}
async function ownerChange(client:PoolClient,kind:AuthorityChange,groupId:string){
  if(kind==='revocation')await client.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[teacher.sessionId]);
  else await client.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[groupId,f.otherTeacher.userId]);
}

test.each(['revocation','assignment'] as const)('%s confirma primero: el comando bloqueado se deniega sin efectos',async kind=>{
  const groupId=await f.seedGroup(),session=await f.seedClass('PREPARED',groupId),owner=await f.pool.connect();
  const commandPool=new Pool({...f.pool.options,max:1}),waiter=(await commandPool.query('SELECT pg_backend_pid() AS pid')).rows[0].pid,commandId=randomUUID();
  let work:ReturnType<typeof outcome>|undefined;
  try{
    await ownerLocks(owner,kind,groupId);const holder=(await owner.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    work=outcome(foundation(commandPool).management.edit(teacher,session.id,{commandId,expectedRevision:'1',title:'No debe persistir',description:null}));
    await blocked(waiter,holder);await ownerChange(owner,kind,groupId);await owner.query('COMMIT');
    expect(await work).toMatchObject({ok:false,error:{code:kind==='revocation'?'AUTH_REQUIRED':'NOT_FOUND'}});
    expect(await rows(session.id)).toMatchObject({title:'Clase ficticia',state:'PREPARED',revision:'1',lastEventSeq:'0'});
    expect(await effects([session.id])).toEqual([0,0,0]);expect(await foundation().management.command(admin,commandId)).toEqual({result:'NOT_CONFIRMED'});
  }finally{
    await owner.query('ROLLBACK');await Promise.allSettled([work]);owner.release();await commandPool.end();
    if(kind==='revocation')await f.pool.query('UPDATE "Session" SET "revokedAt"=NULL WHERE id=$1',[teacher.sessionId]);
  }
});

test.each(['revocation','assignment'] as const)('comando confirma antes de %s: se conserva una edición y se deniegan entregas posteriores',async kind=>{
  const groupId=await f.seedGroup(),session=await f.seedClass('PREPARED',groupId),commandId=randomUUID();
  const ownerPool=new Pool({...f.pool.options,max:1}),waiter=(await ownerPool.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  const gate=latch(),entered=latch();let holder=0,ownerWork:ReturnType<typeof outcome>|undefined;
  const first=outcome(foundation().transaction(teacher,'classes:manage-own',{kind:'CLASS',id:session.id},'WRITE',async context=>{
    holder=(await context.client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;entered.open();await gate.wait;
    return command(context,'edit',session.id,commandId,'1');
  }));
  try{
    await Promise.race([entered.wait,first.then(()=>{throw new Error('El comando no alcanzó su barrera.');})]);
    ownerWork=outcome(kind==='revocation'?new PostgresSessionStore(ownerPool).revoke(f.teacher.secret):(async()=>{
      const client=await ownerPool.connect();try{await ownerLocks(client,kind,groupId);await ownerChange(client,kind,groupId);await client.query('COMMIT');}
      catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
    })());
    await blocked(waiter,holder);gate.open();expect((await first).ok).toBe(true);expect((await ownerWork).ok).toBe(true);
    expect(await rows(session.id)).toMatchObject({title:'Edición concurrente ficticia',revision:'2',lastEventSeq:'1'});expect(await effects([session.id])).toEqual([1,1,1]);
    await expect(foundation().management.command(teacher,commandId)).rejects.toMatchObject({code:kind==='revocation'?'AUTH_REQUIRED':'NOT_FOUND'});
    expect(await foundation().management.command(admin,commandId)).toEqual({result:'NOT_CONFIRMED'});
    // Receipts belong to their actor, so an administrator cannot read another's command.
    expect((await f.pool.query('SELECT "actorId" FROM "ClassCommand" WHERE "commandId"=$1',[commandId])).rows[0].actorId).toBe(teacher.userId);
  }finally{
    gate.open();await Promise.allSettled([first,ownerWork]);await ownerPool.end();
    if(kind==='revocation')await f.pool.query('UPDATE "Session" SET "revokedAt"=NULL WHERE id=$1',[teacher.sessionId]);
  }
});

test('revalidación final fallida revierte una edición efectiva, receipt y auditoría',async()=>{
  const groupId=await f.seedGroup(),session=await f.seedClass('PREPARED',groupId),commandId=randomUUID();
  await expect(foundation().transaction(teacher,'classes:manage-own',{kind:'CLASS',id:session.id},'WRITE',async context=>{
    const result=await command(context,'edit',session.id,commandId,'1');
    // Controlled same-transaction fault; this is not an external revocation
    // committing through locks already held by the command.
    await context.client.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[teacher.sessionId]);return result;
  })).rejects.toMatchObject({code:'AUTH_REQUIRED'});
  expect(await rows(session.id)).toMatchObject({title:'Clase ficticia',revision:'1',lastEventSeq:'0'});expect(await effects([session.id])).toEqual([0,0,0]);
  expect((await f.pool.query('SELECT "revokedAt" FROM "Session" WHERE id=$1',[teacher.sessionId])).rows[0].revokedAt).toBeNull();
});
