import { createHmac } from 'node:crypto';
import { targetOrigin } from '../azure-public/checks.mjs';
export { publicMetrics } from './metrics.mjs';
export { scenarios, scenarioName, schedule } from './arrival.mjs';

export const profile = 'external-reservations-v1';
export const levels = [2, 50, 100, 250, 500, 1000, 1500, 2000, 2500];
export function population(raw) {
  if (!levels.some(n => String(n) === String(raw))) throw new Error('Poblacion no permitida.');
  return Number(raw);
}
export function runId(raw) {
  if (!/^load-[0-9]{1,20}-[0-9]{1,3}$/.test(raw ?? '')) throw new Error('Identificador de ensayo invalido.');
  return raw;
}
export function plan(raw) {
  const count = population(raw), targets = levels.filter(n => n <= count && (n !== 2 || count === 2));
  return [...targets.flatMap(target => [{ duration: count === 2 ? '10s' : '120s', target },
    { duration: count === 2 ? '75s' : '120s', target }]), { duration: '15s', target: 0 }];
}
export function fixtures(input) {
  const count = population(input.LOAD_USERS), id = runId(input.LOAD_RUN_ID);
  if (!/^[a-f0-9]{64}$/.test(input.LOAD_SEED ?? '')) throw new Error('Semilla privada invalida.');
  const digest = label => createHmac('sha256', Buffer.from(input.LOAD_SEED, 'hex')).update(id + ':' + label).digest('hex');
  const uuid = label => { const h = digest(label); return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`; };
  const groups = Array.from({length:Math.ceil(count/50)},(_,i)=>({id:uuid('group-'+i),capacity:Math.min(50,count-i*50)}));
  return { runId: id, count, courseId: uuid('course'), teacherId: uuid('teacher'), adminId: uuid('admin'),
    token: digest('gateway'), groups,
    accounts: Array.from({ length: count }, (_, i) => ({ id: uuid('student-' + i),
      email: `${id}-${i}@example.test`, password: digest('password-' + i), intentionId: uuid('intention-' + i), groupId:groups[Math.floor(i/50)].id,
      clientIp: `198.18.${Math.floor(i / 254)}.${1 + i % 254}` })) };
}
export function externalTarget(input) {
  return { origin: targetOrigin(input.APP_ORIGIN), runId: runId(input.LOAD_RUN_ID), users: population(input.LOAD_USERS) };
}
export function plateau(samples, users) {
  let start = null, last = null, maxMs = 0, peak = 0;
  for (const sample of samples) {
    // activeUsers: peticiones correctas en la ventana ACTIVE_WINDOW_MS (servidor); recentUsers queda
    // como respaldo de muestras antiguas basadas en la actividad de sesión.
    const at = Date.parse(sample.at), recent = sample.counts?.activeUsers ?? sample.counts?.recentUsers;
    if (!Number.isFinite(at) || !Number.isInteger(recent)) throw new Error('Muestra de actividad invalida.');
    peak = Math.max(peak, recent);
    if (recent === users && (last === null || at > last && at - last <= 2500)) {
      start ??= at; maxMs = Math.max(maxMs, at - start);
    } else start = recent === users ? at : null;
    last = at;
  }
  return { peakRecentUsers: peak, continuousAllRecentMs: maxMs, passed: maxMs >= 60000 };
}
