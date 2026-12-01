import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function confirmCommand(payload, sha) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Commit invalido.');
  const marker = `MEDIX_DEPLOY_OK:${sha}`;
  if (payload?.error || !Array.isArray(payload?.value)
      || payload.value.some(item => /\/failed$/i.test(item?.code ?? ''))
      || !payload.value.some(item => typeof item?.message === 'string'
      && item.message.split(/\r?\n/).some(line => line.trim() === marker))) {
    throw new Error('La VM no confirmo el despliegue. Revisar su log privado.');
  }
}

export async function smoke(origin, request = fetch) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin !== origin) throw new Error('Origen HTTPS invalido.');
  const options = {redirect: 'error', signal: AbortSignal.timeout(10000)};
  const health = await request(`${origin}/health/ready`, options);
  if (!health.ok || (await health.json()).status !== 'ok') throw new Error('API no disponible.');
  const page = await request(`${origin}/login`, {...options, signal: AbortSignal.timeout(10000)});
  const html = await page.text();
  if (!page.ok || !html.includes('AcademiaMedix') || html.includes('/@vite/client')) {
    throw new Error('Web compilada no disponible.');
  }
}

async function main() {
  if (process.argv[2] === 'command') {
    confirmCommand(JSON.parse(readFileSync(process.argv[3], 'utf8')), process.env.DEPLOY_SHA);
    console.log('La VM confirmo el commit desplegado.');
  } else if (process.argv[2] === 'smoke') {
    for (let attempt = 0; attempt < 12; attempt++) {
      try {await smoke(process.env.APP_ORIGIN); console.log('HTTPS, API y web compilada verificados.'); return;}
      catch {if (attempt === 11) throw new Error('La comprobacion publica no paso. Revisar la VM y DNS.');}
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  } else throw new Error('Comprobacion desconocida.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {console.error(error.message); process.exitCode = 1;});
}
