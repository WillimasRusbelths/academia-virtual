# T047 — Regresión completa

2026-11-26, America/Lima. **Ejecución y verificación de correcciones completas**
sobre el árbol local desde `52ed047`. [Resultados por caso y hashes](automated-results.json).
T047 registra la ejecución completa y sus incidencias. La ejecución conjunta de
integración salió con código **1** (3.809 aprobadas y dos fallidas); los dos
archivos afectados se verificaron completos tras las correcciones descritas
abajo. Esto acredita cobertura reconciliada, no una ejecución conjunta limpia.
No se ejecutaron push, Actions remotos ni despliegue.

## Resultados

| Comprobación | Resultado |
| --- | --- |
| Lint, incluidas reglas de arquitectura | PASS, repetido con las últimas fuentes |
| Tipos | PASS, siete proyectos de dominio/pulido y comprobación adicional del test API de correo |
| Build API/web | PASS, repetido antes de los grupos corregidos |
| Unitarias API, arquitectura y contratos | 987/987 |
| Unitarias web | 905/905 |
| Integración PG/HTTP/Socket.IO y compatibilidad | 3.811 casos, 161 archivos; ejecución inicial 3.809 PASS + 2 FAIL, código 1 |
| Verificación de archivos API afectados | Correo 25/25, adaptadores TLS 25/25; ambos código 0 |
| Cobertura API reconciliada sin sumar repeticiones | 3.811 casos; los dos archivos se sustituyen una sola vez por sus verificaciones |
| Argon2/SMTP | 2/2 |
| Generación Prisma, migración y probe PG/permisos | PASS |
| E2E, 14 configuraciones heredadas y pulido | 808/808 únicos; 649 heredados + 159 pulido |
| Fallos / skips / retries automáticos en informes E2E seleccionados | 0 / 0 / 0 |

Arquitectura y contratos forman parte de unitarias API; no se suman aparte.
Las verificaciones API de 25 + 25 no se añaden al total 3.811. El JSON conserva
el código 1 original, los dos errores, inventario completo, hashes de informes,
fuentes efectivas y resultado de cada caso de las verificaciones completas.

| Grupo / configuración | Aprobados | Duración (s) |
| --- | ---: | ---: |
| infrastructure / playwright.config.ts | 5 | 51.71 |
| identity / playwright.identity.config.ts | 21 | 255.23 |
| registration / playwright.registration.config.ts | 14 | 171.3 |
| first-admin / playwright.first-admin.config.ts | 14 | 259.35 |
| admin-users / playwright.admin-users.config.ts | 20 | 309.05 |
| password-reset / playwright.password-reset.config.ts | 36 | 580.35 |
| security / playwright.security.config.ts | 28 | 187.68 |
| profile / playwright.profile.config.ts | 8 | 181.26 |
| accessibility / playwright.accessibility.config.ts | 56 | 1047.8 |
| login-timing / playwright.login-timing.config.ts | 1 | 69.15 |
| academic-offering / playwright.academic-offering.config.ts | 168 | 1991.05 |
| enrollment / playwright.enrollment.config.ts | 160 | 1521.36 |
| materials / playwright.materials.config.ts | 42 | 943.11 |
| classes / playwright.classes.config.ts | 76 | 2306.56 |
| polish-360 / playwright.polish.config.ts | 53 | 4534.42 |
| polish-768 / playwright.polish.config.ts | 53 | 4546.88 |
| polish-1280 / playwright.polish.config.ts | 53 | 4747.84 |

Son 15 configuraciones y 17 ejecuciones seleccionadas: pulido tiene tres anchos.
Archivo/proyecto/ID identifican cada caso único. No se suman pilotos, diagnósticos,
parciales interrumpidos ni los checkpoints T038/T040/T042/T044.

## Fallos y correcciones

- Materiales: primer pase I 41/42; MS01 móvil no vio el título en 5 s bajo carga
  compartida. Pase completo con CPU dedicada: 42/42, misma aserción y fuente.
- Oferta: primer pase completo 167/168; U02 móvil comprobaba el perfil con el
  menú cerrado. Se abre el menú real por teclado; repetición completa 168/168.
- Matrículas: primer pase completo 159/160; EE03 móvil intentaba cerrar sesión
  con el menú cerrado. Se abre la navegación existente antes del logout;
  repetición completa 160/160. Se conservan la ocultación de datos, login,
  recuperación de orden vencida y ausencia de pago. No se amplió el timeout.
- Correo: el caso concurrente esperaba dos envíos restantes, pero observó uno.
  Sus dos lecturas podían seleccionar lotes diferentes según el orden de claims:
  completar tres envíos en total no implica más de dos leases simultáneos.
  La prueba ahora sincroniza ambas lecturas del mismo lote antes del claim.
  Conserva máximo activo dos, SQL SENDING=2, no solapar tick y dos envíos restantes.
  Archivo completo corregido: 25/25 sobre build actual. No cambia el ejecutor API.
- Adaptadores TLS: `spawnSync openssl ENOENT` en la imagen combinada de laboratorio.
  Se aportaron binario y configuración OpenSSL de la imagen local PostgreSQL;
  un diagnóstico intermedio también detectó la configuración ausente. Verificación
  completa con ambos: 25/25. El Dockerfile API ya instala openssl/ca-certificates.
  La validación de certificado autofirmado sigue activa; no se debilitó TLS.
- Tras reanudar la sesión, el laboratorio tenía DB/Mailpit detenidos y un nuevo
  intento falló en preparación por DNS. Se conservaron diagnósticos, se arrancaron
  solo los dos servicios propios y se repitieron los grupos completos.
