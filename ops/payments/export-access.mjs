import { readFileSync, writeFileSync } from 'node:fs';
const directory=new URL('../../.cache/mercadopago-demo/',import.meta.url);
const {accounts}=JSON.parse(readFileSync(new URL('access.json',directory),'utf8'));
const lines=['ACCESOS PRIVADOS: DEMO LOCAL DE MERCADO PAGO','Web: http://localhost:5175/login',''];
for(const a of accounts)lines.push(a.name,'Correo: '+a.email,'Contraseña: '+a.password,'');
lines.push('Usar Alumno laboratorio para la primera prueba y Alumno presentación para la segunda.',
  'No publicar este archivo ni mostrar contraseñas durante la presentación.');
writeFileSync(new URL('accesos.txt',directory),lines.join('\r\n'),{mode:0o600});
