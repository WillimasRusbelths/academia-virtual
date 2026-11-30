import type { Pool, PoolClient } from 'pg';

/** Infraestructura interna: reserva una conexión del mismo pool, nunca otro pool.
 * Cada operación sigue haciendo BEGIN/COMMIT. Rollback o error rompe la afinidad.
 * El consumidor debe esperar cada operación antes de iniciar la siguiente. */
export interface AccountConnectionSource {
  connect(): Promise<PoolClient>;
  release(client: PoolClient, broken: boolean, committed: boolean): void;
}
export async function withAccountConnection<T>(pool: Pool, work: (source: AccountConnectionSource) => Promise<T>): Promise<T> {
  let client: PoolClient | undefined, invalid = false, active = false, closed = false;
  const onError = () => { invalid = true; };
  const discard = (broken: boolean) => {
    if (!client) return;
    const previous = client; client = undefined;
    previous.release(broken); previous.removeListener('error', onError); invalid = false;
  };
  const acquire = async () => {
    if (closed || active) throw new Error('Conexión transaccional fuera de alcance o en uso.');
    active = true;
    try {
      if (invalid) discard(true);
      if (!client) { client = await pool.connect(); client.on('error', onError); }
      return client;
    } catch (error) { active = false; throw error; }
  };
  // El plazo del lote empieza con una conexión adquirida, no mientras espera pool.
  await acquire(); active = false;
  try {
    return await work({ connect: acquire, release(current, broken, committed) {
      if (!active || current !== client) throw new Error('Liberación transaccional fuera de alcance.');
      active = false;
      if (closed || broken || invalid || !committed) discard(broken || invalid);
    } });
  } finally {
    closed = true;
    if (!active) discard(invalid);
  }
}
