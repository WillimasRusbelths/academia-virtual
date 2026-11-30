import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { loadEnvironment } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
import { assertTarget, manifest } from './prepare.mjs';

const db=createDatabase(loadEnvironment());
try {
  await assertTarget(loadEnvironment(),db.pool);
  const fixture=manifest(),groups=fixture.accounts.map(a=>a.groupId).filter((v,i,a)=>a.indexOf(v)===i);
  const old=`SELECT o.id FROM "EnrollmentOrder" o WHERE
    ($1::boolean AND o."studentId"=$2) OR (o.id=$3::uuid AND o."studentId"=$2)
    OR EXISTS (SELECT 1 FROM "EnrollmentOrderItem" i WHERE i."orderId"=o.id AND i."groupId"=ANY($4::uuid[])) ORDER BY o.id`;
  const current=`WITH orders AS (
    SELECT o.id FROM "EnrollmentOrder" o WHERE
    ($1::boolean AND o."studentId"=$2) OR (o.id=$3::uuid AND o."studentId"=$2)
    OR EXISTS (SELECT 1 FROM "EnrollmentOrderItem" i WHERE i."orderId"=o.id AND i."groupId"=ANY($4::uuid[]))
  ), items AS (SELECT "courseId","groupId" FROM "EnrollmentOrderItem" WHERE "orderId" IN (SELECT id FROM orders))
  SELECT ARRAY(SELECT id FROM orders ORDER BY id) AS "orderIds",
    ARRAY(SELECT "groupId" FROM items UNION SELECT unnest($4::uuid[])) AS "groupIds",
    ARRAY(SELECT DISTINCT "courseId" FROM items ORDER BY "courseId") AS "courseIds"`;
  const union=`WITH orders AS (
    SELECT id FROM "EnrollmentOrder" WHERE $1::boolean AND "studentId"=$2
    UNION SELECT id FROM "EnrollmentOrder" WHERE id=$3::uuid AND "studentId"=$2
    UNION SELECT o.id FROM "EnrollmentOrder" o JOIN "EnrollmentOrderItem" i ON i."orderId"=o.id WHERE i."groupId"=ANY($4::uuid[])
  ), items AS (SELECT "courseId","groupId" FROM "EnrollmentOrderItem" WHERE "orderId" IN (SELECT id FROM orders))
  SELECT ARRAY(SELECT id FROM orders ORDER BY id) AS "orderIds",
    ARRAY(SELECT "groupId" FROM items UNION SELECT unnest($4::uuid[])) AS "groupIds",
    ARRAY(SELECT DISTINCT "courseId" FROM items ORDER BY "courseId") AS "courseIds"`;
  const plans=[];
  const owner=(await db.pool.query('SELECT id,"studentId" FROM "EnrollmentOrder" ORDER BY id LIMIT 1')).rows[0];
  assert(owner);
  const profiles=[['offerings',[false,fixture.accounts[0].id,null,groups]],
    ['request-status',[true,fixture.accounts[0].id,null,[]]],['preview',[false,fixture.accounts[0].id,null,groups.slice(0,1)]],
    ['own-order',[false,owner.studentId,owner.id,[]]]];
  for(const [profile,input] of profiles){
  const variants=[['old-orders',old],['grouped-or',current],['grouped-union',union]];
  const timesByName=Object.fromEntries(variants.map(([name])=>[name,[]]));
  for(const [,sql] of variants)await db.pool.query(sql,input);
  for(let n=0;n<12;n++)for(let i=0;i<variants.length;i++){
    const [name,sql]=variants[(i+n)%variants.length],started=performance.now();
    await db.pool.query(sql,input);timesByName[name].push(performance.now()-started);
  }
  for(const [name,sql] of variants){
    const plan=(await db.pool.query('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) '+sql,input)).rows[0]['QUERY PLAN'][0];
    plans.push({profile,name,wallMs:timesByName[name],totalCost:plan.Plan['Total Cost'],executionMs:plan['Execution Time'],planningMs:plan['Planning Time'],jit:plan.JIT??null});
  }
  const normalize=r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,[...v].sort()]));
  const grouped=(await db.pool.query(current,input)).rows[0];
  assert.deepEqual(normalize(grouped),normalize((await db.pool.query(union,input)).rows[0]));
  const ids=(await db.pool.query(old,input)).rows.map(r=>r.id);
  assert.deepEqual([...ids].sort(),[...grouped.orderIds].sort());
  const items=ids.length?(await db.pool.query('SELECT "courseId","groupId" FROM "EnrollmentOrderItem" WHERE "orderId"=ANY($1::uuid[])',[ids])).rows:[];
  assert.deepEqual([...new Set([...input[3],...items.map(r=>r.groupId)])].sort(),[...grouped.groupIds].sort());
  assert.deepEqual([...new Set(items.map(r=>r.courseId))].sort(),[...grouped.courseIds].sort());
  }
  const settings=(await db.pool.query("SELECT name,setting FROM pg_settings WHERE name IN ('jit','jit_above_cost','jit_inline_above_cost','jit_optimize_above_cost')")).rows;
  const report={at:new Date().toISOString(),scope:'Isolated read-only SQL diagnosis; same dataset and parameters, rotated query order after warmup, no SQL/identifiers exported',plans,settings,equivalentReferences:true,
    limitations:['old-orders excludes the separate item lookup and is not a full-projection timing',
      'Estimated plan costs are not milliseconds; wall time includes scheduling and driver',
      'One isolated dataset and small read-only sample, not concurrent capacity']};
  writeFileSync('/load-private/read-plans.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify(report));
}finally{await db.close();}
