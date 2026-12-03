import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { targetOrigin, scope } from '../../load-tests/azure-public/checks.mjs';

export function connection(input) {
  for (const name of ['AZURE_SUBSCRIPTION_ID', 'AZURE_CLIENT_ID', 'AZURE_TENANT_ID']) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input[name] ?? '')) throw new Error(`Revisar ${name}.`);
  }
  for (const name of ['AZURE_RESOURCE_GROUP', 'AZURE_VM_NAME']) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(input[name] ?? '')) throw new Error(`Revisar ${name}.`);
  }
  return { origin: targetOrigin(input.APP_ORIGIN),
    id: `/subscriptions/${input.AZURE_SUBSCRIPTION_ID}/resourceGroups/${input.AZURE_RESOURCE_GROUP}/providers/Microsoft.Compute/virtualMachines/${input.AZURE_VM_NAME}` };
}

export function runningVm(payload, expected) {
  if (typeof payload?.id !== 'string' || payload.id.toLowerCase() !== expected.id.toLowerCase()) throw new Error('La respuesta no corresponde a la VM configurada.');
  const statuses = payload.instanceView?.statuses;
  if (!Array.isArray(statuses) || !statuses.some(status => status.code === 'PowerState/running')) {
    throw new Error('La VM debe estar En ejecucion para el ensayo HTTPS. Este workflow no la enciende.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const target = connection(process.env);
    if (process.argv[2]) {
      runningVm(JSON.parse(readFileSync(process.argv[2], 'utf8')), target);
      writeFileSync(process.argv[3], JSON.stringify({ scope, origin: target.origin, configuredUsers: 2,
        runnerSourceSha: process.env.GITHUB_SHA, deployedProductSha: null,
        vmState: 'PowerState/running', startedAt: new Date().toISOString() }, null, 2));
      console.log('VM en ejecucion; preparado el ensayo publico de 2 VU.');
    } else console.log('Configuracion del destino valida.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
