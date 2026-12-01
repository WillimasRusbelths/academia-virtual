import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

// Publish aggregate evidence only; private fixtures and credentials are never read.
const root = process.cwd();
const load = name => {
  assert.match(name, /^enrollment-load-[a-f0-9]{12}$/);
  const directory = path.join(root, 'load-test-results/enrollment', name);
  const summary = JSON.parse(readFileSync(path.join(directory, 'summary.json'), 'utf8'));
  const resources = readFileSync(path.join(directory, 'resources.txt'), 'utf8').trim()
    .split(/\r?\n/).map(line => line.trim().split(/\s+/).map(Number));
  const stats = readFileSync(path.join(directory, 'docker-stats.jsonl'), 'utf8').trim()
    .split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  const failuresPath = path.join(directory, 'failures.jsonl');
  const failures = existsSync(failuresPath) ? readFileSync(failuresPath, 'utf8').trim()
    .split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)) : [];
  // Export only a known abort message, never the complete private k6 log.
  const k6Log = path.join(root, '.cache', name, 'k6.log');
  const clientAbort = existsSync(k6Log) ? readFileSync(k6Log, 'utf8')
    .match(/test aborted: (Falló [a-z-]+; conservar resultados\.|Reserva sin confirmar en 30 segundos\.)/)?.[1] ?? null : null;
  const cpu = suffix => {
    const values = stats.filter(s => s.stats.Name.endsWith(suffix))
      .map(s => Number(s.stats.CPUPerc.replace('%', ''))).filter(Number.isFinite);
    return { samples: values.length, meanPercent: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
      maxPercent: values.length ? Math.max(...values) : null };
  };
  assert.equal(summary.run.project, name);
  assert.equal(summary.run.users, 100);
  return { name, summary, resources, failures, clientAbort, cpu: { api: cpu('-api-1'), postgres: cpu('-db-1') } };
};
const before = load(process.argv[2]), after = load(process.argv[3]);
assert.equal(before.summary.run.resourceExperiment, 'baseline');
assert.equal(after.summary.run.resourceExperiment, 'pg2');
const settings = before.summary.settings, updated = after.summary.settings;
for (const key of ['node', 'postgres', 'pool', 'argon2', 'lockSha256', 'sourceSha256']) {
  assert.deepEqual(settings[key], updated[key], `Changed configuration: ${key}`);
}
// Runner exports API first, then DB; API 2 CPU/1 GiB; DB 1 -> 2 CPU/512 MiB.
assert.deepEqual(before.resources, [[2000000000, 1073741824], [1000000000, 536870912]]);
assert.deepEqual(after.resources, [[2000000000, 1073741824], [2000000000, 536870912]]);
const passed = after.summary.functionalPassed && after.summary.diagnosticReferencesPassed;
const number = (r, metric, key) => r.summary.metrics[metric]?.values?.[key] ?? null;
const f = v => v === null ? 'Sin dato' : v.toFixed(2);
const yn = v => v ? 'Sí' : 'No';
const rows = [before, after].map(r => `| ${r === before ? '1' : '2'} CPU | ${number(r, 'users_authenticated', 'count')} | ${number(r, 'users_confirmed', 'count')} | ${r.summary.invariants?.sql?.confirmed ?? 'Sin dato'} | ${f(number(r, 'login_ms', 'p(95)'))} | ${f(number(r, 'read_ms', 'p(95)'))} | ${f(number(r, 'confirmation_ms', 'p(95)'))} | ${yn(r.summary.functionalPassed)} | ${yn(r.summary.diagnosticReferencesPassed)} |`);
const result = passed
  ? 'La ejecución con dos CPU completó el recorrido de 100 VU y sus referencias provisionales.'
  : 'La ejecución con dos CPU no aprobó conjuntamente el recorrido de 100 VU y sus referencias provisionales.';
const next = passed
  ? 'Repetir para comprobar estabilidad antes de preparar 250 VU. Este resultado no acredita 2500 usuarios ni constituye aceptación D10.'
  : 'No aumentar todavía los usuarios. Investigar el tiempo de transacciones, locks y espera del pool con un diagnóstico acotado; más CPU no ha resuelto por sí sola el criterio de aprobación.';
const payload = { publishedAt: new Date().toISOString(), result, next,
  preparationIncident: {
    project: 'enrollment-load-2a47a46b1ce2',
    run: JSON.parse(readFileSync(path.join(root, 'load-test-results/enrollment/enrollment-load-2a47a46b1ce2/run.json'), 'utf8')),
    interpretation: 'Startup deadline exceeded before k6; excluded from load comparisons; same 180s startup grace in both subsequent runs',
  },
  comparisonChecks: { sameProductAndScenarioHashes: true, sameRuntimePoolHashing: true, effectiveQuotasVerified: true },
  before, after,
  limitations: ['Una ejecución por configuración, en laptop compartida y con monitor instrumentado',
    'Percentiles de ejecuciones abortadas excluyen respuestas no completadas; no representan mejora porcentual global',
    'Solo reservas sin pagos y 100 cuentas; no acredita 2500 matrícula, 500 clases ni población de 15000',
    'Umbrales provisionales, no aceptación D10; ningún cambio de infraestructura de producción'] };
