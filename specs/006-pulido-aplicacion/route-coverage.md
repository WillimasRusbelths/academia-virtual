# 006 — Inventario de rutas y cobertura por rol

2026-11-23, America/Lima. Continuación de `52ed047`. Fuente: `App.tsx`,
`router.tsx`, `enrollment-routes.tsx`, `materials-routes.tsx`, `classes-routes.tsx`
y `UserView`. Existen exactamente tres roles: STUDENT, TEACHER y ADMIN.
Público es una audiencia sin sesión, no otro rol. La modalidad MANAGER del
cliente de chat agrupa docente/admin; no constituye un cuarto rol de cuenta.

Índigo editorial abarca **todas** estas rutas y sus variantes, incluidos login
y recuperación. Los 32 patrones se conservan, sin ampliar permisos ni contratos.
Un marco común no acredita los estados, operaciones o accesibilidad de un destino.
Las pruebas y resultados de esta sesión se registran en
[session-coverage](evidence/session-coverage.md); la matriz de aceptación sigue
en [verification](verification.md).

T047 acredita la [regresión completa de 001–005 y pulido](evidence/automated.md),
con fallos originales y verificaciones posteriores declarados. T048 acredita
[paridad e integridad](evidence/parity.md). T049 acredita el
[protocolo humano preparado](evidence/human-acceptance.md);
T050/T051 completas por validación declarada con teclado/NVDA y guía previa;
T052–T055 completan la reconciliación y [aceptación local de 006](evidence/final-acceptance.md).
El relato agregado y las modalidades/variantes no acreditadas conservan sus límites.

| Ruta | Audiencia permitida | Recorrido / tarea de implementación | Validación |
| --- | --- | --- | --- |
| `/` | Pública | Entrada → acceder/registro; T031 | T030/T039/T041/T042 |
| `/login` | Pública | Credenciales → inicio por rol; T031/T056 | T038/T043/T047/T056 |
| `/registro` | Pública | Crear alumno → verificar correo; T031 | T038/T039/T047 |
| `/verificar-correo` | Pública | Token consumido/solicitar → login; T031 | T038/T043/T047 |
| `/establecer-contrasena` | Pública | Credencial provisional → contraseña propia; T031 | T038/T043/T047 |
| `/recuperar` | Pública | Solicitar recuperación → acceso; T031 | T038/T039/T047 |
| `/restablecer` | Pública | Token consumido → contraseña → login; T031 | T038/T043/T047 |
| `/inicio` | Alumno | Panel → reserva/órdenes/matrículas/recursos; T010/T013–T019/T056 | T018/T038/T043/T056 |
| `/inicio` | Docente | Panel → grupos/materiales/clases; T020–T024 | T023/T038/T043 |
| `/inicio` | Admin | Panel → operaciones administrativas; T025–T029 | T028/T038/T043 |
| `/perfil` | Los tres roles | Identidad actual → inicio/salida; T031 | T038/T043/T047 |
| `/reservar` | Alumno | Buscar con/sin cupos/resultados → previsualizar → consentir → solicitud → orden; T034/T056 | T038/T047/T056 |
| `/mis-ordenes` | Alumno | Solicitudes/órdenes → detalle; T034/T056 | T038/T047/T056 |
| `/mis-ordenes/:id` | Alumno titular | Orden original → pago/consulta segura → matrículas; T034/T056 | T038/T043/T047/T056 |
| `/mis-matriculas` | Alumno | Vigentes/históricas → detalle/recursos; T034/T056 | T018/T038/T047/T056 |
| `/mis-matriculas/:id` | Alumno titular | Matrícula → materiales/clases con vigencia actual; T034/T056 | T018/T043/T047/T056 |
| `/oferta` | Alumno y admin | Catálogo → curso; T033 | T030/T038/T047 |
| `/oferta/cursos/:id` | Alumno y admin | Curso → grupos; T033 | T030/T038/T047 |
| `/oferta/cursos/:courseId/grupos/:id` | Alumno y admin | Grupo → reserva solo alumno; T033 | T030/T038/T047 |
| `/mis-grupos` | Docente | Grupos asignados → detalle; T033 | T023/T038/T047 |
| `/mis-grupos/:id` | Docente actual | Detalle → materiales/clases; T033 | T023/T043/T047 |
| `/admin/cuentas` | Admin | Listar/crear → detalle; T032 | T028/T038/T047 |
| `/admin/cuentas/:id` | Admin | Detalle → habilitación/rol/acceso; T032 | T028/T038/T047 |
| `/admin/oferta` | Admin | Cursos → crear/detalle; T033 | T028/T038/T047 |
| `/admin/oferta/cursos/:id` | Admin | Revisar/publicar curso → grupos; T033 | T028/T038/T047 |
| `/admin/oferta/grupos/:id` | Admin | Revisar/asignar/publicar/retirar grupo → recursos; T033 | T028/T038/T047 |
| `/admin/precios` | Admin | Curso → revisar/cambiar precio; T034 | T028/T038/T047 |
| `/admin/compromisos` | Admin | Consultar compromisos → incidencia; T034 | T028/T038/T047 |
| `/admin/incidencias/:id` | Admin | Revisar/registrar seguimiento; T034 | T028/T038/T047 |
| `/materiales` | Alumno matriculado | Grupos propios → materiales; T035 | T038/T043/T047 |
| `/materiales/grupos/:groupId` | Alumno con matrícula vigente | Publicados → descarga autorizada; T035 | T038/T043/T047 |
| `/materiales` | Docente y admin | Grupos autorizados → gestión; T035 | T023/T028/T038/T047 |
| `/materiales/grupos/:groupId` | Docente actual o admin | Preparar/cargar/revisar/publicar/retirar; T035 | T038/T043/T047 |
| `/clases` | Alumno matriculado | Grupos propios → sesiones; T036 | T018/T038/T047 |
| `/clases/grupos/:groupId` | Alumno con matrícula vigente | Sesiones reales → aula; T036 | T018/T038/T047 |
| `/clases/sesiones/:classId` | Alumno con matrícula vigente | Aula → video/chat según estado; T036 | T038/T043/T047 |
| `/clases` | Docente y admin | Grupos autorizados → gestión; T036 | T023/T028/T047 |
| `/clases/grupos/:groupId` | Docente actual o admin | Preparar/listar sesiones → gestionar; T036 | T038/T043/T047 |
| `/clases/sesiones/:classId` | Docente actual o admin | Revisar/iniciar/finalizar/video/chat/moderar; T036 | T038/T043/T047 |
| Protegida sin permiso | Cualquier rol incompatible | Denegación → inicio permitido; T010/T037 | T028/T043/T057 |
| Desconocida | Pública y sesión | Explicar → entrada; T031/T037 | T030/T057 |

Cada fila también requiere T039–T042: teclado, foco, estructura accesible,
360/768/1280 px, texto al 200% y contraste aplicables. T050/T051 corresponden
a observación humana consentida y lector real; no se sustituyen por emulación.
Las tareas compartidas T005–T012 protegen alcance de sesión para los tres roles.

Avance acreditado de la continuación: base T001–T012, panel alumno heredado
T013–T019, paneles docente/admin T020–T029 y adaptación de familias T030–T037.
T039/T041 registran teclado y reflujo de las rutas positivas; T056 la prioridad
del alumno y T057 este inventario. [Tareas y pendientes](tasks.md). No se cierran
las validaciones exhaustivas restantes o la aceptación humana por compartir marco.
