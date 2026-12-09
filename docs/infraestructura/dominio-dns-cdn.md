# Dominio, DNS y CDN

Criterio 10 de la rúbrica: dominio y subdominio con DNS y un CDN delante del sitio.

Estado: **en producción desde el 2026-12-08**.

Mediciones reproducibles: [evidence/dominio-dns-cdn.json](evidence/dominio-dns-cdn.json), tomadas desde Internet el 2026-12-09 a las 04:25 UTC.

## Arquitectura

```mermaid
flowchart LR
  A[Alumno / docente] -->|HTTPS| CF[Cloudflare CDN<br/>academiamedx.lat]
  CF -->|"HTTPS Full (strict)<br/>solo IPs de Cloudflare como proxy confiable"| C[Caddy<br/>VM Azure 68.211.146.218]
  C -->|/api, /health, WebSocket| API[API Node]
  C -->|archivos compilados| WEB[Web estática]
  API --> DB[(PostgreSQL)]
```

| Pieza | Elección | Motivo |
|---|---|---|
| Dominio | `academiamedx.lat`, registrado en Hostinger | Nombre propio de la academia; Cloudflare gratis exige un dominio propio, no el FQDN de Azure. |
| DNS | Cloudflare plan Free, nameservers `kia` y `yisroel.ns.cloudflare.com` | El DNS y el CDN en el mismo proveedor; el cambio de nube naranja/gris es inmediato. |
| Subdominio | `www.academiamedx.lat` redirige con 301 a la raíz | Un solo origen canónico: las cookies, CORS (`APP_ORIGIN`) y el WebSocket dependen de él. |
| CDN | Proxy de Cloudflare (nube naranja) en la raíz y en `www` | Caché en el borde de los recursos estáticos, protección DDoS y TLS cercano al alumno. |
| Origen | Caddy en la VM, con certificado de Let's Encrypt renovado solo | Cloudflare valida el certificado (Full strict): no hay tramo sin cifrar ni certificado autofirmado. |

### Registros DNS

| Nombre | Tipo | Contenido | Proxy |
|---|---|---|---|
| `academiamedx.lat` | A | IP pública estática de la VM | Proxied |
| `www` | CNAME | `academiamedx.lat` | Proxied |
| `academiamedx.lat` | MX | `.` (MX nulo: el dominio no recibe correo) | DNS only |
| `academiamedx.lat` | TXT | `v=spf1 -all` | DNS only |
| `_dmarc` | TXT | `v=DMARC1; p=reject` | DNS only |

Los tres últimos impiden que alguien envíe correo suplantando el dominio. El correo de la aplicación sale por el SMTP ya configurado, no desde este dominio.

### Configuración en Cloudflare

- SSL/TLS: **Full (strict)**.
- Redirect Rule *Redirect from WWW to root*: `https://www.*` → `https://${1}`, 301, conservando el query string.
- Desactivados a propósito:
  - **Always Use HTTPS**: Caddy ya redirige HTTP a HTTPS (308) y la regla podría interferir con la renovación del certificado.
  - **Bot Fight Mode**: desafiaría a los clientes de la API y a los ensayos de carga.

## Qué guarda en caché el CDN

Cloudflare respeta el `Cache-Control` que ya envían Caddy y la API.

| Recurso | `Cache-Control` | `cf-cache-status` | Efecto |
|---|---|---|---|
| `/assets/*.js` y `*.css` (nombres con hash) | `public, max-age=31536000, immutable` | `MISS` y luego `HIT` | Se sirven desde el borde de Cloudflare (`GIG`, Río de Janeiro) sin llegar a la VM. |
| HTML (`/login` y demás rutas de la SPA) | `no-cache` | `DYNAMIC` | Siempre la versión desplegada, así que un despliegue nuevo se ve al instante. |
| API y `/health/ready` | `no-store` | `DYNAMIC` | Datos personales y estado: nunca se guardan en caché. |

En la medición, el mismo JS pasó de `MISS` (636 ms) a `HIT` (228 ms y 165 ms).

## IP real del alumno

