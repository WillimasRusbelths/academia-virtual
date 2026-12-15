# Implementación de caché

Criterio 11 de la rúbrica: implementación de caché.

AcademiaMedix usa caché en dos niveles:

1. **Caché de aplicación en la API:** guarda 2 s las lecturas del catálogo de matrícula que ven todos los alumnos por igual.
2. **Caché HTTP en el borde y en el navegador:** Cloudflare y el navegador guardan los archivos estáticos de la web (JS y CSS). Caddy los marca como inmutables.

Los datos personales y la decisión de cupo no pasan por ninguna caché.

## 1. Caché de aplicación: catálogo de matrícula

Código: [catalog-cache.ts](../../apps/api/src/modules/enrollment/infrastructure/catalog-cache.ts), conectado en [app.module.ts](../../apps/api/src/app.module.ts). Se incorporó en el PR #15 (`01573da`, 2026-12-06).

### Qué guarda

| Petición | Clave de caché | Por qué se puede compartir |
|---|---|---|
| `GET /api/v1/enrollment/offerings` (oferta paginada) | página, tamaño y búsqueda | Todos los alumnos ven la misma oferta publicada |
| `POST /api/v1/enrollment/selection-preview` (vista previa) | lista de grupos elegidos | Precio y plazas de esos grupos no dependen de la cuenta |
| `GET /api/v1/admin/enrollment/summary` (resumen del panel) | una sola clave | Igual para todos los administradores |

Cuando más se usa la oferta es el día de matrícula, con miles de alumnos leyendo las mismas páginas a la vez. Sin caché, cada lectura recalcula plazas disponibles en PostgreSQL. Con caché, las lecturas iguales de un intervalo de 2 s comparten un solo cálculo.

### Cómo funciona

- **Tiempo de vida:** `ENROLLMENT_CATALOG_CACHE_MS`, 2000 ms por defecto (máximo 10 000, 0 la apaga). En Azure está activa con el valor por defecto (`APP_ENV=demo`). En las pruebas automáticas está apagada, para que comprueben siempre el dato real.
- **Una consulta por clave:** si llegan varias peticiones iguales a la vez, comparten la misma consulta en curso.
- **Los errores no se guardan:** si la consulta falla, se borra la entrada y quien esperaba vuelve a consultar.
- **Memoria acotada:** como máximo 500 entradas. Primero se eliminan las vencidas y, si aún está llena, la más antigua.
- **Solo claves válidas:** una petición con forma inesperada va directa a la base de datos y no ocupa la caché.

### Qué no guarda, a propósito

- **Datos de una cuenta:** órdenes, solicitudes, matrículas, sesión y perfil. Todas esas respuestas llevan `Cache-Control: no-store` ([transport.ts](../../apps/api/src/http/transport.ts)), también las descargas de materiales.
- **La decisión de cupo:** la oferta puede mostrar plazas con hasta 2 s de antigüedad, y lo indica en `evaluatedAt`. La reserva vuelve a contar las plazas dentro de la transacción, con el bloqueo del grupo. Por eso la caché no puede causar sobreventa.
- **La sesión:** cada petición la valida contra la base de datos, de modo que cerrar sesión o revocar un acceso se aplica al instante.
- **El permiso:** la API comprueba sesión, rol y permiso antes de llegar a la caché, así que la caché no se salta la autorización.

### Pruebas

Las [pruebas unitarias](../../apps/api/src/modules/enrollment/infrastructure/catalog-cache.test.ts) cubren siete casos:

1. Con tiempo de vida 0 no envuelve nada.
2. Reutiliza dentro del tiempo de vida y recalcula al vencer.
3. Separa claves por página, tamaño, búsqueda y selección.
4. Las peticiones simultáneas comparten una sola consulta.
5. Un fallo no se guarda.
6. Las entradas con forma inesperada y las lecturas propias de una cuenta no pasan por la caché.
7. Respeta el máximo de entradas.

Las pruebas de integración y E2E se ejecutan con la caché apagada, así que siguen verificando el dato sin caché.

## 2. Caché HTTP: Caddy, Cloudflare y navegador

Configuración: [Caddyfile](../../ops/azure/Caddyfile). Medición: [dominio, DNS y CDN](dominio-dns-cdn.md#qué-guarda-en-caché-el-cdn).

| Recurso | `Cache-Control` | Dónde se guarda |
|---|---|---|
| `/assets/*.js` y `*.css` | `public, max-age=31536000, immutable` | Borde de Cloudflare y navegador, un año |
| HTML y rutas de la SPA | `no-cache` | Se revalida siempre, así que un despliegue nuevo se ve al instante |
| API y salud | `no-store` | En ninguna parte |

Vite pone el hash del contenido en el nombre de cada archivo. Una versión nueva usa nombres nuevos, así que guardarlos un año nunca sirve una versión vieja. En la medición, el mismo JS pasó de `MISS` (636 ms) a `HIT` en Cloudflare (228 ms y 165 ms), sin llegar a la VM.

Caddy además comprime las respuestas (`encode zstd gzip`). Eso reduce lo que viaja por la red, pero no es una caché.

## Evidencia de efecto

- **Local, 100 alumnos (2026-12-06, commit `01573da`):** 100 de 100 reservas confirmadas y lecturas p95 de 0,63 s; antes eran 54 de 100 y 4,0 s. El mismo commit también cambió la reserva a una transacción directa, así que la mejora no se debe solo a la caché.
- **Azure, 2500 alumnos (2026-12-07, corrida [47727630126](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/47727630126)):** con la caché activa, las lecturas tuvieron p95 de 171 ms y p99 de 227 ms, con 0 errores en 67 458 peticiones. Ver [informe](../../specs/003-reservas-ordenes-matricula/evidence/azure-2500-realista.md).

No hay todavía una medición que compare la misma carga con la caché encendida y apagada. Si se quiere aislar su efecto, basta repetir el ensayo de reservas con `ENROLLMENT_CATALOG_CACHE_MS=0` y comparar las lecturas.

## Límites y decisiones

- La caché vive en la memoria de cada proceso de la API. Hoy hay una sola API, así que todos los alumnos comparten la misma caché.
- Con varias réplicas, cada una tendría su propia caché. Seguiría siendo correcto, porque el cupo se decide en la base de datos, pero habría menos aciertos. Solo entonces tendría sentido una caché compartida como Redis.
- No se añadió Redis porque, con una sola API, la caché en memoria logra el objetivo sin otro servicio que operar y pagar, dentro del presupuesto de S/300.
