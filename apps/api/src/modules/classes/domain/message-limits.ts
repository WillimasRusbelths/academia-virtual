import { ClassError } from '../public/errors.js';

/** Confirmed admissions only, including hidden messages. A replay flag is a
 * trusted ledger decision, never a field accepted from the HTTP client. */
export function checkClassMessageQuota(history: readonly {
  readonly classId: string; readonly authorId: string; readonly acceptedAt: bigint;
}[], context: { readonly classId: string; readonly authorId: string; readonly at: bigint; readonly confirmedReplay?: boolean }): void {
  if (context.confirmedReplay) return;
  const own = history.filter(row => row.classId === context.classId && row.authorId === context.authorId);
  if (own.some(row => row.acceptedAt > context.at)) throw new ClassError('TEMPORARILY_UNAVAILABLE');
  const active = own.filter(row => row.acceptedAt > context.at - 10000000n);
  if (active.length < 10) return;
  const oldest = active.reduce((at, row) => row.acceptedAt < at ? row.acceptedAt : at, active[0].acceptedAt);
  throw new ClassError('RATE_LIMITED', undefined, Number((oldest + 10000000n - context.at + 999999n) / 1000000n));
}
