# 006 — Continuación de `52ed047`

2026-11-23, America/Lima. Implementación local sobre `52ed047`, sin nuevo commit,
push, publicación ni ejecución remota de Actions. Node 22.23.1, Playwright 1.63.0/
Chromium, Docker Linux. Los resultados son del árbol de trabajo modificado.


**Cierre vigente — T053/T054/T055 (2026-11-26)**: **57/57** tareas.
[Informe y aceptación local](final-acceptance.md), [auditoría final](t053-t055-results.json).
Spec/plan/quickstart/hoja de ruta sincronizados; 20 FR/ocho SC/20 escenarios,
32 patrones/39 variantes, 14 familias y V006-01–12 revisados. Sin cambios de
producto ni nuevas suites por esta pasada documental. Los verificadores de
fuentes/evidencias/rutas/CI/paridad y enlaces pasan; T047 conserva los resultados
de lint/tipos/build y las dos incidencias iniciales con sus correcciones.
Aceptado exclusivamente el pulido 006 con validación declarada teclado/NVDA,
guía previa y límites del relato. 005/007, modalidades no acreditadas, proveedores,
operación/capacidad/costo/SLA conservan sus pendientes.

**Checkpoint anterior — cierre T050/T051 (2026-11-26)**: **54/57** tareas.
P06-01 solicita el cierre y confirma «ya valide todo con teclado», junto a sus
reportes previos de NVDA y recorridos sin fallos de los tres roles y visitante.
[Registro humano](human-acceptance.md), [lector y familias](accessibility.md),
[evidencia conjunta](t050-t051-results.json) y [matriz vigente](../verification.md).
Es validación comunicada por el responsable, con guía previa y sin observación
directa del agente. Se conservan la falta de detalle individual de anuncios,
estados/variantes sin relato, móvil/zoom humano y proveedores no acreditados.
No se modificó producto ni se repitieron lint/tipos/build/E2E por el cierre
documental. Sigue T053; T054/T055 conservan revisión y aceptación integral.

**Checkpoint anterior — T052 (2026-11-26)**: **52/57** tareas.
[Matriz reconciliada](../verification.md) con 20 FR, ocho SC, 20 escenarios,
32 patrones/39 variantes, 14 familias y V006-01–12, con métodos A/Hc/Lc y
pendientes explícitos. [Auditoría documental](t052-results.json). Sin cambios de
producto ni nuevas ejecuciones de lint/tipos/build/regresión; T047/T048 conservan
sus resultados e incidencias originales. Sigue T053, sincronización documental;
los encabezados de spec/plan/quickstart/hoja de ruta se actualizarán en esa tarea.

**Continuación de observación — T050/T051 (2026-11-26)**:
P06-01 aceptó por chat la observación de los tres roles con notas anónimas y sin
grabaciones; declara Windows 11 y Chrome. Se detectaron Chrome 158.0.8127.37
y NVDA 2026.3.1 instalado y activo tras comunicar «ya tengo NVDA».
El entorno temporal separado está disponible por loopback, con fixtures sintéticas
y comprobaciones de disponibilidad web/API; no son recorridos del participante.
La persona confirma campos/botón de acceso, rol Alumno y grupo con cupos desde
portátil con teclado y ratón. Comunica recorridos principales sin fallos de
alumno/docente/admin y reconocimiento general por NVDA, también como visitante;
faltan detalles por control/paso, ayuda, retorno y modalidades de cada recorrido.
Ambas tareas permanecen abiertas y no se atribuye éxito global a esta valoración.

**Checkpoint anterior — T049 (2026-11-26)**: **51/57** tareas.
[Protocolo humano y registro por paso](human-acceptance.md) preparados para
A06/D06/R06: consentimiento específico por obtener, 16 pasos con regreso a Inicio,
persona con varios roles declarable, dispositivo/modalidad/ayuda/dificultad y
resultados no observados. Revisión documental PASS: 16 pasos únicos, 16 filas
pendientes y nueve enlaces locales válidos. Solo preparación: T050/T051, SC-007
y aceptación integral permanecen pendientes; no se inició ningún ensayo.

