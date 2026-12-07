import type { PoolClient } from 'pg';
import { isAccountId } from '../../modules/users/public/account.js';

/** Referencias internas validadas, copiadas y ordenadas; no conserva arrays del llamante. */
export function canonicalLockIds(ids: readonly string[]): readonly string[] {
  if (!Array.isArray(ids) || !ids.every(isAccountId)) {
    throw new TypeError('Referencias de bloqueo no válidas. Valores omitidos.');
  }
  return Object.freeze([...new Set(ids.map(id => id.toLowerCase()))].sort());
}

/** Modo de bloqueo de cuentas. Nunca KEY SHARE: no detiene cambios de rol/estado. */
export type AccountLockMode = 'UPDATE' | 'SHARE';

/** Capacidad compartida de infraestructura. Requiere BEGIN del llamante.
 * Solo aquí se conoce la tabla física de cuentas; no decide elegibilidad ni permisos.
 * FOR UPDATE (por defecto) y FOR SHARE coordinan también los cambios de rol/estado que
 * no modifican claves: todo UPDATE de "User" espera a ambos. SHARE es solo para quien
 * no escribe cuentas en su transacción: varias lecturas de la misma cuenta no se esperan.
 */
export async function lockAccounts(client: PoolClient, ids: readonly string[], mode: AccountLockMode = 'UPDATE'): Promise<void> {
  if (mode !== 'UPDATE' && mode !== 'SHARE') throw new TypeError('Modo de bloqueo de cuentas no válido.');
  const ordered = canonicalLockIds(ids);
  if (ordered.length === 0) return;
  await client.query(`SELECT id FROM "User" WHERE id=ANY($1::uuid[]) ORDER BY id FOR ${mode}`, [ordered]);
  // Una cuenta ausente no revela información antes de reautorizar al actor.
  // La asignación/elegibilidad vigente se comprueba por la superficie de usuarios.
}

/** Igual que lockAccounts, pero solo las cuentas indicadas quedan en exclusiva; el
 * resto se comparte. Se recorre el mismo orden canónico, una fila por vez, para
 * que escritores exclusivos y compartidos nunca se crucen en orden distinto. */
export async function lockAccountsSharing(client: PoolClient, ids: readonly string[], exclusive: readonly string[]): Promise<void> {
  const ordered = canonicalLockIds(ids), owners = new Set(canonicalLockIds(exclusive));
  for (const id of ordered) {
    await client.query(`SELECT id FROM "User" WHERE id=$1 FOR ${owners.has(id) ? 'UPDATE' : 'SHARE'}`, [id]);
  }
}
