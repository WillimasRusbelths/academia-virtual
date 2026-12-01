import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

class SandboxCheckError extends Error {}

/** Consulta el sandbox sin crear ordenes, pagar ni modificar la base local. */
export async function checkSandbox(config, send = fetch, gatewayFactory) {
  const {accessToken, sellerId, mode = 'account', orderId = ''} = config;
  if (!/^[A-Za-z0-9_-]{20,500}$/.test(accessToken ?? '') || !/^\d{1,24}$/.test(sellerId ?? '')) {
    throw new SandboxCheckError('Configurar el Access Token y el ID del vendedor en el entorno mercadopago-sandbox.');
  }
  if (!['account', 'approved', 'rejected'].includes(mode)
      || (mode === 'account' ? orderId !== '' : !/^ORDTST[A-Z0-9]{15,60}$/.test(orderId))) {
    throw new SandboxCheckError('Seleccionar cuenta u orden sandbox y un resultado esperado valido.');
  }
  // El transporte impide que incluso una futura modificacion del adaptador envie POST.
  const readOnly = async (url, options = {}) => {
    if (!['https://api.mercadopago.com/users/me', 'https://api.mercadopago.com/v1/orders/' + orderId].includes(String(url))
        || (options.method ?? 'GET') !== 'GET') throw new SandboxCheckError('La comprobacion solo permite consultas sandbox.');
    return send(url, {...options, method: 'GET', redirect: 'error', signal: AbortSignal.timeout(10000)});
  };
  const response = await readOnly('https://api.mercadopago.com/users/me', {
    headers: {Authorization: 'Bearer ' + accessToken},
  });
  if (!response.ok) throw new SandboxCheckError('No se pudo autenticar la cuenta de Mercado Pago.');
  const me = await response.json();
  if (String(me.id) !== sellerId || me.site_id !== 'MPE' || !Array.isArray(me.tags) || !me.tags.includes('test_user')) {
    throw new SandboxCheckError('La cuenta debe ser el vendedor de prueba de Peru; no se consulto ninguna orden.');
  }
  if (mode === 'account') return {sandboxAccountVerified: true, orderChecked: false};
  const createGateway = gatewayFactory ?? (await import(pathToFileURL(resolve(
    'apps/api/dist/src/modules/enrollment/infrastructure/mercadopago-gateway.js')))).createMercadoPagoGateway;
  const providerScope = 'mercadopago:orders:sandbox:' + sellerId;
  const gateway = createGateway({accessToken, sellerId, providerScope}, readOnly);
  let observation;
  try { observation = await gateway.verify({normalizedEvidenceReference: 'mp-sandbox-order:' + orderId}); }
  catch { throw new SandboxCheckError('No se pudo consultar la orden sandbox; revisar su ID y el acceso del vendedor.'); }
  const expected = {approved: 'ECONOMIC_FACT', rejected: 'FAILED_NO_CHARGE'}[mode];
  if (observation.state !== expected) throw new SandboxCheckError('La orden no tiene el resultado esperado.');
  if (mode === 'approved' && observation.evidence?.currency !== 'PEN') throw new SandboxCheckError('Moneda inesperada.');
  return {sandboxAccountVerified: true, orderChecked: true, expectedResult: mode, observedState: observation.state};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  checkSandbox({accessToken: process.env.MP_SANDBOX_ACCESS_TOKEN, sellerId: process.env.MP_SANDBOX_SELLER_ID,
    mode: process.env.SANDBOX_CHECK_MODE, orderId: process.env.SANDBOX_ORDER_ID ?? ''})
    .then(result => console.log(JSON.stringify(result)))
    .catch(error => {
      console.error(error instanceof SandboxCheckError ? error.message : 'No se pudo completar la consulta sandbox. No se muestran datos privados.');
      process.exitCode = 1;
    });
}
