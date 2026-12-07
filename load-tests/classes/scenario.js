// Escenario k6 de clases en vivo. Reproduce el cliente web real (features/classes):
// login → snapshot HTTP → ticket → Socket.IO (solo avisos `sync.required {}`) →
// delta HTTP por aviso y sondeo pasivo de respaldo cada 30 s. Algunos alumnos escriben.
// El socket nunca recibe ni envía contenido: el texto viaja siempre por HTTP.
import http from 'k6/http';
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';
import { WebSocket } from 'k6/websockets';
import { setInterval, clearInterval, setTimeout, clearTimeout } from 'k6/timers';

// LOAD_TARGET=external: mismo cliente contra la VM (Azure) por HTTPS/WSS y la pasarela de ensayo
// (token e IP sintética por alumno); config.json lo escribe azure-classes/fixtures.mjs.
const external = __ENV.LOAD_TARGET === 'external';
const config = external ? JSON.parse(open('/load-private/config.json')) : null;
const users = external ? config.count : Number(__ENV.LOAD_USERS), scenario = (external ? config.scenario : __ENV.LOAD_SCENARIO) || 'estres';
// Perfiles: mismos usuarios concurrentes y umbrales; cambia el ritmo del chat.
// - estres: 5 emisores/aula (LOAD_SENDERS) cada ~5 s → ~60 mensajes/min por aula; llegada en 60 s, 90 s sostenidos.
// - realista: 10 de 50 alumnos (20 %) escriben con intervalos exponenciales de media 2 min → ~5 mensajes/min
//   por aula; llegada en 3 min (inicio de clase) y 5 min con todos conectados.
const PROFILES = {
  estres: { rampS: 60, holdS: 90, senders: Number(__ENV.LOAD_SENDERS), sendMs: () => 5000 + Math.floor(Math.random() * 500) },
  realista: { rampS: 180, holdS: 300, senders: 10, sendMs: () => Math.max(1000, Math.round(-Math.log(1 - Math.random()) * 120000)) },
};
if (!Object.hasOwn(PROFILES, scenario)) throw new Error('LOAD_SCENARIO no permitido.');
const { rampS: RAMP_S, holdS: HOLD_S, senders: sendersPerClass, sendMs } = PROFILES[scenario];
// POLL_MS imita al cliente web con socket conectado (CHAT_CONNECTED_POLL_MS); sin socket serían 5 s.
const GROUP_SIZE = 50, POLL_MS = 30000;
if (![10, 50, 100, 250, 500].includes(users)) throw new Error('Población no permitida.');
if (!Number.isInteger(sendersPerClass) || sendersPerClass < 0 || sendersPerClass > 10) throw new Error('LOAD_SENDERS fuera de rango.');
const accounts = new SharedArray('classes-accounts', () => JSON.parse(open('/load-private/fixtures.json')).accounts);
if (accounts.length !== users) throw new Error('Población no coincide con VU.');

const errors = new Rate('unexpected_errors');
const authenticated = new Counter('users_authenticated'), connected = new Counter('sockets_connected');
const notices = new Counter('sync_notices'), sent = new Counter('messages_sent'), received = new Counter('messages_received');
const socketErrors = new Counter('socket_errors'), droppedEarly = new Counter('sockets_dropped_early');
const loginTime = new Trend('login_ms', true), snapshotTime = new Trend('snapshot_ms', true), connectTime = new Trend('connect_ms', true);
const changesTime = new Trend('changes_ms', true), sendTime = new Trend('send_ms', true), deliveryTime = new Trend('delivery_ms', true);

