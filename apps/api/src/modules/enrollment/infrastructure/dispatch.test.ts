import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { createReservationDispatcher } from './dispatch.js';
import type { DispatchResult } from './dispatch.js';
import type * as transactions from '../../../infrastructure/database/enrollment-transaction.js';
import type * as connections from '../../../infrastructure/database/account-connection.js';
import { withAccountConnection } from '../../../infrastructure/database/account-connection.js';

const { transaction } = vi.hoisted(() => ({ transaction: vi.fn<() => Promise<DispatchResult>>() }));
vi.mock('../../../infrastructure/database/enrollment-transaction.js', async importOriginal => ({
  ...await importOriginal<typeof transactions>(),
  createSystemEnrollmentTransaction: () => transaction,
}));
vi.mock('../../../infrastructure/database/account-connection.js', async importOriginal => ({
  ...await importOriginal<typeof connections>(),
  withAccountConnection: vi.fn((_pool:Pool,work:(source:unknown)=>Promise<unknown>) => work({})),
}));

function worker() {
  return createReservationDispatcher({} as Pool, { async revalidateInTransaction() {} },
    () => { throw new Error('El control de lifecycle no consulta oferta.'); });
}
beforeEach(() => { vi.useFakeTimers(); vi.mocked(withAccountConnection).mockClear(); transaction.mockReset(); transaction.mockResolvedValue({ state: 'IDLE' }); });
afterEach(() => { vi.useRealTimers(); });

test('devuelve el lote tras ocho decisiones aunque quede trabajo y vuelve a adquirir',async()=>{
  let calls=0;transaction.mockImplementation(async()=>({state:++calls<=9?'CONFIRMED':'IDLE'}));
  const dispatcher=worker();
  try{
    dispatcher.start();await vi.advanceTimersByTimeAsync(20);
    expect(transaction).toHaveBeenCalledTimes(10);
    expect(withAccountConnection).toHaveBeenCalledTimes(2);
  }finally{await dispatcher.stop();}
});
test('devuelve el lote al superar 250 ms sin solapar transacciones',async()=>{
  let elapsed=0;const clock=vi.spyOn(performance,'now').mockImplementation(()=>elapsed);
  transaction.mockImplementation(async()=>{await new Promise(resolve=>setTimeout(resolve,130));elapsed+=130;return {state:'CONFIRMED'};});
  const dispatcher=worker();dispatcher.start();
  try{
    await vi.advanceTimersByTimeAsync(270);
    expect(withAccountConnection).toHaveBeenCalledTimes(2);
    expect(transaction).toHaveBeenCalledTimes(3);
  }finally{
    const stop=dispatcher.stop();await vi.advanceTimersByTimeAsync(200);await stop;clock.mockRestore();
  }
});

for (const state of ['CONFIRMED', 'REJECTED'] as const) test(`procesa la cola tras ${state} sin añadir 250 ms por decisión`, async () => {
  transaction.mockResolvedValueOnce({ state }).mockResolvedValueOnce({ state: 'CONFIRMED' });
  const dispatcher = worker();
  try {
    dispatcher.start(); dispatcher.start();
    await vi.advanceTimersByTimeAsync(10);
    expect(transaction).toHaveBeenCalledTimes(3); // Dos decisiones y el sondeo vacío.
  } finally { await dispatcher.stop(); }
});

test('cola vacía conserva sondeo de 250 ms para no ocupar el pool con un bucle activo', async () => {
  const dispatcher = worker();
  try {
    dispatcher.start(); await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(249); expect(transaction).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1); expect(transaction).toHaveBeenCalledTimes(2);
  } finally { await dispatcher.stop(); }
});

test('fallo transitorio conserva espera de 250 ms y no se reintenta en un bucle inmediato', async () => {
  transaction.mockRejectedValueOnce(new Error('Fallo de infraestructura simulado.'));
  const dispatcher = worker();
  try {
    dispatcher.start(); await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(249); expect(transaction).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1); expect(transaction).toHaveBeenCalledTimes(2);
  } finally { await dispatcher.stop(); }
});

test('no solapa decisiones y shutdown espera la activa e impide despachos nuevos', async () => {
  let release!: (value: DispatchResult) => void;
  transaction.mockImplementationOnce(() => new Promise<DispatchResult>(resolve => { release = resolve; }));
  const dispatcher = worker();
  dispatcher.start(); await vi.advanceTimersByTimeAsync(1000);
  expect(transaction).toHaveBeenCalledTimes(1);
  let stopped = false;
  const stop = dispatcher.stop().then(() => { stopped = true; });
  await Promise.resolve(); expect(stopped).toBe(false);
  release({ state: 'CONFIRMED' }); await stop;
  await vi.advanceTimersByTimeAsync(1000);
  expect(transaction).toHaveBeenCalledTimes(1);
  await expect(dispatcher.dispatchNext(randomUUID())).rejects.toMatchObject({ code: 'TEMPORARILY_UNAVAILABLE' });
});
