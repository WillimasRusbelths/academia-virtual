# 006 — Revisión de paneles y pantallas antes de fijar alcance

2026-11-23, America/Lima. Base local `172acc1`, sin cambios de producto desde
esa base. **Revisión de código/contratos y evidencia existente; no implementación
de 006 ni nueva ejecución de sus recorridos**. Revalida la
[revisión inicial de 2026-11-17](../../../docs/planificacion/revision-paneles-006.md),
que se conserva como histórica. [Alcance resultante](../spec.md).

El responsable autorizó crear 006 y aplazó el ensayo YouTube hasta la validación
final. 005 no se acepta por ese aplazamiento: conserva T039/T040/T081/T082/T083/T086.
Las brechas externas no impiden organizar los recursos propios ya probados.

## Método y criterio de corte

- **ORGANIZAR**: dato, permiso y operación existen; incluir presentación/enlace
  con regresión de su autorización y estados. No asumir que un enlace ya es un panel.
- **CONSULTA PEQUEÑA EVALUADA**: documentar datos/regla/permisos disponibles y
  decidir expresamente; si se incluye después, requiere tarea y prueba propias.
- **BRECHA**: falta función, permiso o semántica; derivar al dominio indicado y
  omitir su tarjeta/acción. No bloquea otra parte que ya tenga datos autorizados.

Se inspeccionaron composición de rutas, pantallas, proyecciones de lectura,
matriz de permisos y fuentes de prueba. El
[informe T085](../../005-clases-chat/evidence/final-acceptance.md) y la
[regresión T076](../../005-clases-chat/evidence/automated.md) sustentan el estado
histórico de funciones reales. Su existencia no acredita paneles nuevos, pulido,
accesibilidad completa, emisión real, capacidad o despliegue.

## Alumno

| Necesidad / datos necesarios | Permiso y operación actuales | Contraste y evidencia | Decisión 006 |
| --- | --- | --- | --- |
| Identidad, rol, perfil y salida | `profile:read`; perfil y logout actuales | Inicio muestra nombre/rol y enlaces, sin panel de estudios; [HomePage](../../../apps/web/src/features/profile/home-page.tsx), [perfil E2E](../../../apps/web/tests/e2e/profile.spec.ts) | ORGANIZAR, conservando retiro de datos y fallo de logout |
| Cursos/grupos propios, estado y vigencia | `enrollment:read-own`; listado/detalle de matrículas con curso/grupo, período, horario, confirmedAt/validUntil y estado | [Consultas](../../../apps/api/src/modules/enrollment/application/queries.ts), [vista](../../../apps/web/src/features/enrollment/enrollments-page.tsx), [navegación E2E](../../../apps/web/tests/e2e/enrollment-navigation-maintenance.spec.ts) | ORGANIZAR vista parcial y enlace Ver todas; no unir derechos de grupos/períodos distintos |
| Reserva y órdenes/plazo/pago permitido | `enrollment:reserve-own`, `pay-own`, `read-own`; oferta/reserva y órdenes | [Rutas](../../../apps/web/src/app/enrollment-routes.tsx), [E2E reserva](../../../apps/web/tests/e2e/enrollment-reservation.spec.ts), [E2E pagos](../../../apps/web/tests/e2e/enrollment-payments.spec.ts) | ORGANIZAR accesos y estado real; no confirmar cobro ni matrícula desde el panel |
| Materiales publicados de matrícula vigente | `materials:read-enrolled`; grupos/listado/descarga existentes | [Rutas por audiencia](../../../apps/web/src/app/materials-routes.tsx), [E2E alumno](../../../apps/web/tests/e2e/materials-student.spec.ts); Inicio todavía no enlaza Materiales directamente | ORGANIZAR acceso, sin confundir autorización de ruta con matrícula vigente |
| Sesiones y chat del grupo | `classes:participate-enrolled`; grupos/sesiones/detalle, lectura/envío autorizados | [Rutas clases](../../../apps/web/src/app/classes-routes.tsx), [DTO](../../../apps/api/src/modules/classes/public/classes.ts), [E2E alumno](../../../apps/web/tests/e2e/classes-student.spec.ts), [chat](../../../apps/web/tests/e2e/classes-chat.spec.ts); implementados tras la revisión inicial | ORGANIZAR Mis clases/listado del grupo/aula; el panel no recupera chats de todos los grupos |
| Próxima clase con fecha/hora exacta | Sesiones actuales tienen estados/createdAt/startedAt; no fecha programada de inicio | [DTO de clase](../../../apps/api/src/modules/classes/public/classes.ts); horario de grupo no identifica una sesión futura | BRECHA de programación académica; si se requiere, spec funcional posterior de agenda/clases. Mostrar preparadas o en vivo al consultar grupo, sin prometer “próxima” |
| Totales de matrículas vigentes/históricas | Misma regla temporal original, sin resumen separado existente | [Lectura de matrículas](../../../apps/api/src/modules/enrollment/infrastructure/queries.ts): total del listado, estado calculado en decisión; no conteo global por estado | Q006-01 evaluada y EXCLUIDA; lista parcial y Ver todas cubren el recorrido |