**Checkpoint anterior — T046/T047/T048 (2026-11-26)**: **50/57** tareas.
T046 acredita la [integración local de CI](ci-integration.md). T047/T048 acreditan
[regresión completa con incidencias y verificaciones](automated.md) y
[paridad](parity.md): 808 E2E únicos, 1.892 unitarias, 138 comparaciones sin diferencias.
Integración inicial: 3.809 aprobadas + dos fallidas, código 1; los dos archivos
afectados verificaron 25/25 + 25/25 tras corregir prueba/laboratorio, sin añadirlos
al total 3.811. Los checkpoints anteriores no se suman al gate actual.
T050/T051 conservan observación humana y lector real pendientes.

**Checkpoint anterior — T043/T044/T045 (2026-11-25)**:
[pase automatizado](us4-automated.md), [203/203 casos reconciliados](us4-results.json)
y [checkpoint US4.1–7/familias](us4-checkpoint.md). 159 de pulido (53 por ancho)
y 44 regresiones seleccionadas; cero fallos/skips/reintentos. Lint, cuatro tipos
y build PASS, 459 escenas de contraste, 264 hashes revisados. 006 queda en
**47/57**. Sigue T046; gate completo T047, observación humana y lector real
conservan sus pendientes. No sumar checkpoints como casos únicos acumulados.

**Checkpoint anterior — T042 (2026-11-24)**: [estructura programática](accessibility.md)
y [resultados](accessibility-results.json), 43/43 casos (27 nuevos y 16 regresiones),
432 inspecciones DOM/AX; dejó 006 en **44/57**. Lint, cuatro tipos
y build PASS. T051 conserva el lector real pendiente. No sumar los bloques como
casos únicos acumulados.

**Checkpoint anterior — T040**: [contraste renderizado](contrast.md) y
[resultados](contrast-results.json), 61/61 casos y 477 escenas; 006 queda en
**43/57**. Las carreras globales T043 y puertas integrales/humanas
conservan sus dependencias. No sumar los bloques como casos únicos acumulados.

**Checkpoint anterior — T038**: [recuperación por familia](recovery-checkpoint.md)
y [resultados](recovery-results.json), 82/82 casos del bloque; dejó 006 en 42/57.
Este registro conserva los conteos y pendientes históricos del pase anterior.
No sumar los 315 de abajo a los 82 del nuevo bloque.

## Alcance y cobertura

Índigo editorial se aplica a todas las pantallas existentes, incluyendo acceso,
registro, verificación, contraseña inicial, recuperación/restablecimiento y
perfil. `Page` comparte main/h1/foco; `PublicLayout` y `AppFrame` comparten marca,
tokens y navegación por rol. Se conserva el panel alumno de `52ed047`, se añade
el docente con una página de cinco grupos y el administrativo con enlaces sin
lecturas de dominio. Las dos secciones del alumno mantienen lecturas independientes.

| Audiencia | Destinos positivos distintos | Cobertura de esta sesión |
| --- | --- | --- |
| Pública | 7 | Entrada, login, registro, verificación, contraseña inicial, recuperación y restablecimiento. |
| Alumno | 15 | Inicio/perfil, oferta y detalles, reserva, órdenes/matrículas y detalles, materiales, clases/grupos/aula. |
| Docente | 9 | Inicio/perfil, grupos asignados/detalle, materiales y clases/grupos/aula autorizados. |
| Admin | 18 | Inicio/perfil, catálogo permitido, cuentas, oferta administrativa, precios, compromisos/incidencia, materiales y clases. |

Son **32 patrones de ruta**, 39 filas documentadas de variantes y tres roles
reales. Las 49 visitas por audiencia no son 49 rutas diferentes. La navegación
positiva cubre las audiencias a **360/768/1280 px**, main/h1 únicos, ausencia de
errores en el positivo, retorno, controles visibles por Tab con nombre/foco y
texto al **200%**, sin desbordamiento horizontal. Se comprueban adicionalmente
denegación de alumno/docente y ruta desconocida. [Inventario](../route-coverage.md),
[matriz](../verification.md), [accesibilidad](accessibility.md).

