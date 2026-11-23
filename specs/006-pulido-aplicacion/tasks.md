# Tareas: pulido de la aplicación — 006

**Fecha**: 2026-11-23, America/Lima. **Rama**: `feat/006-pulido-aplicacion`.
**Estado**: 8/55 completadas. Lista generada desde [spec](spec.md), [plan](plan.md),
[modelo](data-model.md), [UI](contracts/ui.md), [integración](contracts/integration.md)
y [guía](quickstart.md). El análisis previo a implementar se informa por separado.
Los IDs son locales a 006; ningún checkbox de 001–005 cambia por esta lista.

**Incremento visual solicitado (2026-11-23)**: dirección A — Índigo editorial,
registrada en el contrato UI. Panel de alumno y componentes compartidos con
implementación inicial navegable y capturas; [evidencia y límites](evidence/visual-reference.md).
T005/T010–T019 conservan pendientes sus comprobaciones completas y dependencias,
aunque ya existe parte del código y pruebas de esas tareas. El checkpoint visual
no sustituye la base completa ni acepta US1/006 o las otras pantallas.

**Formato**: `[P]` permite paralelismo únicamente con dependencias cumplidas y
archivos disjuntos. `Tras Tnnn` establece dependencias obligatorias; cada rango
incluye todos sus IDs. Los tests solicitados por FR-019/SC-008 son de comportamiento,
no snapshots que reproduzcan el marcado. Primero escribir pruebas funcionales
significativas y registrar sus fallos esperados por implementación ausente; un
import roto, fixture inválida o 404 por handler ausente no prueba una denegación.

## Fase 1 — Preparación (T001–T003)

Objetivo: base y entorno reproducibles, sin implementar aún paneles o consultar
datos reales. Conservar las 32 rutas del inventario y los pendientes del 005.

- [X] T001 Registrar versión, hashes y límites iniciales en `specs/006-pulido-aplicacion/evidence/baseline.md`: rutas/clientes/permisos/lockfile y comandos previstos, diferenciando pruebas históricas de nuevas; no dependencias/endpoints/consultas/migraciones nuevas ni cierre de 005. FR-017/018/020; SC-008.
- [X] T002 Preparar un proyecto aislado mediante `ops/docker/prepare-classes-harness.mjs` y registrar su configuración saneada en `specs/006-pulido-aplicacion/evidence/test-environment.md`: red interna, sin puertos publicados, volumen propio, secretos privados y APP_ENV=test; verificar salud y migraciones antes de pruebas, sin reutilizar entornos manuales. FR-015/019/020; SC-008. Tras T001.
- [X] T003 Crear `specs/006-pulido-aplicacion/verification.md` con las 32 rutas/variantes y sus roles, carga/vacío/error/conflicto/incertidumbre aplicables, 360/768/1280 px, texto 200%, teclado y lector; enlazar 20 FR, ocho SC, 20 escenarios y V006-01–12 sin marcarlos aprobados por asociación. FR-007/019/020; SC-003/004/005/008. Tras T001.

## Fase 2 — Base compartida (T004–T012)

Objetivo: composición, estilos y alcance de sesión reutilizables sin importar
features entre sí. Esta fase bloquea los paneles, no necesita lógica nueva de API.

