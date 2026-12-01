import { expect, test } from 'vitest';
import { identityDatabase } from '../../apps/api/tests/support/identity-database.js';
import { waitForBlockedBy } from '../../apps/api/tests/support/locks.js';
import { Diagnostics } from '../identity/diagnostics.ts';
import { enrollmentBlockers, enrollmentQueryClass, enrollmentRoute, enrollmentLeaseClass } from './diagnostics.ts';

test('rutas y SQL se clasifican sin exportar identificadores ni texto arbitrario',()=>{
  expect(enrollmentRoute({path:'/api/v1/enrollment/orders/private-order',method:'GET'})).toBe('own-order');
  expect(enrollmentRoute({path:'/api/v1/enrollment/reservation-requests/private-intention',method:'GET'})).toBe('request-status');
  expect(enrollmentRoute({path:'/api/v1/enrollment/reservation-requests',method:'POST'})).toBe('admission');
  expect(enrollmentQueryClass('SELECT id FROM "AcademicCourse" WHERE id=$1 FOR SHARE')).toBe('LOCK_SHARE_AcademicCourse');
  expect(enrollmentQueryClass({text:'SELECT id FROM "DispatchState" FOR UPDATE',values:['private']})).toBe('LOCK_UPDATE_DispatchState');
  expect(enrollmentQueryClass('SELECT private_canary')).toBe('SELECT_OTHER');
  expect(enrollmentLeaseClass(['BEGIN','LOCK_UPDATE_User','SELECT_Session','COMMIT'])).toBe('identity');
  expect(enrollmentLeaseClass(['BEGIN','LOCK_UPDATE_User','LOCK_SHARE_AcademicCourse','COMMIT'])).toBe('enrollment');
  expect(enrollmentLeaseClass(['SELECT_OTHER'])).toBe('other');
});

test('préstamos separan identidad y matrícula sin mezclar reutilización, callbacks o rollback',async()=>{
  const context=await identityDatabase('enrollment_leases');
  const diagnostic=new Diagnostics('enrollment-leases',undefined,{queryClass:enrollmentQueryClass,leaseClass:enrollmentLeaseClass});
  diagnostic.install(context.database.pool);
  try{
    await diagnostic.operation('request-status',async()=>{
      const identity=await context.database.pool.connect();
      try{
        await identity.query('BEGIN');await identity.query('SELECT id FROM "Session" LIMIT 0');
        await identity.query('COMMIT');
      }finally{identity.release();}
      const enrollment=await context.database.pool.connect();expect(enrollment).toBe(identity);
      try{
        await enrollment.query('BEGIN');
        await new Promise<void>((resolve,reject)=>enrollment.query('SELECT id FROM "EnrollmentOrder" LIMIT 0',error=>error?reject(error):resolve()));
        await enrollment.query('ROLLBACK');
      }finally{enrollment.release();}
      await new Promise<void>((resolve,reject)=>context.database.pool.connect((error,client,release)=>{
        if(error||!client)return reject(error??new Error('Cliente ausente.'));
        client.query('SELECT id FROM "User" LIMIT 0',failure=>{
          release(failure??undefined);if(failure)reject(failure);else resolve();
        });
      }));
    });
    const result=diagnostic.write();
    for(const phase of ['identity','enrollment']){
      const prefix='request-status/lease/'+phase+'/';
      const count=phase==='identity'?2:1;
      expect(result.metrics[prefix+'held'].count).toBe(count);
      expect(result.metrics[prefix+'pool'].count).toBe(count);
      expect(result.metrics[prefix+'queries']).toMatchObject({count,total:phase==='identity'?4:3});
      expect(result.metrics[prefix+'held'].total).toBeGreaterThanOrEqual(result.metrics[prefix+'sql'].total);
    }
    expect(result.metrics['request-status/queries']).toMatchObject({count:1,total:7});
    expect(JSON.stringify(result)).not.toContain('SELECT id FROM');
  }finally{await context.cleanup();}
},120000);

test('duración de transacción incluye el tiempo con conexión retenida y conserva rollback',async()=>{
  const context=await identityDatabase('enrollment_timing');
  try{
    const diagnostic=new Diagnostics('enrollment-timing',undefined,{queryClass:enrollmentQueryClass});
    diagnostic.install(context.database.pool);
    await diagnostic.operation('request-status',async()=>{
      const client=await context.database.pool.connect();
      try{
        await client.query('BEGIN');await new Promise(resolve=>setTimeout(resolve,20));await client.query('COMMIT');
        await client.query('BEGIN');await client.query('ROLLBACK');
      }finally{client.release();}
    });
    const result=diagnostic.write();
    expect(result.metrics['request-status/transaction/COMMIT']).toMatchObject({count:1});
    expect(result.metrics['request-status/transaction/COMMIT'].max).toBeGreaterThanOrEqual(15);
    expect(result.metrics['request-status/transaction/ROLLBACK']).toMatchObject({count:1});
  }finally{await context.cleanup();}
},120000);

test('observador detecta bloqueador real sin conservar SQL, parámetros ni PID',async()=>{
  const context=await identityDatabase('enrollment_blockers');
  const holder=await context.database.pool.connect(),waiter=await context.database.pool.connect();
  let pending:Promise<unknown>|undefined;
  try{
    await holder.query('BEGIN');await holder.query('SELECT pg_advisory_xact_lock(987654321) /* private-blocker-canary */');
    const pid=(await holder.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    pending=waiter.query('SELECT pg_advisory_xact_lock(987654321)');
    await waitForBlockedBy(context.database.pool,pid);
    const rows=await enrollmentBlockers(context.database.pool);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toMatchObject({waiting:'SELECT_OTHER',blocking:'SELECT_OTHER',state:'idle in transaction'});
    expect(rows[0].holderMs).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(rows)).not.toMatch(/private-blocker-canary|987654321|pg_advisory|"pid"/);
  }finally{await holder.query('ROLLBACK');await pending;holder.release();waiter.release();await context.cleanup();}
},120000);