## Docente

| Necesidad / datos necesarios | Permiso y operación actuales | Contraste y evidencia | Decisión 006 |
| --- | --- | --- | --- |
| Perfil, grupos/curso, horario y capacidad máxima | `profile:read`, `academic:read-own`; lista/detalle docente | [Vista docente](../../../apps/web/src/features/academic-offering/teaching-groups-page.tsx), [E2E docente](../../../apps/web/tests/e2e/academic-offering-teaching.spec.ts) | ORGANIZAR vista de grupos y acceso completo; capacidad máxima conserva su etiqueta |
| Gestión de materiales propios | `materials:manage-own`, asignación/habilitación actuales | [Enlaces de composición](../../../apps/web/src/app/App.tsx), [E2E gestión](../../../apps/web/tests/e2e/materials-management.spec.ts) | ORGANIZAR accesos; no dar acceso por ser creador anterior |
| Preparar/iniciar/finalizar clase y moderar | `classes:manage-own`; grupo actual, estado/revisión e intenciones; chat con matrícula/autoridad revalidadas | [Gestión](../../../apps/web/tests/e2e/classes-management.spec.ts), [moderación](../../../apps/web/tests/e2e/classes-moderation.spec.ts), [regresión 005](../../005-clases-chat/evidence/automated.md) | ORGANIZAR acceso real ya implementado; YouTube real conserva su pendiente |
| Padrón, ocupación y disponibilidad docente | No existe proyección docente de matrícula/ocupación ni permiso financiero docente | Vista docente indica «Ocupación y disponibilidad no calculadas»; [permisos](../../../apps/api/src/modules/authorization/domain/permissions.ts) no autorizan `enrollment:read-all` | BRECHA de ampliación académica de matrícula/oferta en spec funcional propio. No usar totales de chat, autores o capacidad como inscritos |
| Asistencia/calificaciones | No hay entidades/reglas/permisos en 001–005 | Fuera del alcance revisado; participantes de chat no constituyen asistencia | BRECHA de seguimiento académico posterior, sin tarjeta o destino falso en 006 |

## Administrador

