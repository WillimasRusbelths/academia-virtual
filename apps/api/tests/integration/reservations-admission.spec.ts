import { createHash, randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { reservationAdmissionFixture, expiredAdmissionFixture, seedAdmissionSource, commitmentRows, installAdmissionSerializationFault } from '../support/reservation-admission.js';
import type { ReservationAdmissionFixture } from '../support/reservation-admission.js';
import { processingFixture } from '../support/reservation-processing.js';
import { instrumentPool, latch } from '../support/academic-foundation-contract.js';
import { waitForBlockedBy } from '../support/locks.js';
import { sessionFixture } from '../support/session-fixture.js';
import { financialFingerprint, seedCommitment } from '../support/enrollment-maintenance.js';
import type { ReservationAdmissionResult } from '../../src/modules/enrollment/application/reserve.js';
import { accessSecrets } from '../../src/modules/identity/infrastructure/credentials.js';
import { insertEnrollmentRow } from '../support/enrollment-migration.js';

function admission(name:string,body:(f:ReservationAdmissionFixture)=>Promise<void>,http=false){
  test(name,async()=>{const f=await reservationAdmissionFixture(http);try{await body(f);}finally{await f.close();}},120000);
}
/** Oferta reservable real: curso publicado, precio, docente elegible, cupo 1 por grupo. */
function reservable(name:string,body:(f:ReservationAdmissionFixture)=>Promise<void>,http=false){
  test(name,async()=>{const f=await processingFixture(http);try{await body(f);}finally{await f.close();}},120000);
}
/** Efectos durables sin el número de admisión: una secuencia puede dejar huecos. */
async function effects(f:ReservationAdmissionFixture){const {next,...rest}=await f.counts();void next;return rest;}
/** Segundo grupo publicado del MISMO curso y docente: comparte padres, no cupo. */
async function parallelGroup(f:ReservationAdmissionFixture){
  const id=randomUUID();
  await f.pool.query('INSERT INTO "AcademicGroup" (id,"courseId",name) VALUES ($1,$2,$3)',[id,f.courseId,'Grupo paralelo ficticio']);
  await f.pool.query('INSERT INTO "AcademicSlot" ("groupId","dayOfWeek","startMinute","endMinute") VALUES ($1,3,1080,1140)',[id]);
  await f.pool.query(`UPDATE "AcademicGroup" SET capacity=1,"periodStart"='2090-01-02',"periodEnd"='2090-03-31',"teacherUserId"=$2 WHERE id=$1`,[id,f.teacher.userId]);
  await f.pool.query(`UPDATE "AcademicGroup" SET state='PUBLISHED',"publishedTeacherUserId"="teacherUserId",
    "publishedTeacherEligibilityVersion"=(SELECT "eligibilityVersion" FROM "AcademicTeacherDirectory" WHERE "userId"="teacherUserId") WHERE id=$1`,[id]);
  return id;
}
/** Falla con mensaje claro si una promesa que no debe esperar a otra se bloquea. */
function within<T>(work:Promise<T>,ms=15000):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  return Promise.race([work,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('La admisión quedó esperando a otra transacción.')),ms);})]).finally(()=>clearTimeout(timer));
}
const globalCoordinators=/AdmissionSequence|DispatchState|SKIP LOCKED/;
type Observed<T>={ok:true;value:T}|{ok:false;error:unknown};
const observe=<T>(work:Promise<T>):Promise<Observed<T>>=>work.then(value=>({ok:true,value}),error=>({ok:false,error}));
async function unwrap<T>(work:Promise<Observed<T>>):Promise<T>{const result=await work;if(!result.ok)throw result.error;return result.value;}
async function milestone<T>(signal:Promise<void>,work:Promise<Observed<T>>){
  await Promise.race([signal,work.then(result=>{if(!result.ok)throw result.error;throw new Error('No se alcanzó el punto de bloqueo esperado.');})]);
}
const requestRoute='/enrollment/reservation-requests';
async function responseError(response:Response,status:number,code:string){expect(response.status).toBe(status);expect(response.headers.get('cache-control')).toBe('no-store');expect((await response.json()).error).toMatchObject({code,requestId:expect.stringMatching(/^[0-9a-f-]{36}$/)});}