## Prioridad del alumno — T056

`polish-enrollment` verifica login real → inicio → reservar con inventario/cupos
reales → búsqueda sin resultados → restaurar selección → previsualizar → consentir
→ confirmar reserva → detalle de orden → mis órdenes → mis matrículas vacías.
Comprueba en PG que reservar no crea matrícula. Otro caso parte de carga positiva,
retiene GET y verifica retirada de tarjetas, introduce 503 y recupera sin reservar.
`polish-navigation` verifica además listas/detalles con matrículas existentes.
Los casos ER/NM/EP conservan intención, propietario, pago pendiente, historial y
ausencia de reenvío por recarga/volver/logout.

Clases y materiales del alumno mantienen estados, derechos actuales, descarga,
chat, moderación y video. Docente conserva asignación/habilitación, capacidad
máxima sin fabricar ocupación y retiro de datos por rechazo/reasignación. Admin
conserva confirmaciones, restricciones de cuenta, publicación y conflictos de
revisión/compromisos sin interpretar seguimiento como resolución económica.
[US1](us1-checkpoint.md), [US2](us2-checkpoint.md), [US3](us3-checkpoint.md).

## Resultados efectivos

| Comprobación | Resultado |
| --- | --- |
| `npm run lint` (API/web) | Aprobado, salida 0. |
| `npm run typecheck:{enrollment,materials,classes,polish} --workspace @academia/web` (cuatro comandos separados) | Aprobados; pulido repetido tras los últimos soportes. |
| `npm run build` (API/web) | Aprobado. Web 555,46 kB / gzip 154,10 kB; aviso de chunk mayor que 500 kB conservado. |
| `npm run test:unit --workspace @academia/web` | **905/905**, 61 archivos. |
| Pulido, configuración `playwright.polish.config.ts` | **48/48 casos únicos**, tres anchos; incluye inventario, sesión, paneles, reserva y recuperación. |
| Regresión de login | **21/21**. |
| Recuperación/verificación/bootstrap | **36/36**. |
| Perfil | **8/8**. |
| Cuentas administrativas | **20/20**. |
| Reserva/órdenes/matrículas/precios/compromisos/pago | **60/60**. |
| Materiales: gestión/acciones/alumno | **42/42**. |
| Clases: gestión/alumno/video/chat UI/moderación | **58/58**. |
| Oferta: selección D01/D05/D06/D09–D12/P01/P02/U06 | **22/22**. |

Total: **267 casos de regresión seleccionada y 48 de pulido = 315 únicos**.
Los 12 casos del barrido ampliado por teclado y los nuevos asserts de docente/
admin repiten casos de pulido: no se suman. El resultado de cada caso es el último
de su proyecto, archivo y título; no se anuncia un único pase verde de todos los
grupos. [Resultados y procedencia de ejecuciones](session-results.json).
No hay retries automáticos ni skips contabilizados como éxito.

## Método y reproducción

API, PostgreSQL, Mailpit y Vite reales en el proyecto aislado preparado para 006;
schemas `t_` nuevos por caso. Positivos reales antes de fault injection. Retención
y errores HTTP son dobles de transporte declarados. El player conserva proveedor
simulado; no se acredita cobro ni emisión externa. `polish-fixture` y el soporte
de materiales comparan fingerprint financiero antes/después de sus casos de
lectura/recursos; la reserva utiliza su fixture de comandos y comprueba sus
efectos intencionados por separado.

Comandos en el contenedor `browser-tests`, directorio `/workspace`, workers=1,
retries=0 según las configuraciones existentes:

