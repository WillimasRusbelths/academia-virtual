# T073–T074 — Checkpoint de moderación (US4)

2026-11-21, America/Lima. **72/86 tareas completadas** (T001–T038 y T041–T074).
Fuente local `85614784f1090d6bdc00d309fcf37807afbacc8d`. [Resultados, fuentes y hashes](t073-t074-results.json).
Sin push, producción, compra de infraestructura o nuevas migraciones.

## Resultado y corrección

US4.1–US4.5, FR-016/017/020 y SC-005 quedan **probados en automatización propia**.
Se conserva el resto de la matriz y sus pendientes. Este checkpoint no acepta
integralmente el spec 005, la observación humana ni la reproducción de YouTube.

`classes-audit.spec.ts` añade 35 casos HTTP/PostgreSQL reales. Comprueba actor,
clase/grupo, operación, resultado y referencias exactas de recibo/auditoría/evento;
el instante de negocio conserva microsegundos y coincide con la decisión de BD.
Los campos almacenados son cerrados: referencias y digest opaco, sin cuerpo,
correo, credencial, título libre o referencia de video. El texto ocultado sigue
interno; ni replay SEND, historial, delta o vista del responsable lo recuperan.

Se detectó una brecha real: el guard rechazaba por rol a una cuenta ya verificada
antes de asignar `request.actor`, por lo que el canal privado la registraba como
anónima. `AuthorizationFailure` conserva ahora únicamente el UUID verificado de
esa denegación en un campo privado no serializable. `SessionLookup` lo aporta
tras resolver identidad; el filtro lo usa solo para el log privado. No se asigna
un actor autorizado a la petición, no se conceden permisos ni se renueva actividad.
Los errores públicos conservan su envelope y campos permitidos.

Sin identidad verificada (incluido CSRF previo a resolver sesión/ruta), se conserva
ANONYMOUS y no se inventa un actor. El requestId es generado por el servidor;
los headers aportados por el cliente no fijan la correlación. Los logs de rechazo
usan fecha del canal privado, actor conocido cuando existe, plantilla de ruta,
referencia permitida, acción, resultado y código seguro; no copian cuerpos o SQL.

Cada intención aceptada, incluso NO_CHANGE, tiene su recibo y auditoría atómicos.
Replay no añade filas. NO_CHANGE conserva la atribución del efecto original.
Los rechazos se registran en SecurityEvents por separado, sin crear un recibo
aceptado o reescribir una decisión APPLIED como REJECTED. Que ClassAuditResult
admita REJECTED no implica fabricar una fila de negocio para cada rechazo.

Fallar el INSERT de ledger/auditoría revierte efecto, secuencia, evento y recibo.
Si el canal privado falla al registrar un rechazo, el error público sigue siendo
el del rechazo y la decisión aplicada anterior permanece intacta. Se verifican
tanto una excepción del canal como un destino realmente no escribible; la
advertencia es genérica. No se incorpora una exportación de historial interno.

La primera pasada funcional fue 33/35: la atribución por rol estaba ausente y el
ensayo de referencia de video usaba revisión de clase en vez de la revisión propia
inicial 0. Se corrigen ambos puntos sin quitar aserciones. Un error de tipo auxiliar
de HIDE se corrigió antes de esa ejecución; no se cuenta como prueba funcional.
Tres unitarias nuevas verifican privacidad de la atribución, ausencia de identidad
inventada y conservación de los permisos/actividad de autorización.

## Matriz acumulada de US4