- [X] T004 [P] Escribir pruebas de `NavigationItem` y marco/página en `apps/web/src/app/navigation.test.ts` y `apps/web/src/shared/ui/app-layout.test.tsx`: coincidencia exacta/por segmento, rol, salto a contenido, main único, disclosure oculto fuera de Tab, Escape local y foco al disparador sin interferir con diálogos. FR-001/008/009/011/012/015; SC-001/005. Tras T003.
- [ ] T005 [P] Crear `apps/web/src/app/protected-route.test.tsx` y `apps/web/src/app/session.test.tsx`: suspensión con user aún presente durante loading/error, refresh/logout fallido, respuesta vieja y recuperación explícita; no nuevos GET de dominio mientras la sesión no se confirme. FR-013/015/016; SC-006/008. Tras T003.
- [X] T006 Definir proyecciones y puertos en `apps/web/src/features/dashboard/types.ts` sin negocio persistido: `ViewScope` con accountId/role/sessionGeneration/requestGeneration/signal y `PagePreview<T>` con «items (0–5), page=1, pageSize=5», total autorizado y destino; sin matrícula/fecha/cantidad calculadas de nuevo. FR-005/015/016/017; SC-002/008. Tras T003.
- [X] T007 Escribir `apps/web/src/features/dashboard/dashboard-state.test.ts` para IDLE/SUSPENDED/LOADING/READY/EMPTY/ERROR/DENIED/DISPOSED, retiro de datos al cargar, sección independiente, total mayor que página y generaciones canceladas; ninguna respuesta tardía ni reintento de escritura. FR-005/013/014/016; SC-002/006. Tras T006.
- [X] T008 Implementar `apps/web/src/shared/ui/tokens.css`, `app-layout.tsx`, `page.tsx` y `apps/web/src/app/navigation.ts`: tokens coherentes, marco sin main exterior, destino estable del main de página, menú por rol y disclosure no modal. Consumir tokens desde `apps/web/src/shared/ui/layout.css`; sin nueva librería o foco global competitivo. FR-007/008/010/011/012/015; SC-003/004/005. Tras T004.
- [X] T009 Implementar `apps/web/src/features/dashboard/dashboard-state.ts` con las transiciones de T007, cancelación por señal y comprobación de ambas generaciones, sin persistencia/caché entre cuentas y recuperación manual solo de la lectura afectada. FR-005/013/014/016/017; SC-002/006. Tras T007.
- [ ] T010 Componer `apps/web/src/app/app-frame.tsx` y adaptar `App.tsx`/`protected-route.tsx` a suspensión/identidad/generación: no mostrar contenido protegido durante loading/error de sesión aunque user exista; conservar rutas públicas y tokens de identidad, logout/reintento y límites de importación. Preparar `dashboard.tsx` como contenedor de vistas por rol recibidas por composición, con fallback al inicio actual para roles aún no implementados. FR-001/008/009/013/015/016; SC-001/006. Tras T005/T008/T009.
- [ ] T011 Crear `apps/web/tests/support/polish-fixture.ts`, `apps/web/tests/e2e/polish-harness.spec.ts`, `apps/web/playwright.polish.config.ts` y `apps/web/tsconfig.polish.json`: reutilizar fixtures de 001–005, API/PG reales, datos sintéticos separados y casos de más de cinco registros; comprobar login/me/lecturas reales positivas y fingerprint financiero. Configurar 360/768/1280 px, sin retries/traces/video/capturas privadas automáticos e incluir todos los soportes/configuración en tipos desde esta base. FR-005/015/019/020; SC-002/004/008. Tras T002/T006.
- [ ] T012 Verificar T004–T011 con lint/fronteras, tipos, unitarias afectadas y control real del harness; registrar `specs/006-pulido-aplicacion/evidence/foundations.md`. Corregir fallos sin desactivar fronteras ni confundir configuración rota con rojo funcional; ninguna historia queda aceptada por completar esta base. FR-001/008/015/016/019; SC-001/006/008. Tras T010/T011.

## Fase 3 — US1: panel del alumno (T013–T019, P1)

**Resultado independiente**: iniciar como alumno, ver estudios/órdenes parciales
y seguir recursos permitidos, incluso sin video real. Vacío, estados mixtos y
titular ajeno deben verificarse. No depende de implementar panel docente/admin.

