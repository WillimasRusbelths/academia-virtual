# US1 — Checkpoint técnico del alumno

2026-11-23. Continuación local de `52ed047`; Node 22.23.1, Chromium/Playwright
1.63.0 en Linux aislado. [Resultados reconciliados](session-results.json) y
[método/comandos/límites](session-coverage.md). No es aceptación humana de 006.

| Escenario | Evidencia de comportamiento |
| --- | --- |
| US1.1 | `polish-panels`: dos GET page=1/pageSize=5, filas propias, enlaces reales a matrícula/clases. `polish-navigation`: los 15 destinos del alumno y regreso al inicio, 360/768/1280. `materials-student` MS01: matrícula → materiales → descarga íntegra. |
| US1.2 | `student-panel.test.tsx`: histórica sin recursos, orden PENDING sin acceso académico. `dashboard-sources.test.ts`: proyección histórica sin enlaces. MS03: referencia ajena/histórica/reserva denegada por API y pantalla. La secuencia de reserva comprueba en PG que no crea matrícula. |
| US1.3 | `polish-panels`: vacío de otro titular con cero registros, carga retenida, error 503 local y recuperación explícita; estudios no desaparecen al fallar órdenes. |
| US1.4 | `polish-harness`/`polish-panels`: cinco filas de un total real mayor que cinco, «Vista parcial», sin fanout/polling/escritura. Unitarias: curso repetido, nombres extensos y totales conservados. |
| US1.5 | Panel → clases en `polish-panels`; CS01/CS02 de `classes-student`: listado/aula preparados, LIVE y finalizados, sin cargar proveedor. MS03 impide materiales con matrícula histórica. No se calcula una próxima fecha. |

La máquina compartida `dashboard-state.test.ts` verifica error independiente,
señal abortada, respuesta vieja, generación local y descarte después de dispose.
`polish-session` añade proveedor real, /me retenido/fallido y dos identidades.
T013–T017 incluyen así el código heredado del panel y la base compartida; no se
atribuye todo el avance únicamente a las modificaciones de esta sesión.

La prioridad T056 está trazada por `polish-enrollment`: login → inicio → reserva
con inventario/cupos positivos → búsqueda vacía → reserva confirmada → detalle
de orden → órdenes → matrículas vacías. Las rutas positivas con matrículas
existentes, detalles y texto 200% se verifican aparte en `polish-navigation`.
ER/NM/EP aportan incertidumbre, propiedad, historial y ausencia de reenvío.

Ayuda: automatización de navegador, fixtures sintéticas y fault injection de
transporte declarada. No se observó una persona, lector real, teléfono físico,
pasarela real ni emisión YouTube. No se acepta 005 por estas pruebas.
