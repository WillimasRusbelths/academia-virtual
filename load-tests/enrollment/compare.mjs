import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const load = input => {
  const file = path.resolve(input ?? '');
  if (!file.includes(path.join('load-test-results', 'enrollment') + path.sep) || path.basename(file) !== 'summary.json')
    throw new Error('Se requieren resúmenes de los entornos aislados.');
  return JSON.parse(readFileSync(file, 'utf8'));
};
const before = load(process.argv[2]), after = load(process.argv[3]);
if (before.run.users !== after.run.users) throw new Error('La comparación exige igual población.');
const metrics = ['login_ms', 'read_ms', 'admission_ms', 'confirmation_ms'].map(name => ({ name,
  beforeP95: before.metrics[name]?.values?.['p(95)'] ?? null, afterP95: after.metrics[name]?.values?.['p(95)'] ?? null }));
const output = { at: new Date().toISOString(), users: after.run.users, before, after, metrics,
  baselineCompleted: before.functionalPassed, updatedCompleted: after.functionalPassed,
  limitations: ['Solo una ejecución por versión; laptop y generador compartidos',
    'La línea base abortó: sus percentiles están truncados a respuestas observadas; no calcular una mejora porcentual general',
    'Cuentas/IDs nuevos de igual estructura y cardinalidad; no son los mismos bytes persistidos',
    'No demuestra 2500 usuarios en matrícula ni 500 en clases'] };
const file = path.join(path.dirname(path.resolve(process.argv[3])), 'comparison.json');
writeFileSync(file, JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ file, metrics, updatedCompleted: output.updatedCompleted }, null, 2));
