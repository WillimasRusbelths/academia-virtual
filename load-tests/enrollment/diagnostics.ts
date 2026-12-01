import type { Request } from 'express';
import type { Pool } from 'pg';

export function enrollmentRoute(request:Pick<Request,'path'|'method'>):string {
  const p=request.path;
  if(p==='/api/v1/auth/login')return 'login';
  if(p==='/api/v1/enrollment/offerings')return 'offerings';
  if(p==='/api/v1/enrollment/selection-preview')return 'preview';
  if(p==='/api/v1/enrollment/reservation-requests')return request.method==='POST'?'admission':'requests';
  if(/^\/api\/v1\/enrollment\/reservation-requests\/[^/]+$/.test(p))return 'request-status';
  if(/^\/api\/v1\/enrollment\/orders\/[^/]+$/.test(p))return 'own-order';
  return 'other';
}
export function enrollmentQueryClass(input:unknown):string {
  const sql=typeof input==='string'?input:input&&typeof input==='object'&&'text' in input?String(input.text):'';
  const verb=sql.trim().split(/\s+/)[0]?.toUpperCase()??'OTHER';
  if(['BEGIN','COMMIT','ROLLBACK','SAVEPOINT','RELEASE'].includes(verb))return verb;
  if(verb==='SET')return 'SET';
  const table=['DispatchState','AdmissionSequence','User','Session','AcademicCourse','AcademicGroup',
    'EnrollmentOrderItem','EnrollmentOrder','SeatReservation','ReservationRequest','VerifiedPayment',
    'Enrollment','CoursePrice','RateBucket','RateEvent','AuditEvent'].find(name=>sql.includes('"'+name+'"'))??'OTHER';
  const lock=/FOR (UPDATE|SHARE|NO KEY UPDATE|KEY SHARE)/.exec(sql)?.[1].replaceAll(' ','_');
  return (lock?'LOCK_'+lock:verb)+'_'+table;
}
/** Clasifica el préstamo completo; solo recibe clases finitas, nunca SQL o IDs. */
export function enrollmentLeaseClass(kinds:readonly string[]):string {
  const enrollment=kinds.some(k=>/_(AcademicCourse|AcademicGroup|EnrollmentOrder|EnrollmentOrderItem|SeatReservation|ReservationRequest|DispatchState|AdmissionSequence|VerifiedPayment|Enrollment|CoursePrice)$/.test(k));
  if(enrollment)return 'enrollment';
  if(kinds.some(k=>/_(User|Session|RateBucket|RateEvent)$/.test(k)))return 'identity';
  return 'other';
}
/** Query text is classified in memory and discarded; no SQL, IDs or parameters exported. */
export async function enrollmentBlockers(pool:Pool){
  const rows=(await pool.query<{waiting:string;blocking:string;waitMs:number;holderMs:number;state:string}>(`SELECT w.query AS waiting,b.query AS blocking,
    (extract(epoch FROM clock_timestamp()-w.query_start)*1000)::float8 AS "waitMs",
    (extract(epoch FROM clock_timestamp()-b.xact_start)*1000)::float8 AS "holderMs",b.state
    FROM pg_stat_activity w CROSS JOIN LATERAL unnest(pg_blocking_pids(w.pid)) p(pid)
    JOIN pg_stat_activity b ON b.pid=p.pid WHERE w.datname=current_database() AND w.pid<>pg_backend_pid()`)).rows;
  return rows.map(r=>({waiting:enrollmentQueryClass(r.waiting),blocking:enrollmentQueryClass(r.blocking),
    waitMs:r.waitMs,holderMs:r.holderMs,state:['active','idle in transaction','idle'].includes(r.state)?r.state:'other'}));
}
