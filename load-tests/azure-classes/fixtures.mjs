import { mkdirSync, writeFileSync } from 'node:fs';
import { fixtures, externalTarget, scenarioName } from './contract.mjs';
// Lado GitHub: cuentas privadas para k6 y destino público sin secretos.
const target = externalTarget(process.env), manifest = fixtures(process.env), scenario = scenarioName(process.env.LOAD_SCENARIO);
const directory = '.cache/azure-classes';
mkdirSync(directory + '/private', { recursive: true, mode: 0o700 });
mkdirSync(directory + '/public', { recursive: true, mode: 0o700 });
writeFileSync(directory + '/private/fixtures.json', JSON.stringify({ ...manifest, origin: target.origin, scenario, sourceSha: process.env.GITHUB_SHA }), { mode: 0o600, flag: 'wx' });
writeFileSync(directory + '/private/config.json', JSON.stringify({ count: manifest.count, runId: manifest.runId, token: manifest.token,
  origin: target.origin, scenario, sourceSha: process.env.GITHUB_SHA }), { mode: 0o600, flag: 'wx' });
writeFileSync(directory + '/public/target.json', JSON.stringify({ ...target, sourceSha: process.env.GITHUB_SHA, scenario,
  profile: 'Clases en vivo: aulas de 50 con una clase LIVE; login, historial, ticket, Socket.IO de avisos, changes y envio. IP sintetica por alumno; sin video ni moderacion.',
  scenarioDescription: scenario === 'realista'
    ? 'Realista: llegada en 3 min, 5 min con todos conectados; 10 de 50 alumnos escriben con intervalos exponenciales de media 2 min.'
    : 'Estres: llegada en 60 s, 90 s sostenidos; 5 emisores por aula cada ~5 s. Mide el limite, no una clase real.' }, null, 2));
console.log('Poblacion sintetica privada preparada; valores omitidos.');