const destination = path.join(root, 'docs/sprint-2/evidence/recursos-postgresql');
writeFileSync(destination + '.json', JSON.stringify(payload, null, 2) + '\n');
const observations = [before, after].map(r => {
  const o = r.summary.observations;
  return `| ${r === before ? '1' : '2'} CPU | ${o.queuedMax} | ${o.poolWaitingMax} | ${o.lockWaitersMax} | ${o.recentUsersMax} | ${yn(r.summary.invariants?.passed)} |`;
});
const cpuRows = [before, after].map(r => `| ${r === before ? '1' : '2'} CPU | ${r.cpu.postgres.samples} | ${f(r.cpu.postgres.meanPercent)} | ${f(r.cpu.postgres.maxPercent)} | ${f(r.cpu.api.meanPercent)} | ${f(r.cpu.api.maxPercent)} |`);
const errorNotes = [before, after].map(r => {
  const errors = r.failures.map(e => e.code ? `SQLSTATE ${e.code} (${e.queryClass})` : `HTTP ${e.status} (${e.operation})`);
  return `- **${r === before ? '1' : '2'} CPU:** ${errors.length ? errors.join('; ') : 'sin fallos registrados en failures.jsonl'}. Aborto del cliente: ${r.clientAbort ?? 'sin mensaje disponible'}`;
});
writeFileSync(destination + '.md', `# Comparación de CPU de PostgreSQL con 100 VU

Fecha de publicación UTC: ${payload.publishedAt}. **${result}**
[Datos completos](recursos-postgresql.json).

## Método

Dos ejecuciones nuevas y secuenciales: \`${before.name}\` y \`${after.name}\`.
Se comprobaron hashes iguales de código, escenario y Compose base, versiones,
pool 10 y parámetros de hashing. La única diferencia configurada es la cuota CPU
de PostgreSQL: 1 → 2; memoria 512 MiB. API: 2 CPU/1 GiB. Generador: 1 CPU/512 MiB.
Cuotas efectivas verificadas en Docker. El override es
[compose.pg2.yml](../../../load-tests/enrollment/compose.pg2.yml).
No equivale a dos máquinas dedicadas: API, BD y generador comparten laptop/VM.
Ambas ejecuciones usan 180 s de gracia de arranque para compilar, sin relajar
los umbrales de carga. El intento \`enrollment-load-2a47a46b1ce2\` agotó el plazo
anterior antes de k6: se conserva como incidente de preparación en JSON y no se
cuenta como una prueba de capacidad.

Rampa de 20 s, meseta de 60 s y descenso de 10 s, salvo aborto. Login real,
catálogo, preview, admisión, sondeo de confirmación, repetición idempotente y
lectura de orden propia. Datos nuevos de igual estructura, un curso con diez grupos de diez
cupos; no hubo pagos ni llamadas externas. SQL se verifica con la API detenida.

## Resultado

Tiempos p95 en milisegundos. SQL final puede incluir confirmaciones posteriores
al aborto del cliente; no sustituye el recorrido completo.

| PostgreSQL | Login completado | Confirmadas k6 | Confirmadas SQL | Login p95 | Lectura p95 | Confirmación p95 | Recorrido | Referencias |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}

| PostgreSQL | Cola máxima | Espera pool máxima | Locks en espera máximos | Usuarios recientes máximos | Invariantes SQL aprobadas |
| --- | --- | --- | --- | --- | --- |
${observations.join('\n')}

El resultado global SQL también exige completar las 100 reservas. Un valor
negativo no significa por sí solo sobreventa o duplicados; los controles
individuales están en el JSON.

${errorNotes.join('\n')}

| PostgreSQL | Muestras CPU BD | CPU BD media % | CPU BD máxima % | CPU API media % | CPU API máxima % |
| --- | --- | --- | --- | --- | --- |
${cpuRows.join('\n')}

CPU 100 % equivale aproximadamente a un núcleo. Con cuota de dos núcleos,
100 % no implica saturación de la cuota. El muestreo puntual no demuestra
saturación sostenida y el monitor comparte el pool, añadiendo trabajo.

Usuarios recientes significa actividad en los últimos 15 s, no actividad
continua acreditada de todos durante la meseta. Los umbrales siguen siendo:
login p95 < 3 s, lectura < 1 s, admisión < 3 s, confirmación < 10 s;
100 logins, confirmaciones y replays; checks sin fallos y errores inesperados < 1 %.
No se relajaron para aprobar. Las interrupciones, checks y umbrales incumplidos
están conservados en JSON. Percentiles de pruebas abortadas son parciales;
no se calcula una mejora porcentual general.

## Decisión

${next}

No se incorpora caché ni balanceador con este experimento. No se evaluó una
caché con invalidación ni réplicas coordinadas: no se puede afirmar que sean
necesarias o innecesarias para la capacidad objetivo. Los datos de cupos,
pagos y permisos siguen revalidándose transaccionalmente. El cambio de CPU
afecta solo los proyectos aislados de prueba, no la configuración de producción.

Quedan pendientes 2500 concurrentes en matrícula, 500 en clases y el escenario
ampliado con pagos simulados y población representativa. Una ejecución por
configuración no demuestra causalidad exclusiva ni estabilidad repetida.
La prueba anterior \`enrollment-load-372a10b8535a\`, sin resumen final, continúa
excluida de los resultados aprobados. Los volúmenes se conservan para auditoría.
Reproducir siguiendo la [guía](../../../load-tests/enrollment/README.md).
`);
console.log(JSON.stringify({ result, next, before: before.name, after: after.name, published: destination + '.md' }, null, 2));
