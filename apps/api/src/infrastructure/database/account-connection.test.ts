import { EventEmitter } from 'node:events';
import type { Pool, PoolClient } from 'pg';
import { expect, test, vi } from 'vitest';
import { withAccountConnection } from './account-connection.js';
import type { AccountConnectionSource } from './account-connection.js';
import { accountTransaction } from './account-transaction.js';

function fixture(){
  const clients=Array.from({length:4},()=>Object.assign(new EventEmitter(),{
    query:vi.fn(async(sql:string)=>{void sql;return {rows:[],rowCount:0};}),release:vi.fn(),
  }));
  let cursor=0;const connect=vi.fn(async()=>clients[cursor++] as unknown as PoolClient);
  const pool={connect} as unknown as Pool;
  const run=(source:AccountConnectionSource,work:()=>Promise<unknown>=async()=>42)=>
    accountTransaction(pool,work,()=>new Error('unavailable'),()=>false,source);
  return {clients,connect,pool,run};
}
test('dos commits conservan transacciones independientes usando una conexión del mismo pool',async()=>{
  const f=fixture();
  await withAccountConnection(f.pool,async source=>{
    expect(await f.run(source)).toBe(42);expect(await f.run(source)).toBe(42);
    expect(f.clients[0].release).not.toHaveBeenCalled();
  });
  expect(f.connect).toHaveBeenCalledTimes(1);expect(f.clients[0].release).toHaveBeenCalledExactlyOnceWith(false);
  expect(f.clients[0].query.mock.calls.map(([sql])=>sql)).toEqual(['BEGIN',"SET LOCAL lock_timeout = '3s'",'COMMIT','BEGIN',"SET LOCAL lock_timeout = '3s'",'COMMIT']);
});
test('rollback confirmado no reutiliza la conexión en el reintento y mantiene el presupuesto',async()=>{
  const f=fixture();let attempts=0;
  await withAccountConnection(f.pool,async source=>{
    await expect(f.run(source,async()=>{attempts++;throw {code:'40001'};})).rejects.toThrow('unavailable');
  });
  expect(attempts).toBe(3);expect(f.connect).toHaveBeenCalledTimes(3);
  for(const client of f.clients.slice(0,3)){
    expect(client.query.mock.calls.at(-1)?.[0]).toBe('ROLLBACK');
    expect(client.release).toHaveBeenCalledExactlyOnceWith(false);
  }
});
test('commit ambiguo no se reintenta y devuelve la conexión sin conservar afinidad',async()=>{
  const f=fixture();
  f.clients[0].query.mockImplementation(async sql=>{if(sql==='COMMIT')throw new Error('connection');return {rows:[],rowCount:0};});
  await expect(withAccountConnection(f.pool,source=>f.run(source))).rejects.toThrow('unavailable');
  expect(f.connect).toHaveBeenCalledTimes(1);expect(f.clients[0].release).toHaveBeenCalledTimes(1);
});
test('error de conexión entre transacciones destruye la conexión antes de la siguiente',async()=>{
  const f=fixture();
  await withAccountConnection(f.pool,async source=>{
    await f.run(source);f.clients[0].emit('error',new Error('private'));
    await f.run(source);
  });
  expect(f.connect).toHaveBeenCalledTimes(2);expect(f.clients[0].release).toHaveBeenCalledExactlyOnceWith(true);
  expect(f.clients[1].release).toHaveBeenCalledExactlyOnceWith(false);
});
test('concurrencia y uso después de cerrar se rechazan sin liberar dos veces',async()=>{
  const f=fixture();let escaped:AccountConnectionSource|undefined;
  await withAccountConnection(f.pool,async source=>{
    escaped=source;const client=await source.connect();
    await expect(source.connect()).rejects.toThrow('en uso');
    source.release(client,false,true);
  });
  await expect(escaped!.connect()).rejects.toThrow('fuera de alcance');
  expect(f.clients[0].release).toHaveBeenCalledTimes(1);
});
test('una excepción del lote devuelve la conexión adquirida y no oculta el error',async()=>{
  const f=fixture(),error=new Error('failure');
  await expect(withAccountConnection(f.pool,async()=>{throw error;})).rejects.toBe(error);
  expect(f.clients[0].release).toHaveBeenCalledExactlyOnceWith(false);
});