export const options = {
  scenarios: { classroom: { executor: 'per-vu-iterations', vus: users, iterations: 1, maxDuration: `${RAMP_S + HOLD_S + 60}s`, gracefulStop: '20s' } },
  noCookiesReset: true, systemTags: ['status', 'method', 'name', 'scenario', 'expected_response'],
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: { unexpected_errors: ['rate<0.01'], users_authenticated: [`count==${users}`], sockets_connected: [`count==${users}`],
    sockets_dropped_early: ['count==0'], connect_ms: ['p(95)<3000'], changes_ms: ['p(95)<1000'], send_ms: ['p(95)<1000'], delivery_ms: ['p(95)<3000'] },
};
if (external && !/^https:\/\/[a-z0-9.-]+$/.test(config.origin ?? '')) throw new Error('Origen externo invalido.');
const origin = external ? config.origin : 'http://localhost:5173', base = external ? origin + '/api/v1' : 'http://api:3000/api/v1';
const socketUrl = (external ? 'wss://' + origin.slice(8) : 'ws://api:3000') + '/api/v1/classes/socket.io/?EIO=4&transport=websocket';
// Por VU (cada VU tiene su propio entorno JS): en externo se añade la IP sintética de su cuenta.
let headers = { 'Content-Type': 'application/json', Origin: origin, 'X-CSRF-Protection': '1' };
const params = name => ({ headers, timeout: '15s', redirects: 0, tags: { name } });
function data(response) { try { return response.json('data'); } catch { return null; } }
function record(name, ok) { errors.add(!ok); if (!ok) console.warn(`fallo ${name}`); return ok; }
function uuid() {
  const h = '0123456789abcdef';let s = '';
  for (let i = 0; i < 36; i++) s += [8, 13, 18, 23].includes(i) ? '-' : i === 14 ? '4' : i === 19 ? h[8 + Math.floor(Math.random() * 4)] : h[Math.floor(Math.random() * 16)];
  return s;
}

export function setup() {
  if (!external) return;
  // Confirmar destino aislado y revisión antes de enviar ninguna credencial.
  const response = http.get(origin + '/health/load', { headers: { 'X-Load-Token': config.token }, redirects: 0, timeout: '10s', tags: { name: 'isolated-target' } });
  let marker; try { marker = response.json(); } catch { /* abortar abajo */ }
  if (response.status !== 200 || marker?.profile !== 'external-classes-v1' || marker.runId !== config.runId || marker.users !== users || marker.sourceSha !== config.sourceSha)
    exec.test.abort('Destino aislado o revision no confirmados; no iniciar clases.');
}

