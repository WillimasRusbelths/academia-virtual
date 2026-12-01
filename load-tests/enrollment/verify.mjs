import { writeFileSync } from 'node:fs';
import { loadEnvironment } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
import { assertTarget, manifest } from './prepare.mjs';

const environment = loadEnvironment(), db = createDatabase(environment);
try {
  await assertTarget(environment, db.pool);
  const m = manifest();
  const sql = (await db.pool.query(`SELECT
    (SELECT count(*)::int FROM "ReservationRequest") AS requests,
    (SELECT count(*)::int FROM "ReservationRequest" WHERE state='CONFIRMED') AS confirmed,
    (SELECT count(*)::int FROM "ReservationRequest" WHERE state<>'CONFIRMED') AS unconfirmed,
    (SELECT count(*)::int FROM "EnrollmentOrder") AS orders,
    (SELECT count(DISTINCT "studentId")::int FROM "EnrollmentOrder") AS students,
    (SELECT count(*)::int FROM "SeatReservation" WHERE state='CONFIRMED') AS seats,
    (SELECT count(*)::int FROM "EnrollmentOrder" WHERE "totalMinor"<>12500 OR currency<>'PEN' OR state<>'RESERVED'
      OR "expiresAt"-"confirmedAt"<>interval '86400 seconds') AS "invalidOrders",
    (SELECT count(*)::int FROM (SELECT "studentId",count(*) FROM "EnrollmentOrder" GROUP BY "studentId" HAVING count(*)>1) x) AS "duplicateStudents",
    (SELECT count(*)::int FROM (SELECT "requestId",count(*) FROM "EnrollmentOrder" GROUP BY "requestId" HAVING count(*)>1) x) AS "duplicateRequests",
    (SELECT count(*)::int FROM "Enrollment") AS enrollments,
    (SELECT count(*)::int FROM "VerifiedPayment") AS payments`)).rows[0];
  const groups = (await db.pool.query(`SELECT g.capacity,count(s."orderItemId") FILTER(WHERE s.state='CONFIRMED')::int AS reserved
    FROM "AcademicGroup" g LEFT JOIN "EnrollmentOrderItem" i ON i."groupId"=g.id
    LEFT JOIN "SeatReservation" s ON s."orderItemId"=i.id GROUP BY g.id ORDER BY g.id`)).rows;
  const identity = (await db.pool.query(`SELECT count(*)::int AS n FROM "ReservationRequest" r JOIN "EnrollmentOrder" o ON o."requestId"=r.id
    WHERE r."studentId"<>o."studentId" OR cardinality(r."groupIds")<>1
    OR NOT EXISTS (SELECT 1 FROM "EnrollmentOrderItem" i WHERE i."orderId"=o.id AND i."groupId"=r."groupIds"[1])`)).rows[0].n;
  const checks = { allConfirmed: sql.confirmed === m.count && sql.unconfirmed === 0,
    oneRequestAndOrderPerUser: sql.requests === m.count && sql.orders === m.count && sql.students === m.count,
    noDuplicateOrders: sql.duplicateStudents === 0 && sql.duplicateRequests === 0,
    noOverselling: groups.every(g => g.reserved <= g.capacity && g.reserved >= 0),
    oneSeatPerUser: sql.seats === m.count, correctPriceAndDeadline: sql.invalidOrders === 0,
    sameOwnerAndSelection: identity === 0, noPaymentsOrPaidEnrollments: sql.payments === 0 && sql.enrollments === 0 };
  const report = { at: new Date().toISOString(), expectedUsers: m.count, sql, groups, checks, passed: Object.values(checks).every(Boolean) };
  writeFileSync('/load-private/invariants.json', JSON.stringify(report), { mode: 0o600 });
  console.log(JSON.stringify({ invariantsPassed: report.passed, checks }));
  if (!report.passed) process.exitCode = 1;
} finally { await db.close(); }
