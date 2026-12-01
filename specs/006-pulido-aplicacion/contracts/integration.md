# 006 — Contrato de composición y reutilización de datos

2026-11-23. Contrato de diseño, sin endpoints nuevos ni cambios en permisos.
Rigen los contratos públicos existentes de 001–005; los tipos siguientes describen
proyecciones internas de presentación, no un nuevo servicio de agregación.

## Fronteras

- `app/dashboard-sources.ts` consume clientes ya validados de matrícula/oferta y
  adapta al puerto de `features/dashboard/types.ts`. Recibe señal/identidad del
  alcance actual; no importará infraestructura o entidades de backend.
- Dashboard importa solo su código y `shared`; no importa features de matrícula,
  oferta, materiales o clases. No necesita conectarse al chat ni obtener referencia
  YouTube para ofrecer enlaces. `app` genera href internos desde IDs validados.
- `shared/ui` no conoce SessionProvider, rutas, roles de negocio, clientes o
  controladores. Recibe navegación/identidad/acciones de presentación por props.
- No mover negocio a shared ni desactivar la regla de fronteras para resolver
  un import. La regla se conserva también para pruebas/configuraciones aplicables.

## Lecturas permitidas desde el inicio

Rutas bajo `/api/v1`; se invocan mediante los clientes actuales, no con fetch
paralelo que omita CSRF/cookies/validadores/política de errores.

| Rol/sección | Cliente y GET existente | Límite y proyección |
| --- | --- | --- |
| Alumno/matrículas | enrollment.enrollments → `/enrollment/enrollments?page=1&pageSize=5` | Una página, máximo cinco filas y total propio. Curso/grupo/estado/vigencia/enlaces |
| Alumno/órdenes | enrollment.orders → `/enrollment/orders?page=1&pageSize=5` | Una página, máximo cinco filas y total propio. Estado/plazo y enlace al detalle |
| Docente/grupos | academic.teachingGroups → `/teaching/groups?page=1&pageSize=5` | Una página, máximo cinco grupos/horarios/capacidad máxima |
| Administrador | Sin lectura de dominio del panel | Identidad y destinos autorizados; listados cargan al entrar a su pantalla |

Además de la hidratación de sesión ya existente, no se permiten llamadas desde
inicio a todos los grupos/clases, mensajes/delta/tickets, referencia de video,
binarios de materiales o todos los listados administrativos. No hay polling,
autopaginación ni precarga de páginas siguientes. La recuperación manual de una
sección repite solo su GET y puede producir otra solicitud claramente intencional.

Estos límites cuentan solicitudes y filas devueltas, no garantizan costo SQL
constante: la consulta de matrículas actual calcula su listado propio antes de
paginar. Ese comportamiento existente no se reescribe en este alcance; si las
mediciones de 007 lo requieren, registrar su optimización como cambio explícito.

## Autoridad y errores

Permisos reutilizados: `enrollment:read-own` para ambas lecturas de alumno y
`academic:read-own` para docente. Admin no obtiene permiso de alumno/docente por
tener enlaces globales. El perfil sigue la política actual de identidad.

El acceso real a materiales/clases revalida matrícula o responsable en servidor.
Una matrícula ENROLLED observada antes no autoriza el instante posterior de
descarga/chat/reproducción. No recalcular vigencia ni fechas originales en cliente.

`SessionProvider` conserva la autoridad sobre login/logout/refresh. Componer
clave de identidad+rol+generación, retirar panel cuando loading/error de sesión
impida confirmar autoridad y abortar su signal. Una respuesta que llega pese al
aborto se descarta también por generación; una feature no cancela globalmente
peticiones de otras pantallas para retirar su propia sección.

401 usa la retirada central existente; 403/404 retiran el alcance afectado sin
mostrar un recurso privado; 429/503 muestran mensajes locales y recuperación
manual según política actual. No incluir payload, SQL, direcciones de correo
ajenas, URL de proveedor o nombres privados en diagnóstico público.

## Escrituras y navegación

El panel no prepara ni ejecuta comandos financieros/académicos: todos los
botones de acceso son enlaces a destinos existentes. Logout y recuperación de
sesión conservan sus métodos actuales. Volver/recargar/abrir panel nunca inicia
una reserva, pago, descarga, publicación, mensaje, moderación o clase.

Se mantienen `ProtectedRoute`, `permitsRoute`, `isProtectedPath`, historial y
tratamiento especial de fragmentos de identidad. Los enlaces profundos mantienen
los patrones existentes del inventario; no convertir rutas públicas de tokens
en rutas protegidas ni restaurar fragmentos consumidos por autenticación.

## Pruebas de este contrato

Verificar clientes reales y permisos/resultado con API/PG; spy de solicitudes
para límites de lectura, sin reemplazar sus respuestas por mocks en la prueba
positiva. Dobles controlados únicamente para latencia/fallo/respuesta tardía,
manteniendo aparte la prueba con servidor real. Probar cero/más de cinco filas,
total real, mezcla de estados, dos alumnos, docente ajeno y pérdida de sesión.
Conservar las rutas protegidas y contratos previos sin ampliar sus inventarios.