```sh
npx playwright test --config apps/web/playwright.polish.config.ts --timeout=180000
npx playwright test --config apps/web/playwright.polish.config.ts polish-navigation.spec.ts --timeout=600000
npx playwright test --config apps/web/playwright.polish.config.ts polish-recovery.spec.ts --grep 'docente:|admin:' --timeout=180000
npx playwright test --config apps/web/playwright.identity.config.ts
npx playwright test --config apps/web/playwright.password-reset.config.ts
npx playwright test --config apps/web/playwright.profile.config.ts
npx playwright test --config apps/web/playwright.admin-users.config.ts
npx playwright test --config apps/web/playwright.enrollment.config.ts enrollment-admin-ui.spec.ts enrollment-navigation-maintenance.spec.ts enrollment-payments.spec.ts enrollment-reservation.spec.ts
npx playwright test --config apps/web/playwright.materials.config.ts materials-actions.spec.ts materials-management.spec.ts materials-student.spec.ts
npx playwright test --config apps/web/playwright.classes.config.ts classes-chat-ui.spec.ts classes-management.spec.ts classes-moderation-controls.spec.ts classes-student.spec.ts classes-video.spec.ts
npx playwright test --config apps/web/playwright.academic-offering.config.ts academic-offering-teaching.spec.ts academic-offering-publication-ui.spec.ts academic-offering-ui.spec.ts --grep 'D01|D05|D06|D09|D10|D11|D12|P01|P02|U06' --timeout=60000
```

Se repitieron casos fallidos con `--timeout=60000` y filtros selectivos, no suites
aprobadas sin motivo. El timeout cubre el harness bajo carga; no mide un SLO.
Los logs privados en `.cache` no se publican. JSON conserva títulos genéricos,
proyectos, conteos y procedencia sin credenciales o cuerpos privados.

Fallos iniciales y correcciones: enlaces «Inicio» se acotan a main frente al
menú compartido; los soportes esperan la identidad confirmada y abren el menú
móvil; CHUI05 exige reconfirmación explícita después de logout fallido. Se ajustó
la espera de pago real antes de simular desconexión. Al reanudar, DB/correo estaban
detenidos: intentos `EAI_AGAIN db` se descartaron y se restauraron saludables.
La prueba de reasignación usa un borrador mutable; el rechazo terminal de grupo
cancelado se conserva. El primer barrido exhaustivo de teclado se interrumpió
tras detectar un criterio imposible de encaje vertical completo al 200%; se
precisó visibilidad de foco/porción operable, conservando el encaje horizontal,
y se repitieron sus 12 casos completos. No se retiraron controles o assertions
de negocio para obtener un pase.

## Paridad y avance registrado

`node ops/specs/check-006-routes.mjs`: 32 patrones, 39 variantes, tres roles,
cero rutas sin documentar o tareas inexistentes. T057 completo.

`node ops/specs/check-006-parity.mjs --write`: rutas/guardas y política de permisos
idénticas a `52ed047`, nueve contratos/base sin cambios, cero backend/migraciones.
[Informe](session-parity.json). No sustituye el fingerprint de estado.

`git diff --check`: aprobado. Los scripts `typecheck:polish`/`test:e2e:polish`
y pasos de CI están configurados conservando los 14 grupos anteriores.
Al cierre del pase original: 41/57 tareas acreditadas, T001–T037, T039, T041,
T056 y T057. Los checkpoints
de panel y familias son técnicos; no aceptan por asociación todo FR/SC de 006.

## Pendientes y límites

T038, T040, T042 y T043–T045 tienen sus checkpoints enlazados al inicio.
T046 acredita la integración local de CI. T047/T048 tienen resultados completos
y reconciliados en sus informes, con fallos iniciales y verificaciones de
correcciones declarados. Las pruebas seleccionadas históricas no se suman a ese gate.
[Contraste renderizado](contrast.md), [límites accesibles](accessibility.md).

T050/T051 tienen consentimiento y relatos parciales, sin registro completo de
todos sus pasos/controles; teléfono físico y teclado humano exclusivo no acreditados.
T049 tiene su protocolo preparado y T052 reconcilia evidencias y brechas;
T053–T055 completan la sincronización/revisión y aceptación local del pulido.
**El MVP integral y 005/007 no se declaran aceptados por este cierre**. 005 conserva sus pendientes, YouTube final aplazado,
007 separado y Cloudflare fuera. Sin capacidad, costos o SLA demostrados.
