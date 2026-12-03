import http from 'k6/http';
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';
import { targetOrigin, readyResponse, webResponse, publicReport, scope } from './checks.mjs';

const origin = targetOrigin(__ENV.APP_ORIGIN);
const webTime = new Trend('web_ms', true);
const readyTime = new Trend('ready_ms', true);

export const options = {
  scenarios: { public_smoke: { executor: 'ramping-vus', startVUs: 0,
    stages: [{ duration: '5s', target: 2 }, { duration: '30s', target: 2 }, { duration: '5s', target: 0 }],
    gracefulRampDown: '10s', gracefulStop: '10s' } },
  maxRedirects: 0,
  insecureSkipTLSVerify: false,
  systemTags: ['status', 'method', 'name', 'scenario', 'expected_response'],
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    checks: ['rate==1'],
    iterations: ['count>0'],
    http_req_failed: ['rate==0'],
    web_ms: ['p(95)<2000'],
    ready_ms: ['p(95)<2000'],
  },
};

function read(route, name, validator, trend) {
  const response = http.get(origin + route, { timeout: '10s', redirects: 0, tags: { name },
    headers: { 'User-Agent': 'AcademiaMedix-k6-public-smoke' } });
  const valid = check(response, { [name]: validator });
  if (trend) trend.add(response.timings.duration);
  if (!valid) exec.test.abort(`Fallo la lectura ${name}. No se imprimen respuestas.`);
}

export function setup() {
  // Verificar el destino antes de iniciar siquiera la rampa pequena.
  read('/login', 'web-destino', webResponse);
  read('/health/ready', 'api-destino', readyResponse);
}

export default function () {
  read('/login', 'web', webResponse, webTime);
  read('/health/ready', 'api-ready', readyResponse, readyTime);
  sleep(2);
}

export function handleSummary(data) {
  const report = publicReport(data, origin);
  const lines = [scope, `Peticiones: ${report.metrics.http_reqs?.values.count ?? 0}.`,
    `Web p95: ${report.metrics.web_ms?.values['p(95)'] ?? 'sin muestras'} ms.`,
    `API ready p95: ${report.metrics.ready_ms?.values['p(95)'] ?? 'sin muestras'} ms.`, ''];
  return { '/results/summary.json': JSON.stringify(report, null, 2), stdout: lines.join('\n') };
}
