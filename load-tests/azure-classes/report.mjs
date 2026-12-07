// az vm run-command solo devuelve los últimos 4096 bytes de stdout: el informe de collect.mjs
// debe caber en una sola línea por debajo de ese límite o finish.mjs no lo encuentra.
export const ARM_LIMIT = 3500;
// Recortes progresivos del diagnóstico (filas de SQL, filas de esperas/bloqueos, caracteres por texto).
const STEPS = [[15, 12, 160], [10, 8, 120], [8, 6, 100], [6, 5, 80], [4, 3, 60], [2, 2, 40]];

/** Una línea JSON de como máximo `limit` bytes; nunca recorta los campos que usa el veredicto. */
export function fit(report, limit = ARM_LIMIT) {
  const { waits, blocked, statements } = report.diagnostics ?? {};
  for (const [sql, rows, chars] of STEPS) {
    const clip = value => typeof value === 'string' && value.length > chars ? value.slice(0, chars) + '...' : value;
    const trim = (list, n) => Array.isArray(list)
      ? list.slice(0, n).map(item => item && typeof item === 'object' ? Object.fromEntries(Object.entries(item).map(([k, v]) => [k, clip(v)])) : clip(item))
      : list ?? null;
    // waits/blocked de diagnostics.mjs: { observations, top: [{ key, count, share }] }.
    const ranking = (value, n) => value && Array.isArray(value.top) ? { ...value, top: trim(value.top, n) } : trim(value, n);
    const text = JSON.stringify({ ...report, diagnostics: { trimmed: sql < 15 || undefined, waits: ranking(waits, rows), blocked: ranking(blocked, rows),
      statements: statements ? { totalMs: statements.totalMs, statements: trim(statements.statements, sql) } : null } });
    if (Buffer.byteLength(text) <= limit) return text;
  }
  const text = JSON.stringify({ ...report, diagnostics: null });
  if (Buffer.byteLength(text) > limit) throw new Error('Informe agregado demasiado grande para la respuesta de Azure.');
  return text;
}