Con el proxy, las conexiones a la VM llegan desde IPs de Cloudflare. El [Caddyfile](../../ops/azure/Caddyfile) (PR #30):

- Confía solo en los rangos publicados por Cloudflare (`trusted_proxies`).
- Toma la IP del alumno de `CF-Connecting-IP`.
- Se la pasa a la API en `X-Forwarded-For {client_ip}`.

Así siguen funcionando por alumno el límite de intentos de inicio de sesión y la auditoría.

Si una petición llega directa a la VM desde fuera de esos rangos, Caddy ignora las cabeceras y usa la IP de la conexión, de modo que no se puede falsificar la IP.

Si Cloudflare cambia sus rangos, hay que actualizarlos (lista oficial: <https://www.cloudflare.com/ips/>).

## Verificación

| Comprobación | Resultado |
|---|---|
| Nameservers | `kia.ns.cloudflare.com`, `yisroel.ns.cloudflare.com` |
| `A` de la raíz y de `www` | `104.21.66.201`, `172.67.207.60` (anycast de Cloudflare, no la IP de la VM) |
| Certificado del borde | Válido, Let's Encrypt, `academiamedx.lat` y `*.academiamedx.lat` |
| Certificado del origen | Válido, Let's Encrypt, `academiamedx.lat`, vence 2027-03-09, renovación automática |
| `/health/ready` | 200, `server: cloudflare` |
| `https://www.academiamedx.lat/login` | 301 → `https://academiamedx.lat/login` |
| `https://www.academiamedx.lat/recuperar?token=ejemplo` | 301, conserva `?token=ejemplo` |
| `http://academiamedx.lat/login` | 308 → HTTPS |
| WebSocket del chat de clases (`/api/v1/classes/socket.io`) | Abre por Cloudflare y recibe el saludo Engine.IO con `sid` |

Para repetir la medición, basta Node 22 sin dependencias: `node docs/infraestructura/medir-cdn.mjs`. El script [medir-cdn.mjs](medir-cdn.mjs) solo consulta datos públicos.

## Cómo se activó (reproducible)

1. Comprar el dominio y, en el registrador, cambiar los nameservers por los que asigna Cloudflare.
2. En Cloudflare, crear los registros anteriores con la raíz todavía en **DNS only**.
3. En la VM, desde el portal de Azure → Ejecutar comando, como `sh`, no `bash`:
   - respaldar `/etc/academiamedix/compose.env`;
   - poner `MEDIX_HOST=academiamedx.lat`;
   - desplegar con `ops/azure/release.sh` fijado al SHA de `main` (`MEDIX_RELEASE_SHA`).

   `deploy.sh` respalda la base con `pg_dump` antes de migrar. Caddy obtiene el certificado de Let's Encrypt por HTTP-01, por eso la raíz debe estar en gris en este paso.
4. Comprobar `https://academiamedx.lat/health/ready` directo contra la VM.
5. En Cloudflare, en este orden:
   - SSL/TLS **Full (strict)**;
   - nube naranja en la raíz;
   - regla de redirección `www` → raíz.
6. Actualizar `APP_ORIGIN=https://academiamedx.lat` en el entorno `azure-load` de GitHub.

**Reversión:** poner la raíz en gris devuelve el tráfico directo a la VM sin tocar nada más. Para volver al dominio de Azure, restaurar el `compose.env.antes-cdn-*` respaldado y desplegar de nuevo.

## Riesgos y límites

- **Ensayos de carga:** ahora pasan por Cloudflare. Miles de usuarios simulados desde pocas IPs pueden activar la protección DDoS o límites del plan Free. Revisar antes de relanzarlos. Las evidencias de 2500 (matrícula) y 500 (clases) se midieron antes, directo contra la VM.
- **Webhook de Mercado Pago (sandbox):** debe apuntar al dominio nuevo (`https://academiamedx.lat/api/v1/enrollment/mercadopago/webhook`) en el panel de Mercado Pago.
- **El dominio antiguo de Azure** (`…cloudapp.azure.com`) ya no sirve la web: Caddy solo atiende `MEDIX_HOST`.
- **IP de la VM:** debe seguir siendo estática. Si cambiara, actualizar el registro `A`.
- **Renovación del dominio:** el registro `.lat` se renueva cada año en Hostinger. Si vence, el sitio deja de resolver.
