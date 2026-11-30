import { test,expect } from 'vitest';
import { identityDatabase } from '../../apps/api/tests/support/identity-database.js';
import { Diagnostics } from './diagnostics.ts';
test('modo de latencia HTTP sin instalar trazas no publica SQL ni pool como cero',async()=>{
  const diagnostic=new Diagnostics('wall-only-controls');
  await diagnostic.operation('me',async()=>{await new Promise(resolve=>setTimeout(resolve,5));});
  const result=diagnostic.write();expect(result.sqlTracing).toBe(false);
  expect(result.metrics['me/wall']?.count).toBe(1);
  for(const key of ['me/queries','me/sqlTotal','me/poolTotal'])expect(result.metrics).not.toHaveProperty(key);
});
test('telemetría conserva promesas/callbacks, correlación concurrente y omite SQL/valores',async()=>{
  const context=await identityDatabase('diagnostics');
  try{
    const diagnostic=new Diagnostics('diagnostic-controls');diagnostic.install(context.database.pool);
    const canary='private-diagnostic-canary';
    await Promise.all(Array.from({length:25},async()=>diagnostic.operation('me',async()=>{
      expect((await context.database.pool.query('SELECT $1::text AS value',[canary])).rows[0].value).toBe(canary);
      const client=await context.database.pool.connect();
      try{
        await client.query('SELECT 1');
        await new Promise<void>((resolve,reject)=>client.query('SELECT 2',(error,result)=>{if(error)reject(error);else{expect(result.rows[0]['?column?']).toBe(2);resolve();}}));
      }finally{client.release();}
    })));
    const result=diagnostic.write();expect(result.metrics['me/queries']).toMatchObject({count:25,p50:3,max:3});
    expect(result.metrics['me/sql/OTHER']?.count).toBe(75);
    expect(JSON.stringify(result)).not.toContain(canary);expect(JSON.stringify(result)).not.toContain('SELECT');
  }finally{await context.cleanup();}
},120000);

test('diagnóstico de fallos conserva el error original y exporta solo SQLSTATE sin mensaje ni parámetros',async()=>{
  const context=await identityDatabase('diagnostic_failures'),failures:unknown[]=[];
  const diagnostic=new Diagnostics('failure-controls',event=>{failures.push(event);});
  diagnostic.install(context.database.pool);
  const canary='private-failure-canary';
  try{
    await diagnostic.operation('other',async()=>{
      await expect(context.database.pool.query('SELECT $1::integer',[canary])).rejects.toMatchObject({code:'22P02'});
      const client=await context.database.pool.connect();
      try{
        await new Promise<void>((resolve,reject)=>client.query('SELECT $1::integer',[canary],error=>{
          try{expect(error).toMatchObject({code:'22P02'});resolve();}catch(failure){reject(failure);}
        }));
      }finally{client.release();}
    });
    expect(failures).toEqual([{route:'other',queryClass:'OTHER',code:'22P02'},{route:'other',queryClass:'OTHER',code:'22P02'}]);
    expect(JSON.stringify(failures)).not.toContain(canary);expect(JSON.stringify(failures)).not.toContain('SELECT');
    diagnostic.write();
  }finally{await context.cleanup();}
},120000);
