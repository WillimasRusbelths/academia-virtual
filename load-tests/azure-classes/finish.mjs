import { readFileSync, writeFileSync } from 'node:fs';
import { externalTarget } from './contract.mjs';
import { generatorHealth } from '../azure-enrollment/metrics.mjs';

// Como azure-enrollment/finish.mjs (no se importa: su bloque principal también se activa con
// un argv que termina en finish.mjs). Una sola línea JSON del intento y revisión esperados.
export function remoteReport(payload, expected) {
  const messages = (payload?.value ?? []).flatMap(v => String(v.message ?? '').split('\n'));
  const candidates = messages.flatMap(line => { try { const r = JSON.parse(line); return r.runId === expected.runId ? [r] : []; } catch { return []; } });
  if (candidates.length !== 1 || candidates[0].users !== expected.users || candidates[0].sourceSha !== expected.sourceSha)
    throw new Error('Resultados remotos ausentes o de otra revision.');
  return candidates[0];
}

/** Aprobado solo con usuarios y sockets observados, todos los umbrales y la VM sin parada de emergencia. */
export function accepted(k6, server, exit) {
  return exit === 0 && !server.vmStop && k6.runId === server.runId && k6.users === server.users
    && ['users_authenticated', 'sockets_connected'].every(name => k6.metrics?.[name]?.values?.count === server.users)
    && (k6.metrics?.sockets_dropped_early?.values?.count ?? 0) === 0
    && ['connect_ms', 'changes_ms', 'send_ms', 'delivery_ms'].every(name =>
      k6.metrics?.[name]?.values?.['p(95)'] >= 0 && Object.keys(k6.metrics[name].thresholds ?? {}).length > 0)
    && ['api', 'db', 'web'].every(name => server.server?.containers?.[name]?.samples >= 3)
    && Object.values(k6.metrics ?? {}).every(m => Object.values(m.thresholds ?? {}).every(t => t.ok === true));
}
if (process.argv[1]?.replaceAll('\\', '/').endsWith('azure-classes/finish.mjs')) {
  try {
    const directory = '.cache/azure-classes', expected = { ...externalTarget(process.env), sourceSha: process.env.GITHUB_SHA };
    const k6 = JSON.parse(readFileSync(directory + '/public/k6-summary.json', 'utf8'));
    const server = remoteReport(JSON.parse(readFileSync(directory + '/private/collect-response.json', 'utf8')), expected);
    const resources = readFileSync(directory + '/public/generator-resources.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
    const { healthy: generatorHealthy, generator } = generatorHealth(resources);
    const passed = accepted(k6, server, Number(process.env.K6_EXIT)) && generatorHealthy;
    writeFileSync(directory + '/public/server-summary.json', JSON.stringify(server, null, 2));
    writeFileSync(directory + '/public/result.json', JSON.stringify({ passed, generatorHealthy, generator,
      k6Exit: Number(process.env.K6_EXIT), targetUsers: expected.users,
      scope: 'Clases en vivo sin video ni moderacion. Un aprobado acredita esta poblacion y perfil, no 500 personas reales.' }, null, 2));
    console.log(passed ? 'Escenario de clases aprobado.' : 'Ensayo fallido o inconcluso; conservar resultados, no afirmar capacidad.');
    if (!passed) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
