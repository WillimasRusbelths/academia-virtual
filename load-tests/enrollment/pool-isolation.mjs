import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const directory = path.resolve(process.argv[2] ?? '');
if (!directory.startsWith(path.resolve('load-test-results/enrollment') + path.sep)) throw new Error('Directorio aislado requerido.');
const summary = JSON.parse(readFileSync(path.join(directory, 'summary.json'), 'utf8'));
const routes = ['login', 'offerings', 'preview', 'admission', 'requests', 'request-status', 'own-order', 'background', 'monitor', 'other'];
const metrics = summary.observations.routes;
const rows = [];
for (const route of routes) for (const phase of ['identity', 'enrollment', 'other']) {
  const prefix = `${route}/lease/${phase}/`, held = metrics?.[prefix + 'held'];
  if (!held) continue;
  const pool = metrics[prefix + 'pool'], sql = metrics[prefix + 'sql'], queries = metrics[prefix + 'queries'];
  if (![held, pool, sql, queries].every(m => m.count === held.count && Number.isFinite(m.total) && m.total >= 0)) throw new Error('Métricas de préstamo inconsistentes.');
  rows.push({ route, phase, leases: held.count, heldTotalMs: held.total, heldP95Ms: held.p95,
    poolTotalMs: pool.total, poolP95Ms: pool.p95, sqlTotalMs: sql.total,
    nonSqlHeldTotalMs: Math.max(0, held.total - sql.total), queries: queries.total });
}
if (!rows.length) throw new Error('Esta ejecución no contiene instrumentación por préstamos.');
const phaseTotals = ['identity', 'enrollment', 'other'].map(phase => ({ phase,
  heldTotalMs: rows.filter(r => r.phase === phase && r.route !== 'monitor').reduce((sum, r) => sum + r.heldTotalMs, 0) }));
const output = { project: summary.run.project, users: summary.run.users,
  functionalPassed: summary.functionalPassed, diagnosticReferencesPassed: summary.diagnosticReferencesPassed,
  rows, phaseTotalsExcludingMonitor: phaseTotals,
  limitations: ['Solo préstamos liberados; clientes simultáneos superponen tiempos',
    'Clase heurística del préstamo completo: matrícula incluye su revalidación de identidad',
    'La espera previa del pool no identifica quién causó la cola',
    'held menos SQL incluye aplicación, red y planificación; no es CPU pura',
    'Monitor instrumentado comparte pool; no comparar causalmente con trazas antiguas',
    'Una carga local no acredita 2500 matrícula ni 500 clases'] };
writeFileSync(path.join(directory, 'pool-isolation.json'), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ project: output.project, rows: rows.length, phaseTotals: output.phaseTotalsExcludingMonitor }));
