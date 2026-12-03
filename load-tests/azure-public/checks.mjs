export const scope = 'Comprobacion HTTPS externa de 2 VU, solo lecturas de web y salud. No acredita capacidad de matricula o clases.';

export function targetOrigin(value) {
  if (typeof value !== 'string' || value.trim() !== value || !/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(value)
      || !value.slice(8).includes('.') || value.includes('..')) throw new Error('APP_ORIGIN debe ser un origen HTTPS sin rutas, credenciales ni puerto.');
  return value;
}

export function readyResponse(response) {
  if (response.status !== 200 || !String(response.headers['Content-Type'] ?? '').includes('application/json')) return false;
  try { return JSON.parse(response.body).status === 'ok'; } catch { return false; }
}

export function webResponse(response) {
  return response.status === 200 && String(response.headers['Content-Type'] ?? '').includes('text/html')
    && typeof response.body === 'string' && response.body.includes('<title>AcademiaMedix</title>')
    && !response.body.includes('/@vite/client');
}

// Exportar solo metricas agregadas, sin respuestas, cookies, cabeceras o cuentas.
export function publicReport(data, origin) {
  const metrics = {};
  for (const name of ['http_reqs', 'http_req_failed', 'http_req_duration', 'checks', 'iterations', 'vus',
    'web_ms', 'ready_ms', 'data_received', 'data_sent']) {
    const input = data.metrics?.[name];
    if (!input) continue;
    const values = Object.fromEntries(Object.entries(input.values ?? {})
      .filter(([, value]) => typeof value === 'number' && Number.isFinite(value)));
    const thresholds = Object.fromEntries(Object.entries(input.thresholds ?? {})
      .map(([expression, threshold]) => [expression, { ok: threshold.ok === true }]));
    metrics[name] = { values, thresholds };
  }
  return { scope, origin: targetOrigin(origin), configuredUsers: 2, plannedDurationSeconds: 40,
    durationMs: data.state?.testRunDurationMs ?? null, metrics };
}