- [ ] T013 [P] [US1] Escribir contratos de adaptador alumno en `apps/web/src/app/dashboard-sources.test.ts`: exactamente dos GET iniciales de página 1/tamaño 5, matrículas/órdenes propias, total/orden del servidor, señal y error independiente; cero fanout/polling/tickets/video/descargas y ninguna escritura o cálculo de vigencia. FR-002/005/006/015/017; SC-001/002/006. Tras T012.
- [ ] T014 [P] [US1] Escribir `apps/web/src/features/dashboard/student-panel.test.tsx`: cero/uno/más de cinco registros, ENROLLED/HISTORICAL y pago pendiente, curso repetido en grupos/períodos distintos, nombres largos, «Vista parcial»/Ver todas, errores no convertidos en vacíos y límites de enlaces. FR-002/005/006/013/015; SC-001/002. Tras T012.
- [ ] T015 [US1] Implementar el adaptador alumno en `apps/web/src/app/dashboard-sources.ts` con clientes `enrollments`/`orders`, page=1/pageSize=5, puertos/proyecciones mínimos y enlaces internos validados; respetar la limitación de costo SQL heredado sin modificar consultas backend. FR-002/005/015/017; SC-002/006. Tras T013.
- [ ] T016 [P] [US1] Implementar `apps/web/src/features/dashboard/student-panel.tsx`: matrículas y órdenes en secciones independientes, estados y destinos permitidos, sin exponer dinero/proveedor en un nuevo resumen ni fecha de próxima clase. Conservar datos inertes y retiro por estado. FR-002/005/006/008/013; SC-001/002. Tras T014.
- [ ] T017 [US1] Integrar panel alumno en `apps/web/src/app/App.tsx` y adaptar `apps/web/src/features/profile/home-page.tsx` sin imports laterales: vista ligada a identidad/rol/generación, acceso a materiales/clases por rutas existentes y retorno al inicio. No eliminar fallback de los otros roles. FR-001/002/006/009/015/016; SC-001/006. Tras T015/T016.
- [ ] T018 [US1] Ejecutar y completar V006-01/02/06 para alumno en `apps/web/tests/e2e/polish-panels.spec.ts`: servidor real positivo, titular ajeno, matrícula histórica/vencida, estados de clase, vista parcial y retorno; aislar fault injection de lecturas de los casos reales positivos. FR-002/005/006/013/015/019; SC-001/002/006. Tras T017.
- [ ] T019 [US1] Registrar `specs/006-pulido-aplicacion/evidence/us1-checkpoint.md` y actualizar `verification.md`: US1.1–5, resultados/versión/ayuda automatizada y límites reales, sin promover observación humana o aceptación de 005. FR-002/005/006/020; SC-001/002/006/008. Tras T018.

## Fase 4 — US2: panel docente (T020–T024, P1)

**Resultado independiente**: grupos asignados y acceso a materiales/clases
propios; docente ajeno/reasignado denegado, capacidad máxima sin ocupación/padrón.
Depende de la base, no del negocio de US1; serializar las ediciones compartidas.

- [ ] T020 [US2] Escribir `apps/web/src/features/dashboard/teacher-panel.test.tsx` y ampliar `apps/web/src/app/dashboard-sources.test.ts`: cero/más de cinco grupos, una sola página GET tamaño 5, período/horarios/capacidad nullable, vacío/error y retiro por reasignación; no finanzas/padrón/ocupación. FR-003/005/013/015/018; SC-001/002/006. Tras T012.
- [ ] T021 [US2] Incorporar adaptación de `academic.teachingGroups` a `apps/web/src/app/dashboard-sources.ts`: conservar orden/estado y «capacity es máximo, nunca matrícula/ocupación/disponibilidad», con una lectura page=1/pageSize=5 y cancelación del alcance. FR-003/005/015/017/018; SC-001/002. Tras T020.
- [ ] T022 [US2] Implementar `apps/web/src/features/dashboard/teacher-panel.tsx` e integrar su composición en `apps/web/src/app/App.tsx`: Mis grupos completo y destinos reales de grupo/materiales/clases; no nueva operación de dominio o privilegio administrativo. FR-001/003/006/008/015/018; SC-001/006. Tras T021.
- [ ] T023 [US2] Completar V006-03 en `apps/web/tests/e2e/polish-panels.spec.ts`: docente actual/ajeno/inhabilitado/reasignado, más de una página y recuperación, con API/PG reales y regreso al panel; no confundir máximo del grupo con ocupación. FR-003/005/015/018/019; SC-001/002/006. Tras T022.
- [ ] T024 [US2] Registrar `specs/006-pulido-aplicacion/evidence/us2-checkpoint.md` y `verification.md` para US2.1–4 con denegaciones y límites; base positiva no acredita padrón, asistencia o video externo. FR-003/018/020; SC-001/002/006/008. Tras T023.

## Fase 5 — US3: panel administrador (T025–T029, P1)

**Resultado independiente**: accesos administrativos existentes y destinos
autorizados; sin lectura global de indicadores o semántica financiera nueva.

