// Evidencia pública del criterio 10: DNS, certificado, CDN, redirecciones y WebSocket.
// Solo datos observables desde Internet; sin cuentas, cookies ni datos del registrante.
// Uso: node docs/infraestructura/medir-cdn.mjs > docs/infraestructura/evidence/dominio-dns-cdn.json
import { Resolver } from 'node:dns/promises';
import tls from 'node:tls';

const resolver = () => { const r = new Resolver(); r.setServers(['1.1.1.1']); return r; };
const host = 'academiamedx.lat', origin = `https://${host}`, vm = '68.211.146.218';
const pick = (h, names) => Object.fromEntries(names.map(n => [n, h.get(n)]).filter(([, v]) => v !== null));
const HEADERS = ['server', 'cf-cache-status', 'cache-control', 'age', 'location', 'content-type'];

async function dns() {
  const r = resolver();
  const authoritative = new Resolver(); authoritative.setServers([(await r.resolve4('kia.ns.cloudflare.com'))[0]]);
  return {
    nameservers: (await r.resolveNs(host)).sort(),
    apexA: (await authoritative.resolve4(host)).sort(),
    wwwA: (await authoritative.resolve4('www.' + host)).sort(),
    note: `El A de ${host} es proxied: responde con IPs anycast de Cloudflare, no con la IP de la VM.`,
  };
}
function certificate(address, servername) {
  return new Promise((resolve, reject) => {
    const s = tls.connect({ host: address, port: 443, servername }, () => {
      const c = s.getPeerCertificate();
      resolve({ via: address === vm ? 'origen (VM)' : 'borde de Cloudflare', authorized: s.authorized, subject: c.subject?.CN,
        altNames: c.subjectaltname, issuer: [c.issuer?.O, c.issuer?.CN].filter(Boolean).join(' '), validTo: c.valid_to });
      s.end();
    });
    s.setTimeout(15000, () => { s.destroy(); reject(new Error('timeout')); });
    s.on('error', reject);
  });
}
async function request(url, init = {}) {
  const started = performance.now();
  const response = await fetch(url, { redirect: 'manual', ...init });
  await response.arrayBuffer();
  return { url, status: response.status, ms: Math.round(performance.now() - started), headers: pick(response.headers, HEADERS),
    edge: response.headers.get('cf-ray')?.split('-').at(-1) ?? null };
}
function websocket() {
  return new Promise(resolve => {
    const ws = new WebSocket(`wss://${host}/api/v1/classes/socket.io/?EIO=4&transport=websocket`, { headers: { Origin: origin } });
    const timer = setTimeout(() => resolve({ opened: false, error: 'timeout' }), 15000);
    let opened = false;
    ws.onopen = () => { opened = true; };
    ws.onmessage = e => { clearTimeout(timer); const m = String(e.data); ws.close();
      resolve({ opened, firstFrame: m.startsWith('0{') ? 'Engine.IO open (0{sid,...})' : m.slice(0, 20), sidPresent: /"sid":"/.test(m) }); };
    ws.onerror = () => { clearTimeout(timer); resolve({ opened, error: 'websocket error' }); };
  });
}

const html = await (await fetch(`${origin}/login`)).text();
const asset = html.match(/\/assets\/[^"]+\.js/)?.[0];
if (!asset) throw new Error('No se encontro un recurso /assets/*.js en /login.');
const unique = origin + asset + '?evidencia=' + Date.now(); // URL nueva: la primera peticion no puede estar en cache
const first = await request(unique), second = await request(unique), third = await request(unique);
console.log(JSON.stringify({
  measuredAt: new Date().toISOString(),
  host, vmPublicIp: vm,
  dns: await dns(),
  certificates: { origin: await certificate(vm, host), edge: await certificate((await resolver().resolve4(host))[0], host) },
  responses: {
    health: await request(`${origin}/health/ready`),
    html: await request(`${origin}/login`),
    staticAsset: { path: asset, cacheKey: "ruta del recurso + parametro unico de la medicion", requests: [first, second, third] },
  },
  redirects: [
    await request(`https://www.${host}/login`),
    await request(`https://www.${host}/recuperar?token=ejemplo`),
    await request(`http://${host}/login`),
  ],
  websocket: await websocket(),
}, null, 2));