| Condición | Evidencia y alcance |
| --- | --- |
| Ocultación irreversible y proyección actual para todos los roles | T065/T066 y T069/T070: triple de ocultación, evento/recibo/auditoría; HIDE repetido, estado actual de replay y consulta, sin original. |
| Silencio/rehabilitación por clase, alumno vigente y todas sus conexiones | T067/T068 y MR72A: elegibilidad/matrícula revalidadas, dos conexiones de la misma cuenta, lectura/video propio permitidos, SEND nuevo denegado, rehabilitación explícita. GET autorizado no acredita reproducción externa. |
| Restricción no heredada | RS y MR72B: nueva clase del mismo grupo sin restricción; la anterior conserva su estado e historial; no cambia cuenta o matrícula. |
| Docente/admin responsables y denegaciones | 18 contratos HTTP de T063 ahora verdes, RS y MR72C: alumno, docente ajeno/anterior y responsable reasignado denegados; auditoría de acciones y rechazos conocida en T073. |
| Carreras y revisiones | 27 carreras T071 y 25 de chat: ambos órdenes con bloqueos observados; READ/replay ya autorizado puede estar en vuelo, nuevas decisiones tras HIDE omiten original; MUTE contra SEND y finalización/reasignación respetan el orden lógico. |
| Reconexión, aviso perdido y estado finalizado | T067/T068, MR72A/B y MC70B: ticket nuevo, delta y persistencia PostgreSQL; FINISHED conserva lectura/ocultación, no nuevos silencios o envíos. |
| Respuesta incierta/tardía e identidad | MC70B, MR72D/E y MU12: consulta sin segundo POST, borrador/cursores coherentes, tombstone dominante y generación retirada; cambio de cuenta con navegación completa en MR72D, controlador pendiente en MU12. |
| Teclado y dispositivos | MC70/MR72: 1280 px y 360 px emulado, Escape y retorno de foco, ciclo Tab/Shift+Tab y Enter. No observación humana ni móvil físico. |
| Atribución, privacidad y atomicidad | 35 casos T073: 12 acciones positivas docente/admin, 3 NO_CHANGE más ausencia virtual, cuerpos/referencias privados, 8 rechazos, 2 protecciones append-only, 6 fallos SQL y 2 fallos del canal privado. |

## Verificación actual y antecedentes

| Comprobación | Resultado |
| --- | --- |
| Generación Prisma, lint/build/tipos API y web | PASS |
| Unitarias API completas | 983/983 |
| Auditoría de clases nueva | 35/35 |
| Regresión de clases: moderación/stores/restricciones/carreras/sync/ledger | 166/166 |
| Auditorías compartidas de identidad, oferta, matrícula y materiales | 119/119 |
| Privacidad | 6/6, repetida tras ambas matrices; seis casos distintos |
| Unitarias web completas, incluidos contratos de moderación | 884/884 |
| E2E de moderación repetidos con la corrección de atribución | 14/14 |

Los 14 E2E son MC70 y MR72, escritorio/móvil, sin reintentos o casos omitidos.
Los otros 18 E2E de chat de T071/T072 siguen como antecedente, no repetidos aquí.
Se contrastan 34 fuentes de los checkpoints T063–T072, usando el hash más
reciente por archivo; cualquier diferencia debe pertenecer a este cambio y queda
registrada. Los informes completos se conservan privados; se publican conteos y
hashes, no cookies, tickets, correos, sesiones o muestras de datos de las cuentas.

No se suman ejecuciones superpuestas. La composición de rechazo compartida se
verifica además con 119 casos de auditoría de 001–004; esto no equivale a ejecutar
la regresión integral de esos specs, toda la suite E2E o GitHub Actions.

## Aceptación acotada y siguiente bloque

La matriz actual acredita **US4.1–US4.5, FR-016, FR-017, FR-020 y SC-005** para los
controles propios. FR-013/014/018/019 conservan evidencia parcial y su pendiente
transversal; no se amplían por asociación documental. SC-002/003/006/007/008,
G-V005, T039/T040, observación humana, restore, D10/D13 y capacidad/costo siguen
pendientes. Persistencia tras reconexión no sustituye el ensayo de restauración.

Las cuentas/participantes son sintéticos; API, PostgreSQL, HTTP y Socket.IO son
reales y los fallos de red están controlados. 15.000 cuentas registradas y 2.500
concurrentes siguen como metas no alcanzadas, sin inferir costo S/300 desde este
laboratorio. Cloudflare está fuera del MVP. No se inicia 006/007 ni se publica.

Sigue **T075–T076**: incorporar las suites/scripts/tipos de clases al CI y ejecutar
la regresión transversal local con Q01–Q16 aplicables, manteniendo los ensayos
externos como pendientes. Editar la configuración local de CI no ejecuta Actions.