| Necesidad / datos necesarios | Permiso y operación actuales | Contraste y evidencia | Decisión 006 |
| --- | --- | --- | --- |
| Cuentas: lista/detalle y gestión | `users:manage` | [Rutas](../../../apps/web/src/app/App.tsx), [E2E cuentas](../../../apps/web/tests/e2e/admin-users.spec.ts) | ORGANIZAR accesos/listas con protección por estado/rol |
| Cursos/grupos/publicación/asignación docente | `academic:manage`; reglas actuales de revisión/compromisos | [Rutas](../../../apps/web/src/app/App.tsx), [E2E mantenimiento](../../../apps/web/tests/e2e/academic-offering-maintenance.spec.ts) | ORGANIZAR, conservando restricciones y confirmaciones |
| Precios PEN, órdenes globales e incidencias | `enrollment:price-manage`, `read-all`, `incident-follow-up` | [Consultas](../../../apps/api/src/modules/enrollment/application/queries.ts), [rutas admin](../../../apps/web/src/app/enrollment-routes.tsx), [E2E](../../../apps/web/tests/e2e/enrollment-admin-ui.spec.ts) | ORGANIZAR seguimiento; no presentarlo como devolución/resolución económica |
| Materiales y clases/chat por grupo | `materials:manage-all`, `classes:manage-all`, estado/autoridad actuales | [Rutas materiales](../../../apps/web/src/app/materials-routes.tsx), [rutas clases](../../../apps/web/src/app/classes-routes.tsx), [E2E moderación](../../../apps/web/tests/e2e/classes-moderation-controls.spec.ts) | ORGANIZAR accesos operativos; no crear panel global de todos los chats |
| Cantidades de registros | Totales solo cuando el contrato del listado los devuelve, con su filtro/alcance | Listados paginados existentes; no resumen agregado nuevo | Q006-02 evaluada y EXCLUIDA; enlaces/listados bastan, no contador global nuevo |
| Ingresos, devoluciones y resolución económica | Faltan semántica/reglas o integración externa verificada para esas funciones | [Constitución](../../../.specify/memory/constitution.md), [pendientes heredados](../../../docs/decisiones-pendientes.md) | BRECHA de pagos/003 en spec funcional propio; 007 valida integración cuando exista, no la implementa por desplegar |

## Decisión sobre consultas pequeñas

| Candidata | Viabilidad bajo permisos existentes | Decisión y alternativa | Si se reconsidera |
| --- | --- | --- | --- |
| Q006-01: cantidades propias vigentes/históricas | Datos y regla temporal existen, pero falta consulta/contrato de resumen. No es correcto contar estados de una página | EXCLUIDA: innecesaria para acceder a cursos. Presentar vista parcial de matrículas y enlace completo | Actualizar alcance; tarea/contrato/prueba explícitos de vacío, varias páginas, límite exacto, titular ajeno, revocación y ausencia de escritura financiera |
| Q006-02: cantidades administrativas agregadas | Permisos de cada listado existen, no un permiso global nuevo. Totales por filtro pueden mostrarse desde su propio listado | EXCLUIDA: no justifica otra consulta para el panel inicial. Organizar accesos y conservar totales exactos existentes | Actualizar alcance; tarea y prueba explícitas de conjunto mayor que página, filtros, denegación alumno/docente, sesión revocada y significado de cada indicador |

No se incluye consulta nueva, permiso nuevo ni agregado global obligatorio. Una
necesidad posterior no se convierte en tarea de pulido por ser una tarjeta pequeña.
No recorrer todas las páginas/grupos para simular un resumen completo o una
agenda inexistente. La planificación debe mantener lectura acotada/paginada y
selección explícita de grupo para materiales/clases.

## Inventario transversal de pantallas existentes

Rutas extraídas de [App](../../../apps/web/src/app/App.tsx),
[matrícula](../../../apps/web/src/app/enrollment-routes.tsx),
[materiales](../../../apps/web/src/app/materials-routes.tsx) y
[clases](../../../apps/web/src/app/classes-routes.tsx). Un patrón con parámetros
cuenta como pantalla, no como todas las instancias de datos. La variante por rol
y estado se verifica adicionalmente.