- [ ] T025 [US3] Escribir `apps/web/src/features/dashboard/admin-panel.test.tsx` y ampliar `apps/web/src/app/navigation.test.ts`: accesos cuentas/oferta/precios/compromisos-incidencias/materiales/clases por rol, cero lecturas de dominio desde panel admin, sin ingresos/resueltas/ocupación ni permisos de alumno/docente implícitos. FR-001/004/005/015/017/018; SC-001/002. Tras T012.
- [ ] T026 [US3] Implementar `apps/web/src/features/dashboard/admin-panel.tsx` como presentación de enlaces/descripciones recibidos desde app; sin cliente global, cantidades inventadas o interpretación de una incidencia como resolución económica. FR-004/005/008/017/018; SC-001/002. Tras T025.
- [ ] T027 [US3] Integrar panel admin y rutas activas en `apps/web/src/app/App.tsx` y `navigation.ts`, conservando límites exactos de segmento y las pantallas existentes; no solicitar listados administrativos hasta entrar a sus destinos. FR-001/004/008/009/015; SC-001/006. Tras T026.
- [ ] T028 [US3] Completar V006-04 en `apps/web/tests/e2e/polish-panels.spec.ts` y `polish-navigation.spec.ts`: rol admin, negativas directas alumno/docente, total real de listado mayor que página y conflicto por compromisos/revisión en destino, sin comandos extra al volver al panel. FR-004/005/009/014/015/019; SC-001/002/006. Tras T027.
- [ ] T029 [US3] Registrar US3.1–4 en `specs/006-pulido-aplicacion/evidence/us3-checkpoint.md` y `verification.md`, con resultados por rol y restricciones financieras conservadas; no aceptar integración Izipay o indicadores globales nuevos. FR-004/018/020; SC-001/006/008. Tras T028.

## Fase 6 — US4: pulido transversal (T030–T045, P1)

**Resultado independiente**: pantallas existentes coherentes, navegables y
accesibles conservando sus operaciones. Puede comenzar tras la base; el pase
integral incluye después los paneles US1–US3. Un cambio del inicio no completa US4.

