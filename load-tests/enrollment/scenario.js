import http from 'k6/http';
import exec from 'k6/execution';
import { sleep, check } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';

const users = Number(__ENV.LOAD_USERS);
if (![2, 50, 100].includes(users)) throw new Error('Solo diagnóstico de 2/50/100 VU.');
const accounts = new SharedArray('enrollment-accounts', () => JSON.parse(open('/load-private/fixtures.json')).accounts);
if (accounts.length !== users) throw new Error('Población no coincide con VU.');
const errors = new Rate('unexpected_errors');
const logged = new Counter('users_authenticated'), confirmed = new Counter('users_confirmed'), replayed = new Counter('idempotent_replays');
const loginTime = new Trend('login_ms', true), readTime = new Trend('read_ms', true), admissionTime = new Trend('admission_ms', true);
const confirmationTime = new Trend('confirmation_ms', true);
export const options = {
  scenarios: { enrollment: { executor: 'ramping-vus', startVUs: 0,
    stages: [{ duration: '20s', target: users }, { duration: '60s', target: users }, { duration: '10s', target: 0 }], gracefulRampDown: '15s', gracefulStop: '15s' } },
  noCookiesReset: true, systemTags: ['status', 'method', 'name', 'scenario', 'expected_response'],
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: { checks: ['rate==1'], unexpected_errors: ['rate<0.01'], users_authenticated: [`count==${users}`],
    users_confirmed: [`count==${users}`], idempotent_replays: [`count==${users}`],
    login_ms: ['p(95)<3000'], read_ms: ['p(95)<1000'], admission_ms: ['p(95)<3000'], confirmation_ms: ['p(95)<10000'] },
};
const base = 'http://api:3000/api/v1';
const headers = { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', 'X-CSRF-Protection': '1' };
let started = false, orderId = null;
function request(method, route, body, name, valid) {
  const response = http.request(method, base + route, body === null ? null : JSON.stringify(body),
    { headers, timeout: '10s', redirects: 0, tags: { name } });
  let data = null;
  try { data = response.json('data'); } catch { /* El fallo se registra sin imprimir secretos. */ }
  const ok = check(response, { [name]: r => r.status === 200 && valid(data) });
  errors.add(!ok);
  if (!ok) exec.test.abort(`Falló ${name}; conservar resultados.`);
  return { response, data };
}
export default function () {
  const a = accounts[exec.vu.idInTest - 1];
  if (!a) exec.test.abort('VU sin cuenta exclusiva.');
  if (!started) {
    // Incluso un aborto antes del primer éxito conserva los contadores a cero.
    logged.add(0); confirmed.add(0); replayed.add(0);
    const login = request('POST', '/auth/login', { email: a.email, password: a.password }, 'login', d => d?.id === a.id && d?.role === 'STUDENT');
    loginTime.add(login.response.timings.duration); logged.add(1);
    const offer = request('GET', '/enrollment/offerings?page=1&pageSize=50', null, 'offerings', d => Array.isArray(d?.items) && d.items.some(g => g.groupId === a.groupId));
    readTime.add(offer.response.timings.duration);
    const preview = request('POST', '/enrollment/selection-preview', { groupIds: [a.groupId] }, 'preview', d => d?.items?.length === 1 && d.items[0].groupId === a.groupId && d.totalMinor === '12500');
    readTime.add(preview.response.timings.duration);
    const body = { intentionId: a.intentionId, groupIds: [a.groupId] }, start = Date.now();
    const admitted = request('POST', '/enrollment/reservation-requests', body, 'admission', d => d?.intentionId === a.intentionId && ['ADMITTED', 'CONFIRMED'].includes(d.state));
    admissionTime.add(admitted.response.timings.duration);
    let state = admitted.data;
    while (state.state === 'ADMITTED' && Date.now() - start < 30000) {
      sleep(0.5);
      state = request('GET', `/enrollment/reservation-requests/${a.intentionId}`, null, 'request-status', d => d?.intentionId === a.intentionId && ['ADMITTED', 'CONFIRMED'].includes(d.state)).data;
    }
    if (!check(state, { 'reservation-confirmed': d => d.state === 'CONFIRMED' && typeof d.orderId === 'string' }))
      exec.test.abort('Reserva sin confirmar en 30 segundos.');
    confirmationTime.add(Date.now() - start); confirmed.add(1); orderId = state.orderId;
    request('POST', '/enrollment/reservation-requests', body, 'idempotency-replay', d => d?.state === 'CONFIRMED' && d.orderId === orderId);
    replayed.add(1); started = true;
  }
  const order = request('GET', `/enrollment/orders/${orderId}`, null, 'own-order', d => d?.id === orderId && d.state === 'RESERVED' && d.totalMinor === '12500' && d.items?.[0]?.groupId === a.groupId);
  readTime.add(order.response.timings.duration);
  sleep(2 + Math.random() * 2);
}
export function handleSummary(data) { return { '/load-private/k6-summary.json': JSON.stringify(data) }; }
