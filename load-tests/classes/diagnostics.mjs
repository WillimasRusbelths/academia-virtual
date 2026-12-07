/** Diagnóstico de la carga de clases: en qué espera cada conexión activa y qué SQL
 * gasta el tiempo de la base. Solo texto SQL con marcadores ($1…), nunca valores. */
export const SQL_PREFIX = 110;
export const normalize = (text, size = SQL_PREFIX) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, size);
const add = (counts, key) => { counts[key] = (counts[key] ?? 0) + 1; };

/** Una muestra de pg_stat_activity (conexiones activas, sin el monitor) a conteos:
 *  waits:   "<tipo:evento de espera o CPU> | <SQL>"
 *  blocked: "<SQL que espera un bloqueo> ⟵ <estado> | <SQL de quien lo tiene>" (una vez por par y espera). */
export function sampleKeys(backends) {
  const waits = {}, blocked = {};
  for (const backend of backends ?? []) {
    const query = normalize(backend.query);
    add(waits, `${backend.wait ?? 'CPU'} | ${query}`);
    const pairs = new Set((backend.blockers ?? []).map(blocker => `${query} ⟵ ${blocker.state ?? '?'} | ${normalize(blocker.query)}`));
    for (const pair of pairs) add(blocked, pair);
  }
  return { waits, blocked };
}

function ranking(samples, field, top) {
  const total = {};let observations = 0;
  for (const sample of samples) for (const [key, count] of Object.entries(sample.db?.[field] ?? {})) {
    total[key] = (total[key] ?? 0) + count;observations += count;
  }
  return { observations, top: Object.entries(total).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, top)
    .map(([key, count]) => ({ key, count, share: Number((count / observations).toFixed(3)) })) };
}
/** Suma las muestras de toda la corrida; reparto sobre el total de observaciones. */
export function aggregate(samples, top = 15) {
  const sampled = samples.filter(sample => sample.db?.waits);
  return { samples: sampled.length, waits: ranking(sampled, 'waits', top), blocked: ranking(sampled, 'blocked', top) };
}

const round = (value, digits = 1) => Number(value.toFixed(digits));
/** Diferencia de pg_stat_statements entre el arranque de la API y el momento actual. */
export function statementDelta(before, after, top = 25) {
  const base = new Map(before.map(row => [row.queryid, row]));
  const rows = after.flatMap(row => {
    const previous = base.get(row.queryid), calls = row.calls - (previous?.calls ?? 0);
    if (calls <= 0 || /pg_stat_/.test(row.query)) return [];
    const totalMs = row.totalMs - (previous?.totalMs ?? 0);
    return [{ query: normalize(row.query, 160), calls, totalMs, meanMs: totalMs / calls,
      dirtied: row.dirtied - (previous?.dirtied ?? 0), walBytes: row.walBytes - (previous?.walBytes ?? 0) }];
  });
  const totalMs = rows.reduce((sum, row) => sum + row.totalMs, 0);
  return { totalMs: round(totalMs), statements: rows.sort((a, b) => b.totalMs - a.totalMs).slice(0, top).map(row => ({
    ...row, totalMs: round(row.totalMs), meanMs: round(row.meanMs, 3), share: totalMs ? Number((row.totalMs / totalMs).toFixed(3)) : 0 })) };
}