| Familia | Pantallas/patrones incluidos | Roles y base de prueba a conservar |
| --- | --- | --- |
| Entrada pública | `/` | Visitante; navegación de acceso sin identidad inventada |
| Identidad | `/login`, `/registro`, `/verificar-correo`, `/establecer-contrasena`, `/recuperar`, `/restablecer` | Público/identidad según flujo; [login](../../../apps/web/tests/e2e/login.spec.ts), [registro](../../../apps/web/tests/e2e/registration.spec.ts), [recuperación](../../../apps/web/tests/e2e/password-reset-ui.spec.ts), [contraseña inicial](../../../apps/web/tests/e2e/initial-password-ui.spec.ts) |
| Inicio/perfil | `/inicio`, `/perfil` | Los tres roles; [perfil](../../../apps/web/tests/e2e/profile.spec.ts), nuevas pruebas de panel por preparar en 006 |
| Cuentas | `/admin/cuentas`, `/admin/cuentas/:id` | Admin; [cuentas](../../../apps/web/tests/e2e/admin-users-ui.spec.ts) |
| Oferta administrativa | `/admin/oferta`, `/admin/oferta/cursos/:id`, `/admin/oferta/grupos/:id` | Admin; [oferta](../../../apps/web/tests/e2e/academic-offering-publication-ui.spec.ts), [conflictos](../../../apps/web/tests/e2e/academic-offering-maintenance-conflicts.spec.ts) |
| Catálogo y grupo visible | `/oferta`, `/oferta/cursos/:id`, `/oferta/cursos/:courseId/grupos/:id` | Alumno/admin conforme a política actual; [catálogo](../../../apps/web/tests/e2e/academic-offering-catalog.spec.ts) |
| Grupos docentes | `/mis-grupos`, `/mis-grupos/:id` | Docente actual; [docencia](../../../apps/web/tests/e2e/academic-offering-teaching.spec.ts) |
| Reserva/órdenes/matrículas | `/reservar`, `/mis-ordenes`, `/mis-ordenes/:id`, `/mis-matriculas`, `/mis-matriculas/:id` | Alumno; [navegación](../../../apps/web/tests/e2e/enrollment-navigation-maintenance.spec.ts), [reserva](../../../apps/web/tests/e2e/enrollment-reservation.spec.ts) |
| Economía administrativa existente | `/admin/precios`, `/admin/compromisos`, `/admin/incidencias/:id` | Admin; [interfaz](../../../apps/web/tests/e2e/enrollment-admin-ui.spec.ts), sin nuevas reglas económicas |
| Materiales | `/materiales`, `/materiales/grupos/:groupId` | Variantes alumno/docente/admin; [acciones](../../../apps/web/tests/e2e/materials-actions.spec.ts), [alumno](../../../apps/web/tests/e2e/materials-student.spec.ts) |
| Clases/aula | `/clases`, `/clases/grupos/:groupId`, `/clases/sesiones/:classId` | Variantes alumno/gestor; [gestión](../../../apps/web/tests/e2e/classes-management.spec.ts), [alumno](../../../apps/web/tests/e2e/classes-student.spec.ts), [chat](../../../apps/web/tests/e2e/classes-chat.spec.ts), [video propio](../../../apps/web/tests/e2e/classes-video.spec.ts), [moderación](../../../apps/web/tests/e2e/classes-moderation.spec.ts) |
| Estados transversales | Acceso denegado, ruta desconocida, sesión consultándose/perdida, vacío/error y confirmaciones de las familias anteriores | [Protección de rutas](../../../apps/web/src/app/protected-route.tsx), [denegación](../../../apps/web/tests/e2e/denied-access.spec.ts), [accesibilidad previa](../../../apps/web/tests/e2e/accessibility.spec.ts) |

En cada familia revisar: navegación por rol, dirección directa/recarga/atrás,
jerarquía visual, controles, 360/768/1280 px, texto 200%, teclado/foco/lectura
asistida, carga/vacío/error/conflicto/confirmación/incertidumbre y acceso perdido
según aplique. Preservar intenciones, revisiones, fechas/importes y autorización.
La accesibilidad de las pantallas nuevas no se deduce del archivo previo.

## Brechas que no bloquean el resto

Programación de próximas sesiones y padrón/ocupación docente requieren ampliación
funcional académica; asistencia/notas requieren su propio incremento; ingresos/
devoluciones/resolución económica pertenecen a pagos/003. Sus responsables son
el responsable del producto y el dueño de cada dominio; aún no hay specs nuevos
aprobados para esas ampliaciones ni número asignado.

YouTube real y G-V005 siguen en 005/T039/T040/T081; custodia/recuperación externa
en T082/D13; carga en T083/D10 y validación combinada en 007. El acuerdo de
aplazamiento no los convierte en completados. La revisión académica si cambia
criterios conserva su propia condición. Esta pasada no altera ningún checkbox
de 001–005 ni afirma que 006 esté implementado o aceptado.