admission('RA00a auxiliar: PG real, autoridad y migración; no aceptación de admisión',async f=>{
  expect((await f.pool.query('SHOW server_version')).rows[0].server_version).toMatch(/^16\./);
  expect(f.environment.appEnv).toBe('test');expect(f.isolated.schema).toMatch(/^t_/);
  expect(await f.counts()).toEqual({requests:0,orders:0,seats:0,commands:0,next:'1'});
  const client=await f.pool.connect();try{await client.query('BEGIN');await f.authorization.revalidateInTransaction(client,f.actor,'enrollment:reserve-own');}finally{await client.query('ROLLBACK');client.release();}
});
admission('RA00b auxiliar: fixture histórica válida sin llamar al objetivo',async f=>{
  const source=await seedAdmissionSource(f),past=await expiredAdmissionFixture(f,source.id),row=await f.row(past.intentionId);
  expect(row).toMatchObject({state:'CONFIRMED',sequence:'2',orderId:past.orderId});
  expect((await f.pool.query('SELECT state,"expiresAt"<clock_timestamp() AS expired FROM "EnrollmentOrder" WHERE id=$1',[past.orderId])).rows[0]).toEqual({state:'EXPIRED',expired:true});
  expect(await f.counts()).toEqual({requests:2,orders:1,seats:1,commands:0,next:'3'});
});
admission('RA00c auxiliar: la secuencia de admisión es utilizable por runtime sin coordinadora',async f=>{
  const a=(await f.pool.query(`SELECT nextval('"ReservationRequest_admissionSequence_seq"')::text AS n`)).rows[0].n;
  const b=(await f.pool.query(`SELECT nextval('"ReservationRequest_admissionSequence_seq"')::text AS n`)).rows[0].n;
  expect(BigInt(b)).toBeGreaterThan(BigInt(a));
  expect((await f.pool.query('SELECT "nextSequence"::text AS n FROM "AdmissionSequence" WHERE id=1')).rows[0].n).toBe('1');
});
admission('RA00d auxiliar: inyección SQL 40001 real antes de ejecutar admisión',async f=>{
  await installAdmissionSerializationFault(f);
  await expect(seedAdmissionSource(f)).rejects.toMatchObject({code:'40001'});
  expect(await effects(f)).toEqual({requests:0,orders:0,seats:0,commands:0});
  await seedAdmissionSource(f);expect(await effects(f)).toEqual({requests:1,orders:0,seats:0,commands:0});
  expect((await f.pool.query('SELECT last_value::text AS n FROM admission_fault_counter')).rows[0].n).toBe('2');
});
admission('RA01 oferta no reservable: decisión REJECTED persistida en la misma petición, sin orden',async f=>{
  const input=f.selection(),trace=instrumentPool(f.pool),before=await commitmentRows(f.pool);
  const result=await f.target(trace.pool).admit(f.actor,input,randomUUID()),row=await f.row(input.intentionId);
  expect(result).toEqual({id:row.id,intentionId:input.intentionId,state:'REJECTED',decisionCode:'OFFERING_NOT_RESERVABLE'});
  expect(row).toMatchObject({studentId:f.student.userId,state:'REJECTED',decisionCode:'OFFERING_NOT_RESERVABLE',groupIds:[f.groupId],orderId:null});
  expect(await effects(f)).toEqual({requests:1,orders:0,seats:0,commands:0});expect(await commitmentRows(f.pool)).toEqual(before);
  expect(trace.statements.some(s=>globalCoordinators.test(s.sql))).toBe(false);
  expect(trace.statements.some(s=>/nextval\('"ReservationRequest_admissionSequence_seq"'\)/.test(s.sql))).toBe(true);
  expect(new Set(trace.pids).size).toBe(1);expect(trace.statements.at(-1)?.sql).toBe('COMMIT');
});
reservable('RA01b oferta reservable: CONFIRMED con orden, plaza y auditoría en una transacción',async f=>{
  const input=f.selection(),trace=instrumentPool(f.pool);
  const result=await f.target(trace.pool).admit(f.actor,input,randomUUID()),row=await f.row(input.intentionId);
  expect(result).toEqual({id:row.id,intentionId:input.intentionId,state:'CONFIRMED',orderId:row.orderId});
  expect(row).toMatchObject({state:'CONFIRMED',decisionCode:'RESERVATION_CONFIRMED'});
  expect(await effects(f)).toEqual({requests:1,orders:1,seats:1,commands:0});
  expect((await f.pool.query(`SELECT "actorKind",operation,result FROM "EnrollmentAuditEvent" WHERE "targetId"=$1`,[row.id])).rows)
    .toEqual([{actorKind:'SYSTEM',operation:'RESERVATION_CONFIRMED',result:'CONFIRMED'}]);
  const locks=trace.statements.filter(s=>/FOR (UPDATE|SHARE)/.test(s.sql)).map(s=>s.sql);
  // Curso y docente compartidos; alumno y grupo exclusivos (cupo por grupo).
  expect(locks.some(sql=>/"AcademicCourse".*FOR SHARE/s.test(sql))).toBe(true);
  expect(locks.some(sql=>/"AcademicCourse".*FOR UPDATE/s.test(sql))).toBe(false);
  expect(locks.some(sql=>/"AcademicGroup".*FOR UPDATE/s.test(sql))).toBe(true);
  expect(locks.some(sql=>/"User" WHERE id=\$1 FOR SHARE/.test(sql))).toBe(true);
  expect(trace.statements.some(s=>globalCoordinators.test(s.sql))).toBe(false);
  expect(new Set(trace.pids).size).toBe(1);expect(trace.statements.at(-1)?.sql).toBe('COMMIT');
});
reservable('RA02 grupos distintos del mismo curso y docente no se esperan entre sí',async f=>{
  const parallel=await parallelGroup(f),other=await sessionFixture(f,'STUDENT'),actor=(await f.sessions.lookup(other.secret))!;
  const inserted=latch(),allowCommit=latch();
  const trace=instrumentPool(f.pool,{after:async sql=>{if(/INSERT INTO "ReservationRequest"/.test(sql)){inserted.release();await allowCommit.promise;}}});
  const first=observe(f.target(trace.pool).admit(f.actor,f.selection([f.groupId]),randomUUID()));
  try{
    await milestone(inserted.promise,first);
    // El primer alumno conserva sus locks; el segundo debe decidir sin esperarlo.
    const b=await within(unwrap(observe(f.target().admit(actor,f.selection([parallel]),randomUUID()))));
    expect(b.state).toBe('CONFIRMED');
  }finally{allowCommit.release();}
  expect((await unwrap(first)).state).toBe('CONFIRMED');
  expect(await effects(f)).toEqual({requests:2,orders:2,seats:2,commands:0});
});
reservable('RA02b mismo grupo con un cupo: el segundo espera el lock del grupo y queda REJECTED',async f=>{
  const other=await sessionFixture(f,'STUDENT'),actor=(await f.sessions.lookup(other.secret))!;
  const inserted=latch(),allowCommit=latch();let holderPid=0;
  const trace=instrumentPool(f.pool,{after:async(sql,pid)=>{if(/INSERT INTO "ReservationRequest"/.test(sql)){holderPid=pid;inserted.release();await allowCommit.promise;}}});
  const first=observe(f.target(trace.pool).admit(f.actor,f.selection(),randomUUID()));let second:Promise<Observed<ReservationAdmissionResult>>|undefined;
  try{
    await milestone(inserted.promise,first);
    second=observe(f.target().admit(actor,f.selection(),randomUUID()));
    try{await waitForBlockedBy(f.pool,holderPid);}finally{allowCommit.release();}
    expect((await unwrap(first)).state).toBe('CONFIRMED');
    expect(await unwrap(second)).toMatchObject({state:'REJECTED',decisionCode:'CAPACITY_UNAVAILABLE'});
    expect(await effects(f)).toEqual({requests:2,orders:1,seats:1,commands:0});
  }finally{allowCommit.release();await first;await second;}
});
admission('RA03 mismo contenido canónico recupera la decisión sin nuevos efectos',async f=>{
  const input=f.selection([f.otherGroupId,f.groupId]),first=await f.target().admit(f.actor,input,randomUUID()),before=await financialFingerprint(f.pool);
  const replay=await f.target().admit(f.actor,{intentionId:input.intentionId.toUpperCase(),groupIds:[f.groupId.toUpperCase(),f.otherGroupId.toUpperCase()]},randomUUID());
  expect(replay).toEqual(first);expect((await f.row(input.intentionId)).groupIds).toEqual([f.groupId,f.otherGroupId].sort());
  expect(await financialFingerprint(f.pool)).toBe(before);expect(await effects(f)).toEqual({requests:1,orders:0,seats:0,commands:0});
});
reservable('RA03b replay de CONFIRMED devuelve la misma orden sin segunda plaza',async f=>{
  const input=f.selection(),first=await f.target().admit(f.actor,input,randomUUID()),before=await financialFingerprint(f.pool);
  expect(first.state).toBe('CONFIRMED');expect(await f.target().admit(f.actor,input,randomUUID())).toEqual(first);
  expect(await financialFingerprint(f.pool)).toBe(before);expect(await effects(f)).toEqual({requests:1,orders:1,seats:1,commands:0});
});
admission('RA04 misma intención con otra selección es conflicto, no nuevo ticket',async f=>{
  const input=f.selection();await f.target().admit(f.actor,input,randomUUID());const before=await financialFingerprint(f.pool);
  await expect(f.target().admit(f.actor,{...input,groupIds:[f.otherGroupId]},randomUUID())).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'});expect(await financialFingerprint(f.pool)).toBe(before);
});
reservable('RA05 duplicado concurrente aplica una sola decisión',async f=>{
  const gate=latch(),entered=latch();let holderPid=0;
  const trace=instrumentPool(f.pool,{after:async(sql,pid)=>{if(/INSERT INTO "ReservationRequest"/.test(sql)){holderPid=pid;entered.release();await gate.promise;}}});
  const input=f.selection(),first=observe(f.target(trace.pool).admit(f.actor,input,randomUUID()));let second:Promise<Observed<ReservationAdmissionResult>>|undefined;
  try{
    await milestone(entered.promise,first);second=observe(f.target().admit(f.actor,input,randomUUID()));
    try{await waitForBlockedBy(f.pool,holderPid);}finally{gate.release();}
    const a=await unwrap(first);expect(a.state).toBe('CONFIRMED');expect(await unwrap(second)).toEqual(a);
    expect(await effects(f)).toEqual({requests:1,orders:1,seats:1,commands:0});
  }finally{gate.release();await first;await second;}
});
for(const phase of ['before','after'] as const)admission(`RA06 COMMIT ${phase}: acuse adverso consulta ledger antes de repetir`,async f=>{
  let injected=false;const trace=instrumentPool(f.pool,{[phase]:async(sql:string)=>{if(sql==='COMMIT'&&!injected){injected=true;throw new Error('Ack adverso ficticio');}}});
  const input=f.selection();await expect(f.target(trace.pool).admit(f.actor,input,randomUUID())).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});expect(injected).toBe(true);
  expect(await effects(f)).toEqual({requests:phase==='after'?1:0,orders:0,seats:0,commands:0});
  const persisted=await f.row(input.intentionId);if(phase==='before')expect(persisted).toBeUndefined();else expect(persisted).toMatchObject({state:'REJECTED'});
  const result=await f.target().admit(f.actor,input,randomUUID());expect(result.state).toBe('REJECTED');expect(result.id).toBe((await f.row(input.intentionId)).id);
  if(persisted)expect(result.id).toBe(persisted.id);expect(await effects(f)).toEqual({requests:1,orders:0,seats:0,commands:0});
});
admission('RA07 aborto SQL real revierte solicitud y decisión, no REJECTED',async f=>{
  await f.isolated.ownerQuery(`CREATE FUNCTION fail_admission() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Privado SQL admission'; END $$;
    CREATE TRIGGER fail_admission BEFORE INSERT ON "ReservationRequest" FOR EACH ROW EXECUTE FUNCTION fail_admission()`);
  const input=f.selection(),before=await financialFingerprint(f.pool);
  await expect(f.target().admit(f.actor,input,randomUUID())).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});expect(await financialFingerprint(f.pool)).toBe(before);
  expect(await f.row(input.intentionId)).toBeUndefined();await f.isolated.ownerQuery('DROP TRIGGER fail_admission ON "ReservationRequest"; DROP FUNCTION fail_admission()');
  expect((await f.target().admit(f.actor,input,randomUUID())).state).toBe('REJECTED');
});
admission('RA08 40001 real reintenta dentro del presupuesto; la secuencia puede dejar hueco',async f=>{
  await installAdmissionSerializationFault(f);
  const trace=instrumentPool(f.pool),input=f.selection();expect((await f.target(trace.pool).admit(f.actor,input,randomUUID())).state).toBe('REJECTED');
  expect(trace.statements.filter(s=>s.sql==='ROLLBACK')).toHaveLength(1);expect(trace.statements.filter(s=>s.sql==='COMMIT')).toHaveLength(1);
  expect(BigInt((await f.row(input.intentionId)).sequence)).toBeGreaterThan(0n);expect((await effects(f)).requests).toBe(1);
});
for(const change of ['session','disabled','role','authVersion'] as const)admission(`RA09 revalida ${change} en nueva admisión`,async f=>{
  if(change==='session')await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.actor.sessionId]);
  else await f.pool.query(`UPDATE "User" SET ${change==='disabled'?'status=\'DISABLED\',"disabledAt"=clock_timestamp()':change==='role'?'role=\'TEACHER\'':'"authVersion"="authVersion"+1'} WHERE id=$1`,[f.actor.userId]);
  const before=await financialFingerprint(f.pool);await expect(f.target().admit(f.actor,f.selection(),randomUUID())).rejects.toMatchObject({code:change==='role'?'FORBIDDEN':'AUTH_REQUIRED'});expect(await financialFingerprint(f.pool)).toBe(before);
});
admission('RA10 replay exige sesión vigente de nuevo login, antigua revocada no recupera',async f=>{
  const input=f.selection(),first=await f.target().admit(f.actor,input,randomUUID());await f.sessions.revoke(f.student.secret);
  await expect(f.target().admit(f.actor,input,randomUUID())).rejects.toMatchObject({code:'AUTH_REQUIRED'});
  const fresh=accessSecrets.issue();
  await f.pool.query(`WITH t AS (SELECT clock_timestamp() AS at) INSERT INTO "Session" ("tokenHash","userId","authVersion","createdAt","lastAcceptedAt","absoluteExpiresAt")
    SELECT $1,$2,0,at,at,at+interval '8 hours' FROM t`,[Buffer.from(fresh.digest),f.student.userId]);
  const actor=(await f.sessions.lookup(fresh.secret))!;expect(actor).not.toBeNull();expect(await f.target().admit(actor,input,randomUUID())).toEqual(first);
});
admission('RA11 replay CONFIRMED recupera orden histórica vencida sin renovar',async f=>{
  const sourceInput=f.selection();await f.target().admit(f.actor,sourceInput,randomUUID());
  const past=await expiredAdmissionFixture(f,(await f.row(sourceInput.intentionId)).id),before=await financialFingerprint(f.pool);
  expect(await f.target().admit(f.actor,{intentionId:past.intentionId,groupIds:sourceInput.groupIds},randomUUID())).toMatchObject({state:'CONFIRMED',intentionId:past.intentionId,orderId:past.orderId});
  expect(await financialFingerprint(f.pool)).toBe(before);
});
admission('RA12 ADMITTED heredado se devuelve tal cual: lo decide el despachador, no la petición',async f=>{
  const intentionId=randomUUID(),groupIds=[f.groupId.toLowerCase()],id=randomUUID();
  const sequence=(await f.pool.query(`SELECT nextval('"ReservationRequest_admissionSequence_seq"')::text AS n`)).rows[0].n;
  await insertEnrollmentRow(f.pool,'ReservationRequest',{id,studentId:f.student.userId,intentionId,selectionDigest:createHash('sha256').update(JSON.stringify(groupIds)).digest(),
    groupIds,admittedAt:'2026-01-01T00:00:00.123456Z',admissionSequence:sequence,actorSessionReference:f.student.sessionId,authVersion:'0',state:'ADMITTED'});
  const before=await financialFingerprint(f.pool);
  expect(await f.target().admit(f.actor,{intentionId,groupIds},randomUUID())).toEqual({id,intentionId,state:'ADMITTED',admittedAt:(await f.row(intentionId)).admittedAt});
  expect(await financialFingerprint(f.pool)).toBe(before);
});
reservable('RA13 una orden activa permanece intacta: la nueva solicitud queda REJECTED',async f=>{
  await seedCommitment(f,'RESERVED');
  const before=await commitmentRows(f.pool);
  expect(await f.target().admit(f.actor,f.selection([f.otherGroupId]),randomUUID())).toMatchObject({state:'REJECTED',decisionCode:'ACTIVE_ORDER_EXISTS'});
  expect(await commitmentRows(f.pool)).toEqual(before);expect(await effects(f)).toEqual({requests:2,orders:1,seats:1,commands:0});
});
for(const role of ['ADMIN','TEACHER'] as const)admission(`RA14 ${role} no admite como alumno`,async f=>{
  const secret=role==='ADMIN'?f.admin.secret:f.teacher.secret,actor=(await f.sessions.lookup(secret))!;
  await expect(f.target().admit(actor,f.selection(),randomUUID())).rejects.toMatchObject({code:'FORBIDDEN'});expect((await f.counts()).requests).toBe(0);
});
reservable('RA15 HTTP 200 CONFIRMED mínimo y persistido, sin ticket privado',async f=>{
  const input=f.selection(),response=await f.http!.post(requestRoute,input,f.student.secret);expect(response.status).toBe(200);
  const body=await response.json();expect(Object.keys(body)).toEqual(['data']);
  const row=await f.row(input.intentionId);
  expect(body.data).toEqual({id:row.id,intentionId:input.intentionId,state:'CONFIRMED',orderId:row.orderId});
  expect(await effects(f)).toEqual({requests:1,orders:1,seats:1,commands:0});
},true);
for(const role of ['ADMIN','TEACHER','VISITOR'] as const)admission(`RA16 HTTP deniega ${role}`,async f=>{
  const secret=role==='ADMIN'?f.admin.secret:role==='TEACHER'?f.teacher.secret:undefined,before=await financialFingerprint(f.pool);
  await responseError(await f.http!.post(requestRoute,f.selection(),secret),role==='VISITOR'?401:403,role==='VISITOR'?'AUTH_REQUIRED':'FORBIDDEN');expect(await financialFingerprint(f.pool)).toBe(before);
},true);
for(const [name,change]of [['vacío',{groupIds:[]}],['duplicado',{groupIds:['DUPLICATE']}],['UUID',{intentionId:'invalid'}],['sesión cliente',{sessionId:'private'}],['titular cliente',{studentId:'private'}],['total cliente',{totalMinor:'0'}],['plazo cliente',{expiresAt:'2090-01-01'}],['secuencia cliente',{admissionSequence:'1'}],['reloj cliente',{admittedAt:'2020-01-01'}]] as const){
  admission(`RA17 HTTP selección/DTO ${name} no se admite`,async f=>{
    const input=f.selection(),before=await financialFingerprint(f.pool),body={...input,...change,...(name==='duplicado'?{groupIds:[f.groupId,f.groupId]}:{})};
    await responseError(await f.http!.post(requestRoute,body,f.student.secret),400,'VALIDATION_ERROR');expect(await financialFingerprint(f.pool)).toBe(before);
  },true);
}
admission('RA18 HTTP conserva Origin/CSRF/16KiB sin intención durable',async f=>{
  for(const [headers,body,status,code]of [[{origin:'https://foreign.example.test'},f.selection(),403,'REQUEST_NOT_ALLOWED'],[{'x-csrf-protection':''},f.selection(),403,'REQUEST_NOT_ALLOWED'],[{},f.selection(['x'.repeat(17000)]),413,'VALIDATION_ERROR']] as const){
    const response=await fetch(f.http!.url+'/api/v1'+requestRoute,{method:'POST',headers:{...f.http!.headers(f.student.secret),...headers},body:JSON.stringify(body)});await responseError(response,status,code);
  }
  expect(await f.counts()).toEqual({requests:0,orders:0,seats:0,commands:0,next:'1'});
},true);
admission('RA19 la identidad de intención está acotada al alumno, no es global',async f=>{
  const other=await sessionFixture(f,'STUDENT'),actor=(await f.sessions.lookup(other.secret))!,input=f.selection();
  const a=await f.target().admit(f.actor,input,randomUUID()),b=await f.target().admit(actor,input,randomUUID());
  expect(a.state).toBe('REJECTED');expect(b.state).toBe('REJECTED');expect(a.id).not.toBe(b.id);
  expect((await f.row(input.intentionId)).studentId).toBe(f.student.userId);expect((await f.row(input.intentionId,other.userId)).studentId).toBe(other.userId);
  expect(await effects(f)).toEqual({requests:2,orders:0,seats:0,commands:0});
});