- En materiales se corrigió la acción durante la lectura vigente: espera los
  datos de grupo/página/filtro antes de preparar el formulario. MA01 retiene el
  GET real y exige disabled durante carga y foco útil después, en ambos proyectos.
- El seed de clases conserva updatedAt monotónico con GREATEST. La integración
  de reloj futuro exige LIVE/FINISHED/CANCELLED, rechazo real 23514 ante retroceso
  e igualdad financiera, con los triggers activos. Sin cambios API de producto.

La preparación histórica también detectó URL web heredada sin servicio, fuentes
antiguas en la imagen y timeouts sobre montajes Windows. Se usa Vite local y disco
Linux efímero, inventario y hashes completos antes de compilar. Presupuesto
funcional 180 s (o el mayor explícito del caso), unitarias/integración 120 s,
un worker por grupo y cero retries automáticos. El umbral de login no cambió.
Los informes originales de los tres grupos E2E repetidos conservan sus hashes
en manualE2ERechecks; los intentos fallidos no se presentan como aprobados.

## Entorno y procedencia

Docker Linux 29.8.1, Node 22.23.1, npm 10.9.8, TypeScript 6.0.3,
Playwright 1.63.0/Chromium 153.0.8010.12, Vite 8.3.1, Vitest 5.0.2,
React 19.3.0, Socket.IO 4.8.4, PostgreSQL 16.14 y Mailpit 1.31.3.
Imagen `classes-140bf3835fae-browser:t075`, ID y versiones completas en el JSON.
Datos sintéticos en DB/Mailpit propios sin puertos publicados.
8 CPU/6,74 GiB: recursos compartidos al comienzo y CPU 6–7 dedicada a las
verificaciones posteriores. No demuestra capacidad, costo ni SLA.

807 fuentes revisadas, 806 efectivas por auditoría, cero diferencias/extra/ausentes,
UID 1000: 11 auditorías de grupos y dos de verificaciones API.
Los manifiestos initial/prior/academic/enrollment/final declaran exactamente qué
fuentes usó cada runner. Desde el manifiesto I inicial cambiaron solo ocho
archivos de pruebas: cuatro de oferta, tres de matrícula y uno de correo.
No cambió producto entre esos manifiestos. Los grupos afectados se repitieron
completos con su fuente final; no se atribuye esa fuente a ejecuciones anteriores.
El workflow se revisa localmente y se excluye del runtime.
Lockfile imagen/árbol idéntico:
`1c7f5dc86e82ab36d1104853ba4496d0bfa54b01859e492faed5b305440cc2e8`.
OpenSSL CLI 3.0.20 con biblioteca 3.0.22; hashes del binario/configuración en el JSON.

## Cobertura por rol y límites

32 patrones/39 variantes, tres roles existentes. Por ancho, pulido prueba destinos
positivos públicos (7), alumno (15), docente (9), administrador (18), más
denegaciones y desconocidos. Alumno: acceso→inicio→reserva con cupos/sin resultados
→órdenes→matrículas, oferta, perfil, clases/chat y materiales. Docente: panel,
grupos asignados, materiales y gestión de clases. Admin: panel, cuentas, oferta,
precios, compromisos/incidencias, materiales y clases. Familias compartidas
reutilizan Índigo editorial, conservando permisos y contratos existentes.

Pulido: 360×800, 768×1024 y 1280×960, teclado y texto al 200%; carga/vacío/error,
conflicto e incertidumbre según casos aplicables. Las suites heredadas mantienen
sus proyectos móvil/escritorio. Contraste renderizado: 459 escenas, 30.529 muestras
aplicables, cero bajo el mínimo y cero gráficos necesarios sin evaluar.
Login: 20/20 mediciones válidas estrictamente menores de
3000 ms (mínimo exigido 19), rango 266.8–1022.6 ms.
[Paridad](parity.md): 138 comparaciones financieras/capacidad sin discrepancias.

## Reproducción

En el harness aislado con configuración privada sintética: npm run lint/build;
siete comprobaciones de tipos del quickstart; test:unit --workspaces con
--maxWorkers=1 --testTimeout=120000; probe:generate, db:generate, probe:migrate,
probe:check; test:integration --workspace @academia/api con los mismos límites;
test:crypto-mail. Tipos adicionales del test de correo: tsc --noEmit sobre ese
archivo y sus dependencias, extendiendo tsconfig API, sin cambiar el repositorio.
Cada E2E usa npx playwright test --config apps/web/playwright.<grupo>.config.ts
--workers=1 --retries=0 --reporter=json. Infraestructura: playwright.config.ts,
harness.spec.ts y foundations.spec.ts; pulido: proyectos 360, 768 y 1280 separados.
Verificaciones API: vitest run tests/integration/mail-delivery.spec.ts y
mail-adapters.spec.ts, cada archivo completo sobre build actual.

Comprobadores locales: check-006-ci.mjs, check-006-routes.mjs,
check-006-parity.mjs y check-006-evidence.mjs en ops/specs.
El último valida integridad y reconciliación de evidencia; su salida 0 no
reescribe el código 1 de integración original ni acredita Actions remoto.

Build conserva advertencia de chunk JavaScript 555,86 kB/gzip 154,09 (>500 kB),
CSS 20,21 kB/gzip 4,62. No hay credenciales, cookies, cuerpos API o filas en los
informes públicos. T050/T051 siguen pendientes: observación humana consentida y
lector de pantalla real. YouTube usa doble local. Sin aceptación integral de 006,
proveedores externos, operación pública, despliegue o capacidad demostrada.
