import { createHmac } from 'node:crypto';
import { targetOrigin } from '../azure-public/checks.mjs';
import { runId } from '../azure-enrollment/contract.mjs';
export { runId };

// Clases en vivo externas: mismas guardas que reservas externas (semilla privada, pasarela
// con token e IP sintética por alumno), con aulas de 50 y una clase LIVE por aula.
export const profile = 'external-classes-v1';
export const levels = [10, 50, 100, 250, 500];
export const GROUP_SIZE = 50;
export const scenarios = ['estres', 'realista'];

export function population(raw) {
  if (!levels.some(n => String(n) === String(raw))) throw new Error('Poblacion no permitida.');
  return Number(raw);
}
export function scenarioName(raw) {
  const value = raw === undefined || raw === '' ? 'estres' : raw;
  if (!scenarios.includes(value)) throw new Error('Escenario no permitido.');
  return value;
}
/** Cuentas, aulas y clases derivadas de la semilla: GitHub y la VM calculan lo mismo sin copiarse contraseñas. */
export function fixtures(input) {
  const count = population(input.LOAD_USERS), id = runId(input.LOAD_RUN_ID);
  if (!/^[a-f0-9]{64}$/.test(input.LOAD_SEED ?? '')) throw new Error('Semilla privada invalida.');
  const digest = label => createHmac('sha256', Buffer.from(input.LOAD_SEED, 'hex')).update(id + ':classes:' + label).digest('hex');
  const uuid = label => { const h = digest(label); return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`; };
  const groups = Array.from({ length: Math.ceil(count / GROUP_SIZE) }, (_, i) =>
    ({ id: uuid('group-' + i), classId: uuid('class-' + i), name: `Grupo de clases ${i + 1}` }));
  return { runId: id, count, courseId: uuid('course'), teacherId: uuid('teacher'), token: digest('gateway'), groups,
    accounts: Array.from({ length: count }, (_, i) => {
      const group = groups[Math.floor(i / GROUP_SIZE)];
      return { id: uuid('student-' + i), email: `${id}-classes-${i}@example.test`, password: digest('password-' + i),
        groupId: group.id, classId: group.classId, clientIp: `198.18.${Math.floor(i / 254)}.${1 + i % 254}` };
    }) };
}
export function externalTarget(input) {
  return { origin: targetOrigin(input.APP_ORIGIN), runId: runId(input.LOAD_RUN_ID), users: population(input.LOAD_USERS) };
}