- [ ] T030 [US4] Escribir `apps/web/tests/e2e/polish-navigation.spec.ts`, `polish-accessibility.spec.ts` y catálogo en `apps/web/tests/support/polish-pages.ts`: las 32 rutas/variantes más acceso denegado/desconocido, datos ficticios y prerrequisitos por familia; main/título/retorno/rol, texto largo, teclado y acciones. Primero exigir carga real positiva, no un 404 como prueba de permiso. FR-007/008/009/010/011/012/015; SC-003/004/005. Tras T012.
- [ ] T031 [P] [US4] Adaptar entrada pública en `apps/web/src/app/App.tsx`, identidad en `apps/web/src/features/auth/login-page.tsx`, `register-page.tsx`, `verify-email-page.tsx`, `initial-password-page.tsx`, `forgot-password-page.tsx`, `reset-password-page.tsx` y perfil en `apps/web/src/features/profile/profile-page.tsx`: marco/página/tokens, labels/foco/avisos, enlaces de identidad sin restaurar fragmentos consumidos; no cambiar lógica de credenciales. FR-007/008/010/011/012/013/016/019; SC-003/004/005. Tras T030.
- [ ] T032 [P] [US4] Adaptar `apps/web/src/features/admin-users/accounts-page.tsx`, `account-detail-page.tsx`, `admin-ui.tsx` y `admin-users.css` al contrato UI: listado/detalle/creación, confirmaciones, errores y estados; sin exponer secretos o perder restricciones de cuentas. FR-007/008/010/011/012/013/015/019; SC-003/004/005. Tras T030.
- [ ] T033 [P] [US4] Adaptar `apps/web/src/features/academic-offering/offering-state.tsx`, `offering.css` y pantallas de catálogo/cursos/grupos/admin/docente enumeradas en el inventario: main único, títulos/retornos, tablas y confirmaciones; conservar retiro/republicación, revisión y bloqueo por compromisos. FR-007/008/010/011/012/013/014/019; SC-003/004/005/006. Tras T030.
- [ ] T034 [P] [US4] Adaptar `apps/web/src/features/enrollment/view.tsx`, `admin-view.tsx`, `enrollment.css` y pantallas de reserva/órdenes/matrículas/precios/compromisos/incidencias del inventario: estados diferenciados, campos/confirmaciones/reintento seguro y foco; sin recalcular importes/fechas o cambiar intenciones. FR-007/008/010/011/012/013/014/019; SC-003/004/005/006. Tras T030.
- [ ] T035 [P] [US4] Adaptar `apps/web/src/features/materials/management-screen.tsx`, `student-page.tsx`, `material-actions.tsx` y crear estilos acotados `materials.css`: audiencia por rol, preparación/carga/publicación/retiro/descarga y revisión intactos, sin perder foco/estado durante transferencias. FR-007/008/010/011/012/013/014/015/019; SC-003/004/005/006. Tras T030.
- [ ] T036 [P] [US4] Adaptar `apps/web/src/features/classes/management-page.tsx`, `student-page.tsx`, `classroom.tsx`, `chat.tsx`, `moderation.tsx`, `video-management.tsx`, `video-player.tsx`, `management.css` y `chat.css`: layout/avisos/controles/foco sin reescribir controladores de negocio, cursor/tombstones o teardown; mantener aviso YouTube compartible. FR-006/007/008/010/011/012/013/014/016/019/020; SC-003/004/005/006. Tras T030.
- [ ] T037 [US4] Consolidar composición y retornos de las familias en `apps/web/src/app/app-frame.tsx`, `App.tsx`, `router.tsx` y `navigation.ts`: sin main anidados/menús duplicados, ningún foco global roba diálogos, direcciones directas/recarga/atrás mantienen permisos y rutas, sin escritura por navegación. FR-007/008/009/011/015/016; SC-003/005/006. Tras T031–T036.
- [ ] T038 [US4] Crear y ejecutar `apps/web/tests/e2e/polish-recovery.spec.ts` con respuestas retenidas/fallos controlados tras carga real positiva de cada familia: vacío/error/401/403/404/429/503 aplicables, logout fallido, incertidumbre/conflicto y recuperación de misma intención; no serializar datos privados o inventar confirmaciones. FR-005/013/014/016/019; SC-002/006/008. Tras T037/T019/T024/T029.
- [ ] T039 [US4] Completar pruebas de teclado/foco/diálogos de `apps/web/tests/e2e/polish-accessibility.spec.ts` y soporte `apps/web/tests/support/polish-accessibility.ts`: Tab/Shift+Tab/Enter/Escape, disclosure, retorno al disparador, texto/instrucciones y avisos sin anunciar todo el chat; ningún control inaccesible. FR-011/012; SC-005. Tras T037.
- [ ] T040 [US4] Medir contraste renderizado en `apps/web/tests/support/polish-accessibility.ts` y registrar `specs/006-pulido-aplicacion/evidence/contrast.md`: normal/error/foco y controles aplicables, mínimo 4,5:1 texto ordinario y 3:1 grande (18 pt o 14 pt negrita)/indicadores necesarios; no acreditar solo por tokens o capturas. FR-010/011/012; SC-004/005. Tras T039.
- [ ] T041 [US4] Ejecutar V006-08 para las 32 rutas/variantes en `apps/web/tests/e2e/polish-accessibility.spec.ts`: 360/768/1280 px y aumento real de texto 200%, nombres largos, contenido/acciones sin corte y scroll tabular solo local accesible; actualizar matriz de `verification.md` con resultados y excepciones justificadas. FR-007/010/011; SC-003/004/005. Tras T037/T019/T024/T029.
- [ ] T042 [US4] Verificar estructura accesible/labels/avisos y orden de lectura en `apps/web/tests/e2e/polish-accessibility.spec.ts`, registrando límites programáticos en `specs/006-pulido-aplicacion/evidence/accessibility.md`; inspección del árbol y DOM no se contabiliza como recorrido humano con lector real, que exige T051. FR-011/012/020; SC-005/008. Tras T039/T040/T041.
- [ ] T043 [US4] Ampliar `apps/web/tests/e2e/polish-navigation.spec.ts` y `polish-recovery.spec.ts` con V006-05/07: dos cuentas, cambio de rol, sesión loading/error, revocación/vencimiento, respuestas tardías de panel y dominios, cero datos/borradores/player/conexiones anteriores y cero POST/PUT extra por volver/recargar. FR-009/014/015/016/019; SC-001/006/008. Tras T038/T019/T024/T029.
- [ ] T044 [US4] Ejecutar suites nuevas de US4 y tipos/lint/build afectados, sin reintentos o skips para esconder fallos; registrar comandos/resultados saneados en `specs/006-pulido-aplicacion/evidence/us4-automated.md`. Cubrir V006-05–11, sin convertir dobles o emulación en evidencia externa/humana. FR-007/019/020; SC-003/004/005/006/008. Tras T042/T043.
- [ ] T045 [US4] Consolidar checkpoint de las familias y US4.1–7 en `specs/006-pulido-aplicacion/evidence/us4-checkpoint.md` y `verification.md`: qué está automatizado/probado/simulado o pendiente; lectura asistida real y personas siguen sin aprobar hasta sus ensayos. FR-007/019/020; SC-003/004/005/006/007/008. Tras T044.

