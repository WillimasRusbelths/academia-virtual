import type { Pool, PoolClient } from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import type { EnrollmentTransactionDependencies } from '../../../infrastructure/database/enrollment-transaction.js';
import { createSystemEnrollmentTransaction, EnrollmentTransactionUnavailable } from '../../../infrastructure/database/enrollment-transaction.js';
import type { ReservationOfferingAccess } from '../../academic-offering/public/reservation-boundary.js';
import type { ReservationAdmission, ReservationAdmissionResult } from '../application/reserve.js';
import { EnrollmentError, enrollmentUuid, reservationGroupIds } from '../domain/enrollment-error.js';
import { formatInstant } from '../domain/instant.js';
import { decideReservation, discoverReservation } from './dispatch.js';
import { postgresInstantParameter } from './temporal.js';

/** Reserva directa: admite y decide en la misma transacción de la petición.
 *
 * No existe una coordinadora global. El alumno se bloquea en exclusiva (idempotencia
 * y una sola orden activa), cada grupo seleccionado en exclusiva (cupo) y curso y
 * docente compartidos (solo se leen). Dos alumnos de grupos distintos no se esperan.
 * La secuencia de admisión solo ordena el historial; no decide prioridad de cupo. */
export function createReservationAdmission(pool:Pool,authorization:EnrollmentTransactionDependencies,
  offeringFactory:(client:PoolClient)=>ReservationOfferingAccess):ReservationAdmission {
  const run=createSystemEnrollmentTransaction(pool,undefined,
    error=>error instanceof EnrollmentError||Boolean(authorization.preserve?.(error)));
  return {async admit(actor,selection,requestId){
    const intentionId=enrollmentUuid(selection.intentionId),groupIds=reservationGroupIds(selection.groupIds);enrollmentUuid(requestId);
    if(Object.keys(selection).sort().join(',')!=='groupIds,intentionId')throw new EnrollmentError({code:'VALIDATION_ERROR'});
    const digest=createHash('sha256').update(JSON.stringify(groupIds)).digest(),studentId=actor.userId.toLowerCase();
    let prior:ReservationAdmissionResult|undefined;
    const discover=(client:PoolClient)=>discoverReservation(client,offeringFactory(client),studentId,groupIds);
    return run({
      sharedParents:{exclusiveAccountId:studentId},
      async beforeDiscover(){prior=undefined;},
      discover,recheck:discover,
      async authorize(client){await authorization.revalidateInTransaction(client,actor,'enrollment:reserve-own');},
      async validate(client){
        type Row={id:string;state:'ADMITTED'|'CONFIRMED'|'REJECTED';selectionDigest:Buffer;decisionCode:string|null;at:string};
        const row=(await client.query<Row>(`SELECT id,state,"selectionDigest","decisionCode",(extract(epoch FROM "admittedAt")*1000000)::numeric(30,0)::text AS at
          FROM "ReservationRequest" WHERE "studentId"=$1 AND "intentionId"=$2 FOR UPDATE`,[studentId,intentionId])).rows[0];
        if(!row)return;
        if(!row.selectionDigest.equals(digest))throw new EnrollmentError({code:'IDEMPOTENCY_CONFLICT'});
        if(row.state==='ADMITTED'){prior={id:row.id,intentionId,state:'ADMITTED',admittedAt:formatInstant(BigInt(row.at))};return;}
        if(row.state==='REJECTED'){prior={id:row.id,intentionId,state:'REJECTED',decisionCode:row.decisionCode!};return;}
        const order=(await client.query<{id:string}>('SELECT id FROM "EnrollmentOrder" WHERE "requestId"=$1',[row.id])).rows[0];
        if(!order)throw new EnrollmentTransactionUnavailable();
        prior={id:row.id,intentionId,state:'CONFIRMED',orderId:order.id};
      },
      async apply(context):Promise<ReservationAdmissionResult>{
        if(prior)return prior;
        const id=randomUUID();
        const inserted=await context.client.query(`INSERT INTO "ReservationRequest" (id,"studentId","intentionId","selectionDigest","groupIds","admittedAt","admissionSequence","actorSessionReference","authVersion",state)
          VALUES ($1,$2,$3,$4,$5,$6,nextval('"ReservationRequest_admissionSequence_seq"'),$7,$8,'ADMITTED')`,
        [id,studentId,intentionId,digest,groupIds,postgresInstantParameter(context.decision.at),actor.sessionId,actor.authVersion.toString()]);
        if(inserted.rowCount!==1)throw new EnrollmentTransactionUnavailable();
        const outcome=await decideReservation(context,offeringFactory(context.client),{id,studentId,intentionId,groupIds},requestId);
        return outcome.state==='CONFIRMED'
          ?{id,intentionId,state:'CONFIRMED',orderId:outcome.orderId!}
          :{id,intentionId,state:'REJECTED',decisionCode:outcome.code};
      },
    });
  }};
}
