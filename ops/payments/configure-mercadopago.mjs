import { readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import path from 'node:path';

// Lee el secreto local, pero no lo imprime ni lo recibe como argumento del shell.
const filename = path.resolve('.env.mercadopago.local');
try {
  const source = readFileSync(filename, 'utf8'), config = parseEnv(source);
  const token = config.MP_SANDBOX_ACCESS_TOKEN?.trim();
  if (!token || !config.MP_SANDBOX_PUBLIC_KEY?.trim()) throw new Error('Completa las dos claves del entorno Prueba en .env.mercadopago.local.');
  const response = await fetch('https://api.mercadopago.com/users/me', {
    headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Mercado Pago no autorizó la consulta de cuenta (HTTP ' + response.status + '). No se inició ningún pago.');
  const account = await response.json();
  if (!Array.isArray(account.tags) || !account.tags.includes('test_user') || account.site_id !== 'MPE'
      || !/^\d+$/.test(String(account.id))) throw new Error('La clave no identifica un vendedor de prueba de Perú. Se mantiene bloqueado el envío de pagos.');
  const line = 'MP_SANDBOX_SELLER_ID=' + account.id;
  const next = /^MP_SANDBOX_SELLER_ID=.*$/m.test(source) ? source.replace(/^MP_SANDBOX_SELLER_ID=.*$/m, line) : source.trimEnd() + '\n' + line + '\n';
  writeFileSync(filename, next, { mode: 0o600 });
  console.log('Cuenta sandbox de Perú verificada y configuración local guardada. No se inició ningún pago.');
} catch (error) {
  // Solo mensajes propios; ni errores de red ni respuestas del proveedor se vuelcan.
  const message = error instanceof Error && /^(Completa|Mercado Pago no autorizó|La clave no identifica)/.test(error.message)
    ? error.message : 'No se pudo comprobar la cuenta sandbox. Revisa conexión y archivo local; detalles privados omitidos.';
  console.error(message); process.exitCode = 1;
}