export default async function () {
  const index = exec.vu.idInTest - 1, a = accounts[index];
  if (!a) exec.test.abort('VU sin cuenta exclusiva.');
  if (external) headers = { ...headers, 'X-Load-Token': config.token, 'X-Load-Client': a.clientIp };
  if (index === 0) { authenticated.add(0); connected.add(0); droppedEarly.add(0); sent.add(0); received.add(0); }
  // Llegada escalonada: todos conectados al final de la rampa y sostenidos HOLD_S.
  sleep((index / users) * RAMP_S);
  const login = http.post(base + '/auth/login', JSON.stringify({ email: a.email, password: a.password }), params('login'));
  loginTime.add(login.timings.duration);
  if (!record('login', check(login, { login: r => r.status === 200 }))) return;
  authenticated.add(1);
  const snapshot = http.get(`${base}/classes/sessions/${a.classId}/messages?limit=50`, params('snapshot'));
  snapshotTime.add(snapshot.timings.duration);
  const snap = data(snapshot);
  if (!record('snapshot', check(snapshot, { snapshot: r => r.status === 200 && typeof snap?.highWatermark === 'string' }))) return;
  let cursor = snap.highWatermark;
  const connectStarted = Date.now();
  const ticket = http.post(`${base}/classes/sessions/${a.classId}/socket-tickets`, '{}', params('ticket'));
  const t = data(ticket);
  if (!record('ticket', check(ticket, { ticket: r => r.status === 200 && typeof t?.ticket === 'string' }))) return;

  const cookies = http.cookieJar().cookiesForURL(base);
  const cookie = Object.entries(cookies).map(([k, v]) => `${k}=${v[0]}`).join('; ');
  const sender = (index % GROUP_SIZE) < sendersPerClass;
  let reading = false, again = false, open = false, finished = false, poll, sendTimer, stop;

  async function read() {
    if (finished) return;
    if (reading) { again = true; return; }
    reading = true;
    try {
      for (let more = true; more && !finished;) {
        const r = await http.asyncRequest('GET', `${base}/classes/sessions/${a.classId}/changes?after=${cursor}&limit=50`, null, params('changes'));
        changesTime.add(r.timings.duration);
        const d = data(r);
        if (!record('changes', r.status === 200 && typeof d?.nextCursor === 'string')) return;
        const now = Date.now();
        for (const item of d.items) {
          const text = item.message?.text, author = item.message?.author?.id;
          if (typeof text === 'string' && text.startsWith('k6 ') && author !== a.id) {
            received.add(1);deliveryTime.add(now - Number(text.split(' ')[1]));
          }
        }
        cursor = d.nextCursor;more = d.hasMore;
      }
    } finally { reading = false; if (again && !finished) { again = false; void read(); } }
  }
  async function send() {
    if (finished) return;
    const r = await http.asyncRequest('POST', `${base}/classes/sessions/${a.classId}/messages`,
      JSON.stringify({ commandId: uuid(), text: `k6 ${Date.now()} mensaje de carga` }), params('send'));
    sendTime.add(r.timings.duration);
    if (record('send', r.status === 201)) sent.add(1);
  }
  function finish(early) {
    if (finished) return;
    finished = true;clearInterval(poll);clearTimeout(sendTimer);clearTimeout(stop);
    if (early) droppedEarly.add(1);
    try { ws.close(); } catch { /* ya cerrado */ }
  }

  const socketHeaders = { Origin: origin, Cookie: cookie, ...(external ? { 'X-Load-Token': config.token, 'X-Load-Client': a.clientIp } : {}) };
  const ws = new WebSocket(socketUrl, null, { headers: socketHeaders, tags: { name: 'socket' } });
  ws.onmessage = event => {
    const m = String(event.data);
    if (m === '2') { ws.send('3'); return; } // ping de Engine.IO; no es un evento de negocio
    if (m.startsWith('0')) { ws.send('40/classes,' + JSON.stringify({ classId: a.classId, ticket: t.ticket })); return; }
    if (m.startsWith('40/classes,')) {
      open = true;connected.add(1);connectTime.add(Date.now() - connectStarted);
      poll = setInterval(() => { void read(); }, POLL_MS);
      // Cada emisor programa su siguiente mensaje con el intervalo de su perfil.
      if (sender) { const next = () => { sendTimer = setTimeout(() => { void send(); if (!finished) next(); }, sendMs()); }; next(); }
      stop = setTimeout(() => finish(false), HOLD_S * 1000 + (1 - index / users) * RAMP_S * 1000);
      return;
    }
    if (m.startsWith('44/classes,')) { socketErrors.add(1);record('socket-connect', false);finish(false);return; }
    if (m.startsWith('42/classes,')) { notices.add(1);void read(); }
  };
  ws.onerror = () => { socketErrors.add(1); };
  ws.onclose = () => { if (!finished) { record('socket-closed', false);finish(open); } };
}

// Externo: solo agregados numéricos de una lista cerrada (sin cuerpos, cookies, etiquetas ni cuentas).
const PUBLIC_METRICS = ['checks', 'http_reqs', 'http_req_failed', 'http_req_duration', 'unexpected_errors', 'users_authenticated', 'sockets_connected',
  'sockets_dropped_early', 'socket_errors', 'sync_notices', 'messages_sent', 'messages_received', 'login_ms', 'snapshot_ms', 'connect_ms', 'changes_ms', 'send_ms', 'delivery_ms'];
export function publicSummary(summary) {
  return Object.fromEntries(PUBLIC_METRICS.filter(name => summary.metrics?.[name]).map(name => {
    const metric = summary.metrics[name];
    return [name, { values: Object.fromEntries(Object.entries(metric.values ?? {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))),
      thresholds: Object.fromEntries(Object.entries(metric.thresholds ?? {}).map(([key, v]) => [key, { ok: v.ok === true }])) }];
  }));
}
export function handleSummary(summary) {
  if (!external) return { '/load-private/k6-summary.json': JSON.stringify(summary) };
  return { '/results/k6-summary.json': JSON.stringify({ users, runId: config.runId, scenario, durationMs: summary.state?.testRunDurationMs, metrics: publicSummary(summary) }),
    stdout: 'Clases externas terminadas. Revisar umbrales, sockets, esperas y SQL. No acredita video ni moderacion.\n' };
}
