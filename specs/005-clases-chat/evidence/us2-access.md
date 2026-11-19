# T032–T033 — consulta del alumno y video deshabilitado

2026-11-18, America/Lima. Rama `feat/005-clases-chat`. Trabajo local, sin push.
**T032–T033 completadas; avance 33/86.** Código en el commit local `492437121ecbbb42a261dcb0dfb9bd02c9d39701`.
[Resultados y huellas](t032-t033-results.json).

## Implementación

El alumno accede desde Inicio → Mis clases → grupo → aula, o desde una matrícula
vigente. Las tres rutas admiten enlaces directos y se componen con política de
alumno; docente/admin conservan la gestión y su API rechaza escrituras del alumno.
Los enlaces de matrículas históricas no ofrecen clases. La autorización efectiva
continúa en el servidor, incluida la exclusión del instante final original.

El cliente de lectura valida una proyección cerrada mínima: no admite autores,
acciones de gestión, clases canceladas, IDs de otro recurso o fechas inválidas.
Grupos y sesiones tienen paginación explícita de 20 elementos. Un error de consulta
no se presenta como una lista vacía. Cada consulta nueva retira primero los datos
anteriores, aborta la anterior y descarta resultados de otra generación. Al recibir
401/403/404 se retiran grupo/lista/aula; al suspender la sesión o salir se desmonta
el alcance. Los errores mostrados son mensajes locales, sin payload del servidor.

El aula distingue PREPARED, LIVE y FINISHED; estar LIVE no confirma una señal.
GET video solo admite `{status:'NOT_CONFIGURED'}` o `{status:'CLASS_NOT_LIVE'}`.
Una diferencia entre las dos lecturas de estado solicita consultar de nuevo.
No se monta iframe, carga YouTube, entrega URL/ID/token ni se anuncia protección
multimedia. La consulta de video es pasiva y no renueva actividad ni cookies.
No hay sondeo automático de metadatos; la nueva consulta es manual. La retirada
de un reproductor y su revalidación periódica pertenecen a T038, aún pendiente.
Se informa que el chat todavía no está disponible.

## Verificación

Harness Linux/Compose aislado, sin puertos publicados: Chromium → Vite del mismo
origen → API Nest real → PostgreSQL 16. Cuentas/sesiones/pagos ficticios; reglas,
consultas, permisos y base reales. Cada caso usa esquema aleatorio y conserva la
huella financiera de 003. Las cuentas humanas y el entorno manual no se utilizan.

Comandos ejecutados dentro del harness con fuentes montadas de solo lectura:

```sh
npm run db:generate --workspace @academia/api
npm run lint --workspace @academia/api
npm run build --workspace @academia/api
./node_modules/.bin/tsc -p apps/api/tsconfig.classes.json
npm run lint --workspace @academia/web
npm run build --workspace @academia/web
npm run typecheck:classes --workspace @academia/web
npm run test:unit --workspace @academia/web -- --maxWorkers=2
npm run test:unit --workspace @academia/api -- --maxWorkers=2
npm exec --workspace @academia/api -- vitest run tests/integration/classes- tests/integration/materials-authority.spec.ts tests/integration/materials-queries.spec.ts tests/integration/materials-student-queries.spec.ts tests/integration/session-store.spec.ts tests/integration/session-lifecycle.spec.ts tests/compatibility/runtime.spec.ts tests/compatibility/postgres.spec.ts --maxWorkers=2
npm exec --workspace @academia/api -- vitest run tests/integration/secret-redaction.spec.ts --maxWorkers=2
./node_modules/.bin/playwright test --config apps/web/playwright.classes.config.ts --workers=1 --retries=0 --reporter=json
```

Lint, compilación y tipos de ambos workspaces: aprobados. Unitarias: **690/690 web**
y **887/887 API**. Integraciones seleccionadas: **323/323**; incluyen los **15/15**
casos nuevos de `classes-video-disabled.spec.ts`, los límites ±1 μs de T030 y las
carreras de gestión, sin sumarlos de nuevo como pruebas distintas. Privacidad:
**6/6**, ejecutadas después de clases en el mismo contenedor.

Las unitarias comprueban DTO cerrado, contenido HTML inerte, los tres estados,
consulta pasiva exacta, denegación durante la segunda lectura, descarte de respuestas
fuera de orden, aborto/desmontaje, fallo recuperable y cambio de generación.
Las integraciones nuevas verifican alumno/docente/admin, PREPARED/FINISHED sin
referencia, falta de matrícula/otro grupo/docente anterior, cancelación, revocación,
vigencia original al final ±1 μs y ausencia de renovación de sesión/cookie.

**32/32 recorridos de navegador aprobados**, sin retries, omitidos o flaky: 18 de
gestión y 14 del alumno. Las siete variantes siguientes pasan tanto a 1280×900
como a 360×800, con API real:

| Caso | Comprobación |
| --- | --- |
| CS01 | Inicio, grupo y aula con teclado; canceladas ausentes; sin gestión/player; reflow. |
| CS02 | Enlace directo PREPARED/LIVE/FINISHED, sin petición al proveedor. |
| CS03 | Clase ajena/cancelada sin datos de aula. |
| CS04 | Cancelación del grupo después de abrir; siguiente consulta retira el aula. |
| CS05 | Reasignación a docente deshabilitado no revoca matrícula vigente. |
| CS06 | Oferta retirada conserva acceso; logout retira aula. |
| CS07 | Revocación de sesión abierta; siguiente consulta requiere autenticación. |

Se ejecuta también la regresión CM01–CM08 de gestión. CM02 se adapta a que el alumno
ahora sí dispone de `/clases`, manteniendo POST real 403 y ausencia de controles de
gestión. El smoke con API simulada se actualiza por la misma razón; no se vuelve a
ejecutar ni se sustituye su evidencia histórica T024–T026.

La primera pasada dio 30/32: CS04 no preparó todos los hechos de cancelación
exigidos por PostgreSQL. Se corrigió únicamente la fixture; la comprobación
enfocada pasó 2/2 y la pasada completa final, con fuentes estables, 32/32.
No se suman estas repeticiones como escenarios adicionales.

## Límites y continuación

US2.1 acredita consulta de sesiones autorizadas y ausencia de reproducción/grabación
en PREPARED/FINISHED. El resto de US2 y los FR/SC integrales siguen pendientes; **SC-003 sigue pendiente**. No hay emisión/reproducción
real, chat, sockets, moderación, carga, restore, validación humana o ejecución de
Actions. La emulación móvil/teclado automatizado no acredita uso humano en un móvil
físico. La suite de integración es una selección, no una pasada global del repositorio.
No se inicia 006/007, contrata infraestructura ni publica producción.

Siguiente bloque: **T034–T035**, verificar la adopción V05 y revisar el contrato/modelo
de video antes de implementar referencia y reproductor. US3 puede avanzar tras T033
sin esperar una emisión externa; Cloudflare sigue fuera del MVP.