## Fase 7 — Regresión, observación y aceptación (T046–T055)

Los ensayos que dependan de personas/herramientas no se inventan ni se marcan
por presupuesto de tiempo. Documentación/regresión independientes pueden avanzar;
la aceptación integral de 006 espera su evidencia obligatoria.

- [ ] T046 Integrar las suites de pulido y sus soportes de `apps/web/playwright.polish.config.ts` y `apps/web/tsconfig.polish.json` con el script `typecheck:polish` en `apps/web/package.json`, y añadir el grupo a `.github/workflows/v00-linux.yml`: conservar los 14 grupos E2E existentes, lint/arquitectura/tipos sin omitir nuevos archivos; solo configuración local, sin push ni Actions remoto por iniciativa del agente. FR-019/020; SC-008. Tras T045.
- [ ] T047 Ejecutar regresión completa lint/tipos (incluido `typecheck:polish`)/build/unitarias/arquitectura/PG/HTTP/Socket.IO y los 14 grupos E2E previos más pulido del `quickstart.md`; registrar versión/configuración/conteos/fallos/correcciones en `specs/006-pulido-aplicacion/evidence/automated.md`, sin sumar pasadas superpuestas o contar skips como aprobados. FR-015/016/019/020; SC-001/003/004/005/006/008. Tras T046.
- [ ] T048 Comprobar paridad de rutas/permisos/migraciones y estado financiero sintético antes/después mediante fixtures de `apps/web/tests/support/polish-fixture.ts`, con resultados en `specs/006-pulido-aplicacion/evidence/parity.md`: sin consultas/endpoints/permisos nuevos o cambios de vigencia/cupos/dinero; registrar cualquier discrepancia real, sin inferir integridad desde una captura. FR-005/014/015/017/018/019; SC-002/008. Tras T047.
- [ ] T049 [P] Preparar `specs/006-pulido-aplicacion/evidence/human-acceptance.md`: consentimiento nuevo, roles A06/D06/R06, recorrido de cada rol de panel a destino y vuelta, resultado/ayuda/dificultad/dispositivo/modalidad, una persona con varios roles declarada, sin nombres/credenciales/grabaciones por defecto. Preparación no ejecuta ni acepta el ensayo. FR-020; SC-007/008. Tras T045.
- [ ] T050 Ejecutar los recorridos consentidos de los tres roles de T049 y registrar observación real por paso en `specs/006-pulido-aplicacion/evidence/human-acceptance.md`, revisada con responsable: éxito/con ayuda/no logrado/no observado, dispositivos y modalidades; sin reutilizar consentimiento 005, sin sustituirlos por E2E o dar éxito global a pasos no comunicados. FR-020; SC-007/008. Tras T048/T049 y participantes/consentimiento disponibles.
- [ ] T051 Ejecutar recorrido real con lector de pantalla y teclado de controles/avisos representativos de todas las familias en `specs/006-pulido-aplicacion/evidence/accessibility.md`: registrar herramienta/versión/SO/modalidad, barreras/ayuda y correcciones, consentimiento si participa una persona. Árbol accesible, vídeo o viewport emulado no sustituyen esta lectura; faltando medio, conservar pendiente. FR-011/012/020; SC-005/007/008. Tras T048/T049 y herramienta/observador disponibles.
- [ ] T052 Reconciliar la matriz de `specs/006-pulido-aplicacion/verification.md` con las evidencias de cada requisito/criterio/escenario/ruta/familia y V006-01–12, distinguiendo automática/humana/lector/no observado. Puede registrar T050/T051 pendientes, sin aceptarlos ni omitirlos para cerrar. FR-007/019/020; SC-001–008. Tras T048.
- [ ] T053 Sincronizar `specs/006-pulido-aplicacion/spec.md`, `plan.md`, `quickstart.md` y `docs/planificacion/hoja-ruta-005-007.md`: avance real, límites y brechas, 005 sin aceptación integral, YouTube final aplazado, 007 separado, Cloudflare fuera y sin capacidad/costo/SLA demostrados. No reescribir specs cerrados o dar por implementadas funciones derivadas. FR-017/018/020; SC-008. Tras T052.
- [ ] T054 Redactar revisión preliminar de aceptación en `specs/006-pulido-aplicacion/evidence/final-acceptance.md`: los 20 FR/ocho SC/20 escenarios/32 rutas, pruebas y límites, incidencias y modalidades no observadas; entregar con brechas si faltan T050/T051 sin llamar completo al 006. FR-019/020; SC-001–008. Tras T053.
- [ ] T055 Cerrar aceptación de 006 en `specs/006-pulido-aplicacion/evidence/final-acceptance.md` únicamente con T047/T048/T050/T051 y todas las condiciones obligatorias verificadas; comprobar cobertura y cero fallos introducidos sin resolver. Preservar modalidades no observadas permitidas y pendientes externos de 005/007, sin declarar MVP integral o aprobar operación pública. FR-001–020; SC-001–008. Tras T050/T051/T054.

## Dependencias y paralelismo

```text
T001 → {T002,T003}
T003 → {T004,T005,T006→T007}
T004→T008; T007→T009; {T005,T008,T009}→T010
{T002,T006}→T011; {T010,T011}→T012
T012 → US1 T013–T019 | US2 T020–T024 | US3 T025–T029
T012 → T030 → {T031,T032,T033,T034,T035,T036} → T037
{T037,US1,US2,US3} → T038–T045 → T046–T048
T045 → T049; {T048,T049,medios disponibles} → {T050,T051}
T048 → T052→T053→T054; {T050,T051,T054}→T055
```

Las dependencias «Tras» de cada línea son la autoridad; el dibujo resume pasos.
T001–T003 preparación; T004–T012 base; US1 siete tareas, US2 cinco, US3 cinco,
US4 dieciséis; diez tareas finales. Las historias comparten base técnica pero
no necesitan datos o negocio de otra historia para su prueba independiente.

Ejemplos seguros: T004/T005 después de T003; T013/T014 después de T012;
T015/T016 después de sus pruebas; T031–T036 después de T030 con archivos distintos.
T049 puede preparar documentación mientras avanzan T046–T048.

No paralelizar escrituras de `App.tsx`, `navigation.ts`, `dashboard-sources.ts`,
`polish-panels.spec.ts`, `verification.md` o CSS/tokens compartidos. T031 toca
App.tsx: serializarlo con integraciones de paneles aunque otras familias sí puedan
avanzar en paralelo. Si se altera esta partición, retirar [P] de los implicados.
Ejecuciones de harness comparten recursos: no lanzar suites concurrentes sin
aislamiento/capacidad comprobados. [P] no autoriza subagentes o entornos nuevos
por sí mismo; solo expresa independencia de trabajo.

## Entrega incremental

Primer incremento técnico: T001–T012 y US1 T013–T019, validable sin video externo.
Continuar US2/US3 y familias existentes, con pruebas por bloque y registro del
resultado real. No completar 006 por terminar solo los paneles. Actualizar el
checkbox únicamente al lograr su tarea; pasos humanos y cierre conservan [ ]
si faltan datos/consentimiento/herramienta. No contratar/desplegar ni iniciar 007.

El [índice](evidence/tasks-coverage.json) asocia IDs, no acredita ejecución o
porcentaje de producto aceptado. El análisis posterior es de solo lectura y no
aplica correcciones silenciosas a estos artefactos.
