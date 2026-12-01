# Matriz de verificación — 005

## Estado vigente — revisión T084/T085, 2026-11-22

**80/86 tareas registradas:** T001–T038, T041–T080 y T084–T085.
**Aceptación integral pendiente**: T039, T040, T081, T082, T083 y T086.
[Revisión preliminar de 23 FR, ocho SC y 24 escenarios](evidence/final-acceptance.md).
Gestión, chat y moderación propios implementados y probados con API/PG/Socket.IO
reales; reproductor probado con proveedor simulado. Regresión transversal T076,
upgrade/restore locales T077/T078 y recursos T079 aprobados. T080 realizado con
guía en Chrome/Windows 11; teclado, móvil y pasos sin desglose no acreditados.

YouTube/OBS real y G-V005, operación externa D13 y capacidad/rúbrica D10 siguen
pendientes. 15.000 cuentas y 2.500 usuarios concurrentes son metas no demostradas;
no se acredita costo total S/300. V04/V05 y constitución 2.0.0 conservan el ensayo
YouTube con enlace compartible y Cloudflare fuera de 005/006/007. Validación
académica pendiente si cambia criterios. No se inicia 006/007 ni se publica.
Los avances fechados que siguen son checkpoints históricos, no el estado actual.


2026-11-17. T003: **matriz preparada, ninguna aceptación funcional ejecutada**.
Preparación/dependencias T001–T004 se informan aparte; no completan FR/SC.
Fuente de requisitos: [spec](spec.md), constitución 2.0.0, V01–V05.
El [índice de tareas](evidence/tasks-coverage.json) es asociación documental,
no cobertura de código, pruebas aprobadas o capacidad alcanzada.

Avance T005–T007: DTOs/puertos y persistencia implementados. [Evidencia](evidence/t005-t007.md)
separa el rojo previo a 0010, 30 casos SQL iniciales, regresión de 809 unitarias y
3.182 pruebas de integración, y el ajuste posterior NO_CHANGE con 44 pruebas enfocadas
de schema/migraciones (33 de clases) aprobadas. SQL/upgrade son parciales de Q01/Q02/
Q06/Q09/Q10/Q14/Q15/Q16; no completan permisos, servicios, carreras HTTP o restore.
Las 24 filas de aceptación y los FR/SC conservan su estado pendiente.

Avance T008–T009: fixtures aisladas verificadas y suite de autoridad escrita.
[Evidencia](evidence/t008-t009.md) distingue las comprobaciones de datos de ensayo
de los casos que entonces carecían de coordinador/composición real. Ninguna fila
de permisos/carreras o FR/SC se aprueba por escribir esas pruebas.

Avance T010–T013: matriz cerrada de permisos, sesiones PostgreSQL y participantes
de oferta/matrícula/autores verificados de forma aislada. [Evidencia](evidence/t010-t013.md).
La vigencia del participante usa el token del titular de la transacción de ensayo;
no sustituye la matriz del coordinador, verificada después en T014–T017. Autores
solo proyecta referencias autorizadas, sin roster o endpoint global nuevo.
Las 24 filas de aceptación y sus FR/SC no se completan por este bloque.

Avance T014–T017: coordinador, ledger, errores, video no configurado y composición
verificados; [evidencia](evidence/t014-t017.md). T009 aprueba 40 casos reales y los
ensayos nuevos cubren NO_CHANGE/replay, rollback/COMMIT incierto simulado y sesión
pasiva. Q03/Q04/Q14 tienen comprobaciones fundacionales; HTTP/chat, sus operaciones,
sockets/UI y recorridos por historia aún faltan. Las 24 aceptaciones y FR/SC
conservan PENDIENTE; no se elevan por una regresión técnica aprobada.

Avance T018–T019: [99 pruebas de dominio/HTTP escritas](evidence/t018-t019.md).
Los 44 casos de dominio carecen de funciones T020 y los 55 HTTP se detienen en
la comprobación positiva de rutas T023. Son dependencias pendientes, sin imports
rotos ni skips; no prueban aún rechazo funcional, permisos o replay HTTP.
Los fundamentos anteriores mantienen su regresión; las 24 aceptaciones y FR/SC
conservan PENDIENTE. Siguiente implementación: T020–T023.

Avance T020–T023: [gestión manual de clases en API verificada](evidence/t020-t023.md).
Las 44 pruebas puras y 55 HTTP preparadas en T018–T019 ya pasan contra funciones
y handlers reales. Ocho casos nuevos verifican persistencia, rollback, dos
gestores concurrentes y recuperación de un CREATE cuyo COMMIT confirmó pero cuya
respuesta se pierde artificialmente. Inventario cerrado de seis rutas aprobado.
La regresión global pasó 3350/3356; los seis fallos de aislamiento de logs se
corrigieron en la fixture HTTP nueva y su reejecución posterior a clases pasó
6/6, con 134/134 casos de clases y 887/887 unitarias. No se repitió la pasada
global tras ese cambio exclusivo de fixture. No sustituye E2E, carreras T028
o US1 completa. Las 24 aceptaciones y FR/SC conservan PENDIENTE. Sigue T030–T031
como soporte de lectura antes de T024–T026.

Avance T030–T031: [lecturas autorizadas de grupos y clases](evidence/t030-t031.md).
Matriz PG/HTTP con límites originales ±1 μs, permisos por rol, revocación, oferta
retirada/reasignación, grupos cancelados, paginación y DTO mínimo. Video sigue
deshabilitado y su GET es pasivo. Pasan 887 unitarias, 299 integraciones
seleccionadas y 6 de redacción de secretos después de clases. No es una
pasada global, CI de GitHub, E2E web o reproducción real. Las 24 aceptaciones
y FR/SC conservan PENDIENTE. Sigue T024–T026.

Avance T024–T026: [gestión web por rol](evidence/t024-t026.md). Cliente cerrado,
formularios, confirmación de transiciones, comparación de conflictos y consulta
manual de resultados inciertos. Pasan **664 pruebas unitarias web** (50 nuevas)
y **3 escenarios Chromium con API simulada**, a 360/1280 px, con foco y reflow.
No acredita E2E con API real, carreras T028, observación humana o reproducción.
Las 24 aceptaciones y FR/SC conservan PENDIENTE. Sigue T027–T029.

Avance T027–T029: [checkpoint de gestión](evidence/us1-checkpoint.md), código
local `d6f0ad31c574a17eb43df4b582a4dca03096f88e`. Pasan **18 E2E reales** a 360/1280 px, **9 carreras**
con bloqueos observados (incluidas en **308 integraciones seleccionadas**),
**887 unitarias API**, **664 web** y **6 pruebas de privacidad**.
Se acreditan US1.1–3/5/6, FR-001–FR-003 y SC-001 con la fuente/resultados enlazados.
US1.4 mantiene pendiente chat/video; US1 global no se declara completa.
SC-007 y observación humana siguen pendientes. Sin push ni ejecución de Actions.
Avance T032–T033: [consulta del alumno y video deshabilitado](evidence/us2-access.md).
Pasan **32 E2E reales** (18 de gestión y 14 del alumno) a 360/1280 px,
**690 unitarias web**, **887 API**, **323 integraciones seleccionadas**
y **6 de privacidad**. US2.1 acredita consulta sin reproducción; el resto de US2,
FR/SC de video y **SC-003** conservan PENDIENTE. No hay ensayo YouTube ni
observación humana. Sin push.

Avance T034–T035 (2026-11-19): [alcance y contrato revisados](evidence/t034-t035.md).
Aprobación V05 y principio VIII exacto verificados; referencia/NO_CHANGE/replay,
permisos históricos, CSP/referrer y retirada del player precisados. Solo revisión
documental: sin nuevas pruebas de producto ni filas FR/SC aprobadas. G-V005,
SC-003/007 y profesor si afecta evaluación siguen pendientes. Avance de ese bloque: 35/86.

Avance T036 (2026-11-19): [68 pruebas de API y 42 de player escritas](evidence/t036.md),
rojo esperado por T037/T038 pendientes; no acredita esas funciones. Web conserva
690 aprobadas; pasan 887 unitarias API, 155 integraciones seleccionadas y 6 de
privacidad. El protocolo del ensayo está preparado, no ejecutado. Avance 36/86;
ningún FR/SC adicional aprobado y sin CI verde. Este checkpoint se conserva.

Avance T037–T038 (2026-11-19): [referencia y reproductor implementados](evidence/t037-t038.md), 38/86. Pruebas locales: 895 unitarias API, 73 HTTP de video, 155 de regresión API, seis de privacidad, 767 unitarias web y 42 E2E escritorio/móvil. API y PG reales; proveedor de video simulado. Se verifican revisión independiente, replay, rollback, concurrencia, permisos, sondeo pasivo, CSP/referrer, retirada y callbacks tardíos. El ensayo real, G-V005, T039/T040 y SC-003/007 conservan sus pendientes; no es CI ni evidencia de reproducción externa real.

Avance T041–T042 (2026-11-20): [pruebas previas de chat](evidence/t041-t042.md), 40/86 (T001–T038 y T041–T042). Dominio: 36 fallos esperados por funciones ausentes; HTTP: 45 fallos esperados en la puerta positiva GET messages. No se alcanzan las negativas funcionales ni la comprobación de efectos. Lint/build/tipos pasan; las 895 unitarias previas, 63 regresiones seleccionadas y 6 de privacidad pasan. No se declara chat implementado, CI verde ni nuevos FR/SC aceptados. T039/T040 conservan su pendiente externo por confirmación del responsable; sigue T043/T044.

Avance T043–T044 (2026-11-20): [contratos previos de sincronización y sockets](evidence/t043-t044.md), 42/86 (T001–T038 y T041–T044). Nuevos: 42 de snapshot/delta y 27 de Socket.IO, en rojo esperado por puertas HTTP ausentes. No se observa admisión, heartbeat, cierre de socket o sincronización funcional. Se conservan los 36 fallos puros y 45 HTTP de T041/T042. Lint/build/tipos pasan; 895 unitarias previas, 63 regresiones seleccionadas y 6 de privacidad pasan. Sin CI verde ni FR/SC adicionales aceptados; siguen T045/T046.

Avance T045–T046 (2026-11-20): [reglas y SEND scoped](evidence/t045-t046.md), 44/86. Pasan 931 unitarias (incluidas las 36 de T041), 16 casos finales PostgreSQL SEND, 115 del checkpoint de store/autoridad/carreras (incluye 15 SEND anteriores; no sumar solapados), 63 de gestión/ledger y 6 de privacidad. Lint/build/tipos pasan. Persistencia parcial de FR-010–FR-014/018/020, sin completar sus filas: faltan HTTP, consultas y transporte. Los 114 contratos de T042–T044 continúan con rojo esperado en puertas ausentes. T039/T040 pendientes externos; sigue T047/T048.

Avance T047–T048 (2026-11-20): [chat HTTP y sincronización](evidence/t047-t048.md), 46/86. Pasan 931 unitarias, 45 HTTP de chat y 47 de sync (42 previas +5 nuevas), 63 gestión/ledger, 127 ampliadas y 6 de privacidad; lint/build/tipos PASS. Las 87 pruebas HTTP/sync antes rojas ya pasan; cinco adicionales comprueban autor/restricción/video actuales y orden numérico al paginar. No se aceptan FR/SC globales todavía: faltan cliente/UI, transporte y aceptación. Los 27 contratos de socket siguen en su puerta positiva ausente, sin admisión observada. Siguiente T049/T050; T039/T040 pendientes externos.

Avance T049–T050 (2026-11-20): [cliente y chat web manual](evidence/t049-t050.md), 48/86. Pasan 808 unitarias web (41 nuevas), 931 unitarias API, 50 E2E reales (42 regresiones +8 de chat en escritorio/móvil), 6 de privacidad y lint/build/tipos. Envío alumno/docente, texto inerte, commit real con respuesta perdida/lookup sin otro POST, historial/foco, FINISHED y revocación verificados. HIDE se introduce como hecho de fixture; no prueba comandos/UI de moderación. No hay chat automático, socket, carga, CI verde o nuevos FR/SC globales aceptados. Siguen T051/T052. T039/T040 pendientes externos.

## Estados y evidencia

Cada fila empieza PENDIENTE. Cambiar a PROBADO solo con commit, configuración
saneada, comando/protocolo, resultado esperado/observado y enlace a evidencia.
SIMULADO identifica dobles; NO OBSERVADO identifica modalidades/personas ausentes.
FALLO o BLOQUEADO conservan el requisito pendiente. No registrar secretos,
nombres/correos, contenido privado o IDs de video de terceros en la evidencia.

## Escenarios completos

Las filas reproducen las condiciones del spec sin sustituirlas por una prueba feliz.
Permisos, carreras, repetición y estado persistido son parte de cada verificación.

| ID | Condición / acción / resultado exigido | Tareas de ejecución | Estado |
| --- | --- | --- | --- |
| US1.1 | **Given** docente habilitado asignado y grupo no cancelado, **When** prepara una sesión con título válido, **Then** queda preparada para ese único grupo, sin emisión ni chat abierto por el hecho de crearla. | T018–T029 | [PROBADO](evidence/us1-checkpoint.md) |
| US1.2 | **Given** sesión preparada y responsable con permiso actual, **When** confirma iniciar, **Then** queda en curso si no existe otra en curso en el mismo grupo; se distinguen estado de clase y disponibilidad real de la transmisión. | T018–T029 | [PROBADO](evidence/us1-checkpoint.md) |
| US1.3 | **Given** dos sesiones preparadas del mismo grupo, **When** se inician a la vez, **Then** solo una queda en curso y la otra informa un conflicto recuperable. | T018–T029 | [PROBADO](evidence/us1-checkpoint.md) |
| US1.4 | **Given** sesión en curso, **When** el responsable confirma finalizar, **Then** queda finalizada, deja de admitir mensajes y nuevas solicitudes de reproducción; no se puede reiniciar la misma sesión como una clase nueva. | T018–T029, T037–T038, T061, T076 | [PROBADO — controles propios consolidados](evidence/final-acceptance.md); no detención externa |
| US1.5 | **Given** docente ajeno, sin habilitación, anterior o visitante/alumno, **When** intenta preparar, modificar, iniciar, finalizar o cancelar, **Then** se deniega sin cambios ni exposición de información de gestión. | T018–T029 | [PROBADO](evidence/us1-checkpoint.md) |
| US1.6 | **Given** respuesta perdida o revisión anterior de una sesión, **When** se repite la misma acción o se intenta sobrescribir, **Then** se recupera el resultado único o se informa conflicto, sin duplicar sesiones ni revertir cambios posteriores. | T018–T029 | [PROBADO](evidence/us1-checkpoint.md) |
| US2.1 | **Given** alumno con matrícula vigente, **When** consulta su grupo, **Then** ve sesiones autorizadas preparadas/en curso/finalizadas; preparadas no reproducen y finalizadas no ofrecen grabación. | T030–T040 y T081 | [PROBADO — consulta sin reproducción](evidence/us2-access.md) |
| US2.2 | **Given** LIVE con referencia configurada y permiso, **When** inicia reproducción, **Then** reproduce YouTube realmente, distingue espera/error/estado y conoce el límite del enlace compartible. | T030–T040 y T081 | PENDIENTE |
| US2.3 | **Given** visitante/sin matrícula/otro grupo, **When** solicita datos o referencia desde Academia, **Then** se deniega; una referencia YouTube ya compartida se ensaya aparte sin prometer denegación por parte del proveedor. | T030–T040 y T081 | PENDIENTE |
| US2.4 | **Given** fin original de matrícula, **When** consulta en ese instante o después, **Then** API/chat/reconexión/referencia nueva se deniegan; la UI retira el player al detectar pérdida. No se acredita revocar el enlace YouTube conocido. | T030–T040 y T081 | PENDIENTE |
| US2.5 | **Given** oferta retirada o cambio docente, **When** mantiene matrícula vigente, **Then** conserva su derecho; la gestión de referencia exige responsable actual. Continuación/revocación de la emisión YouTube se opera y registra manualmente. | T030–T040 y T081 | PENDIENTE |
| US2.6 | **Given** cierre/revocación/deshabilitación, **When** había aula/conexión abierta, **Then** se deniegan entregas propias nuevas y se descartan respuestas y player de la sesión anterior; reproducción externa no se presenta como controlada. | T030–T040 y T081 | PENDIENTE |
| US2.7 | **Given** finalización de clase, **When** pide nueva referencia desde Academia, **Then** se deniega y el player se retira al detectar el cierre; el responsable detiene YouTube manualmente y registra resultado, sin prometer revocar el enlace. | T030–T040 y T081 | PENDIENTE |
| US3.1 | **Given** clase en curso y participantes autorizados, **When** uno envía texto válido, **Then** se confirma una sola vez y los demás autorizados de esa clase pueden leerlo con autor visible, rol y orden confirmado. | T041–T062 | [PROBADO](evidence/us3-checkpoint.md) |
| US3.2 | **Given** referencia de otra clase o matrícula vencida, **When** se intenta conectar, enviar, consultar historial o reconectar, **Then** se deniega sin mensajes ajenos; una conexión ya abierta no mantiene permisos caducados. | T041–T062 | [PROBADO](evidence/us3-checkpoint.md) |
| US3.3 | **Given** confirmación perdida, **When** se reenvía la misma intención de mensaje, **Then** se recupera el resultado sin duplicarlo; el mismo identificador con otro contenido se rechaza como conflicto. | T041–T062 | [PROBADO](evidence/us3-checkpoint.md) |
| US3.4 | **Given** desconexión entre mensajes, **When** se reconecta con permiso vigente, **Then** se recuperan confirmados en orden, sin omisiones silenciosas ni duplicados; no se reenvían automáticamente borradores o mensajes de una sesión anterior. | T041–T062 | [PROBADO](evidence/us3-checkpoint.md) |
| US3.5 | **Given** clase finalizada y matrícula todavía vigente, **When** el alumno abre su chat, **Then** lee historial confirmado y no puede enviar mensajes nuevos. | T041–T062 | [PROBADO](evidence/us3-checkpoint.md) |
| US3.6 | **Given** texto vacío, excesivo, solo espacios o exceso de frecuencia, **When** se intenta enviar, **Then** se rechaza con mensaje comprensible, sin confirmar ni distribuirlo y permitiendo corregir o esperar según corresponda. | T041–T062 | [PROBADO](evidence/us3-checkpoint.md) |
| US4.1 | **Given** mensaje confirmado, **When** un responsable autorizado lo oculta, **Then** los participantes reciben un indicador de mensaje ocultado sin su texto; el cambio también se refleja en posteriores consultas y reconexiones. | T063–T074 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |
| US4.2 | **Given** alumno participante, **When** se lo silencia, **Then** se rechazan sus mensajes nuevos desde cualquiera de sus conexiones a esa clase, pero conserva lectura y video si sigue autorizado; se le explica el motivo funcional. | T063–T074 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |
| US4.3 | **Given** alumno silenciado, **When** el responsable revierte el silenciamiento, **Then** puede volver a enviar si la clase está en curso y su permiso sigue vigente. | T063–T074 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |
| US4.4 | **Given** silenciamiento en una clase, **When** el alumno entra en otra clase autorizada, **Then** no se hereda la restricción ni se altera su matrícula. | T063–T074 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |
| US4.5 | **Given** alumno, docente ajeno o responsable anterior, **When** intenta moderar, **Then** se deniega; las acciones válidas conservan actor, fecha y resultado único. | T063–T074 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |

## Casos técnicos Q01–Q16

Se conserva el catálogo de [quickstart](quickstart.md). La ejecución local de Q01–Q16
se documenta en [T076](evidence/automated.md), ampliada por T077–T079. Q16 usa proveedor
simulado; Q12 no acredita carga prolongada; Q15 no cierra D13. Cruzar cada caso
con las combinaciones de autoridad y sus límites, sin tratarlos todos como pendientes.

| Caso | Preparación y acción | Resultado exigido / trazabilidad |
| --- | --- | --- |
| Q01 | Preparar/editar e iniciar dos sesiones del mismo grupo a la vez, con barrera | Una LIVE, otra conflicto; grupo/creador inmutables. US1.1–3/6, FR-001–004/013/018, SC-001 |
| Q02 | Finalizar/cancelar, repetir tras timeout y reiniciar API | Terminales no reabren ni inician señal; mismo comando único. US1.4/6, FR-003/004/013, SC-001 |
| Q03 | Visitante, admin, docente propio/ajeno/anterior/deshabilitado y alumno propio/ajeno | Matriz permitida/denegada en listas, referencia directa, commands/tickets/sockets/moderación. US1.5, US2.1/3/5/6, US3.2, US4.5; FR-002/005–007/019, SC-002 |
| Q04 | Derecho original a fin−1 μs, fin y fin+1 μs; sesión revocada con aula abierta | Nuevas decisiones exactas permitidas/denegadas; sin cache que extienda acceso. US2.4/6, US3.2/5, FR-006/007/015, SC-002 |
| Q05 | Enviar texto válido/XSS inerte/Unicode/solo espacios/exceso; 10+1 y límite t−10s | Confirmar válido solo tras commit; rechazar inválido/undécimo; ventana móvil, conexiones/reinicio compartidos. US3.1/6, FR-010–012, SC-004 |
| Q06 | Perder respuesta/repetir mismo ID y cambiar contenido; COMMIT ambiguo con barrera | Un mensaje/evento/receipt; conflicto distinto digest; no nueva intención automática. US3.3, US1.6, FR-012/013, SC-001/004 |
| Q07 | Desconectar entre mensajes/moderaciones, perder aviso y paginar delta/historial | Orden, deduplicación y cambios completos, incluido HIDE sin SEND posterior; no saltar cursor. US3.4, FR-014, SC-004/005 |
| Q08 | Finalizar contra envío nuevo y replay confirmado anterior | Orden autoritativo; nuevos rechazados, anterior consultable vigente sin reemisión; solo lectura. US3.5, FR-013/015/018, SC-005 |
| Q09 | Ocultar mientras hay lectura/replay en vuelo; consultar SEND viejo y como moderador | Tombstone sin text; respuesta anterior no restaura ocultado ya observado; nuevas consultas sin original. US4.1, FR-016/019, SC-005 |
| Q10 | Silenciar con dos conexiones; competir con envío; rehabilitar/otra clase | Rechazo solo de envíos nuevos de esa clase; lectura intacta, no silencio global. US4.2–5, FR-017/018, SC-005 |
| Q11 | Ticket usado dos veces/cuenta distinta/expirado/origen ajeno; replay de sala | Denegar, sin datos/renovación por heartbeat o polling; liberar plazas en cierres/errores. FR-006/019/021, SC-002/004 |
| Q12 | Caer BD, lector lento, límite sockets/tickets y reinicio del proceso | Fail closed, cola/memoria acotadas, sin ack falso; confirmado recuperable desde BD. FR-012/014/020–022, SC-004/006 |
| Q13 | Logout/cambio cuenta con fetch/socket/borrador pendiente; error logout | Nada de sesión anterior reaparece o se reenvía; estado explícito recuperable. US2.6, FR-021, SC-002/007 |
| Q14 | Inspeccionar DTOs, logs/errores y auditoría de acciones/rechazos | Sin correos/secretos/texto oculto; actor/fecha/resultado atribuibles. FR-019/020, SC-002/005 |
| Q15 | Upgrade desde 0009, reinicio y restore en BD nueva con decisiones post-backup | Estados/mensajes/moderación/cursor coherentes; accesos restaurados denegados y pérdidas revisadas. FR-022, SC-006 |
| Q16 | Asociar/retirar referencia por gestor, revisión/replay, ID/URL/HTML inválidos, player simulado y permiso perdido | ID solo en LIVE vigente; CSP/referer/origin, aviso, teardown y generaciones. Doble no acredita emisión YouTube real o protección externa. FR-005/006/008/009/021/023 |

## Matriz de autoridad por operación

Permiso de rol no sustituye estado, grupo o vigencia. Cada celda positiva incluye
prueba negativa de destino ajeno/inexistente, cuerpo alterado y pérdida de permiso.
Para rutas/errores exactos rigen [HTTP](contracts/api.md),
[integración](contracts/integration.md) y [video](contracts/video.md).

| Actor actual | Listas/detalle de clase | Crear/editar/transiciones | Lectura chat/delta/ticket | Envío nuevo | Referencia de reproducción | Configuración video | Ocultar / silenciar |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Visitante o sesión ausente/revocada/expirada/cuenta deshabilitada | Denegar | Denegar | Denegar | Denegar | Denegar | Denegar | Denegar |
| Alumno con matrícula vigente del grupo | No canceladas del propio grupo | Denegar | LIVE/FINISHED | LIVE, sin silencio y dentro de cuota | ID solo LIVE configurada | Denegar | Denegar |
| Alumno sin matrícula, antes del inicio, en/después del fin o de otro grupo | Denegar destino | Denegar | Denegar | Denegar | Denegar | Denegar | Denegar |
| Docente actual habilitado y asignado | Propio grupo | Según transición/estado | LIVE/FINISHED | LIVE y cuota | ID solo LIVE configurada | GET autorizado; PUT PREPARED/LIVE | Ocultar LIVE/FINISHED; silencio LIVE a alumno vigente |
| Docente ajeno/anterior/no habilitado | Denegar destino | Denegar | Denegar | Denegar | Denegar | Denegar | Denegar |
| Administrador activo | Grupos permitidos | Según transición/estado | LIVE/FINISHED | LIVE y cuota | ID solo LIVE configurada | GET autorizado; PUT PREPARED/LIVE | Ocultar LIVE/FINISHED; silencio LIVE a alumno vigente |

### Ejes que debe cubrir cada familia protegida

| Eje | Variantes obligatorias / resultado |
| --- | --- |
| Propiedad | Grupo propio, ajeno y referencia inexistente; listas/total paginados nunca revelan ajenos. Commands: mismo actor y autoridad actual; ID de tercero no revela resultado |
| Estado | PREPARED: sin chat/ID; LIVE: condiciones de cada operación; FINISHED: chat de lectura y ocultación, sin envío nuevo/ID; CANCELLED: fuera del listado alumno, sin chat/ID o reapertura |
| Grupo | Normal, retirado de oferta (conserva derecho original), cancelado (sin contenido propio nuevo). Admin solo metadatos y cierre/cancelación permitidos por contrato; no crea/inicia/reabre/envía por esa excepción |
| Vigencia | confirmedAt−1 μs, confirmedAt, fin−1 μs, fin y fin+1 μs; permiso válido solo confirmedAt ≤ t < validUntil original. Reserva/pago pendiente/oferta/curso igual no sustituyen matrícula |
| Sesión | Activa, revocada, idle expirada, absoluta expirada, authVersion cambiado y cuenta deshabilitada; aula/socket ya abiertos y logout/cambio de cuenta con respuestas tardías |
| Responsabilidad | Docente actual/ajeno/anterior/deshabilitado; creador original sin asignación actual no gestiona. Cambio docente no revoca matrícula |
| Procedencia | Origin correcto/ajeno/ausente, CSRF faltante/alterado, JSON/campos/tamaño inválidos; Upgrade origin exacto, ticket uniuso/TTL/ligado a cuenta-sesión-clase, sin confianza en room |
| Concurrencia | Ambos órdenes con barreras: dos inicios, cambio de rol/asignación, fin exacto, revocación/cancelación, envío/finalización/silencio, lectura/ocultación; dos cuentas y conexiones distintas, estado final sin duplicados/deadlock |

No es muestreo suficiente probar un rol en una sola ruta: T003 prepara esta matriz;
T009/T019/T030/T036/T042–T044/T057/T060/T063/T071 deben enumerar sus casos concretos.
SC-002 exige 100% de los casos definidos, incluidos accesos persistentes y replays.
Antes del límite se revalida, nunca se cachea derecho para alargarlo.
GET changes, GET video y POST tickets, reconexión/heartbeat no renuevan inactividad;
probar que consultas intencionales previas mantienen su política y expiración absoluta.

## Trazabilidad de requisitos y resultados

Cada requisito tiene tareas específicas además de la revisión transversal. La
presencia de un ID en esta tabla no acredita su implementación.

| Requisito | Tareas asociadas | Aceptación |
| --- | --- | --- |
| FR-001 | T005, T006, T007, T018, T020, T023, T025, T027 | [PROBADO](evidence/us1-checkpoint.md) |
| FR-002 | T005, T009, T010, T011, T018, T019, T020, T022, T023, T025, T026, T027, T028 | [PROBADO](evidence/us1-checkpoint.md) |
| FR-003 | T005, T006, T007, T018, T019, T020, T021, T022, T023, T025, T027, T028 | [PROBADO](evidence/us1-checkpoint.md) |
| FR-004 | T018, T020, T023, T025, T027, T032, T036, T038, T039 | [PARCIAL: estados propios/reinicio probados; señal real T039/T081 pendiente](evidence/final-acceptance.md) |
| FR-005 | T008, T009, T010, T011, T012, T030, T031, T032, T034, T035, T036, T037, T039, T040 | [PARCIAL: consultas/permisos propios probados; ensayo de enlace externo pendiente](evidence/final-acceptance.md) |
| FR-006 | T008, T009, T010, T011, T012, T014, T017, T030, T031, T032, T034, T035, T036, T037, T038, T039, T040, T044, T051, T052, T053, T055, T056, T057, T060, T067, T071 | [PARCIAL: revalidación/sesión/socket/player propios probados; reproducción real no observada](evidence/final-acceptance.md) |
| FR-007 | T008, T009, T011, T012, T014, T030, T031, T032, T040, T060 | [IMPLEMENTADO/PROBADO en controles propios; vigencia original y carreras, sin aceptar pagos externos](evidence/final-acceptance.md) |
| FR-008 | T016, T030, T033, T034, T035, T036, T037, T038, T039, T040, T081 | [PARCIAL: referencia/player implementados con proveedor SIMULADO; YouTube/OBS real pendiente](evidence/final-acceptance.md) |
| FR-009 | T016, T030, T033, T034, T035, T036, T037, T038, T039, T040, T081 | [PARCIAL: gestión versionada propia probada; operación del emisor externo pendiente](evidence/final-acceptance.md) |
| FR-010 | T010, T041, T042, T045, T046, T048, T050, T059 | [PROBADO](evidence/us3-checkpoint.md) |
| FR-011 | T041, T042, T045, T046, T048, T050, T059, T060, T079 | [PROBADO](evidence/us3-checkpoint.md) |
| FR-012 | T006, T007, T015, T021, T041, T042, T046, T048, T049, T050, T059, T060 | [PROBADO](evidence/us3-checkpoint.md) |
| FR-013 | T005, T006, T007, T014, T015, T019, T021, T022, T023, T024, T027, T028, T037, T041, T042, T046, T048, T049, T050, T059, T060, T061, T066, T067, T071 | [IMPLEMENTADO/PROBADO por familias (gestión/referencia/chat/moderación); cierre transversal T086 pendiente](evidence/final-acceptance.md) |
| FR-014 | T004, T042, T043, T044, T046, T047, T048, T049, T050, T051, T053, T054, T055, T056, T057, T058, T059, T060, T068, T079 | [IMPLEMENTADO/PROBADO en recuperación/avisos propios; sin capacidad prolongada acreditada](evidence/final-acceptance.md) |
| FR-015 | T042, T043, T047, T048, T049, T050, T057, T059, T060, T061 | [PROBADO](evidence/us3-checkpoint.md) |
| FR-016 | T006, T007, T043, T047, T049, T058, T063, T064, T065, T066, T068, T069, T070, T071, T072 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |
| FR-017 | T006, T007, T009, T012, T063, T064, T065, T067, T068, T069, T070, T071, T072 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |
| FR-018 | T005, T007, T009, T014, T015, T018, T019, T021, T022, T023, T024, T025, T027, T028, T046, T060, T063, T065, T067, T069, T071, T072 | [IMPLEMENTADO/PROBADO en revisiones/carreras propias; cierre transversal T086 pendiente](evidence/final-acceptance.md) |
| FR-019 | T005, T007, T009, T013, T015, T017, T019, T023, T024, T030, T031, T037, T043, T044, T047, T048, T051, T052, T053, T055, T063, T064, T066, T068, T069, T070, T072, T073 | [IMPLEMENTADO/PROBADO en DTO/privacidad/auditoría; sin exportación pública nueva](evidence/final-acceptance.md) |
| FR-020 | T007, T015, T021, T023, T028, T046, T063, T066, T069, T073 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |
| FR-021 | T017, T024, T025, T026, T027, T032, T034, T038, T044, T049, T050, T052, T053, T054, T055, T056, T057, T058, T059, T064, T070, T072, T080, T081 | [PARCIAL: UI/E2E probados y T080 con guía; video real y observaciones faltantes pendientes](evidence/final-acceptance.md) |
| FR-022 | T002, T006, T007, T008, T061, T075, T077, T078, T082 | [PARCIAL: recuperación local aprobada](evidence/recovery.md); operación externa T082/D13 pendiente |
| FR-023 | T001, T002, T004, T016, T029, T033, T034, T036, T039, T040, T059, T062, T074, T075, T079, T080, T081, T082, T083, T084 | [PARCIAL: revisión T085 completa; evidencia externa/operativa/capacidad y T086 pendientes](evidence/final-acceptance.md) |
| SC-001 | T027, T028, T029 | [PROBADO](evidence/us1-checkpoint.md) |
| SC-002 | T027, T028, T029, T030, T034, T035, T036, T037, T038, T039, T040, T057, T072 | [PARCIAL: matrices propias probadas; ensayo externo T039/T040 pendiente](evidence/final-acceptance.md) |
| SC-003 | T033, T034, T035, T036, T037, T038, T039, T040, T081 | PENDIENTE |
| SC-004 | T042, T043, T057, T059, T062 | [PROBADO](evidence/us3-checkpoint.md) |
| SC-005 | T042, T043, T059, T061, T062, T071, T072, T074 | [PROBADO — automatización propia](evidence/us4-checkpoint.md) |
| SC-006 | T061, T077, T078, T082 | [PARCIAL: ensayo aislado aprobado](evidence/recovery.md); T082/D13 operativo pendiente |
| SC-007 | T027, T029, T034, T059, T072, T080, T081 | [PARCIAL: ensayo T080 con guía](evidence/human-acceptance.md); modalidades/pasos sin evidencia y video T081 pendientes |
| SC-008 | T062, T079, T083 | [PARCIAL: recursos locales T079](evidence/local-resources.md); capacidad/D10 T083 pendiente |

## Puertas que no se sustituyen entre sí

| Evidencia | Trabajo requerido | Pendiente |
| --- | --- | --- |
| Automatizada propia | Dominio, arquitectura, PG/HTTP, sockets Socket.IO reales, UI/E2E, Q01–Q16 y regresión 001–004; separar prueba fallida por comportamiento de import/config roto | Gestión, chat y moderación tienen checkpoints propios; [regresión transversal local aprobada](evidence/automated.md) y [recuperación local aprobada](evidence/recovery.md). Recursos locales T079 aprobados; quedan video real, D13 externo y capacidad |
| Reproducción real | T039/T040, G-V005, contenido/cuenta autorizados: navegador reproduce YouTube; medir duración/calidad/fallos, permiso propio antes/en/después del fin, retirada del player, referencia compartible y detención manual | D07/D08; mocks/iframe/onReady no completan SC-003 |
| Humana | T080/T081: consentimiento específico, docente/alumno/responsable, éxito/ayuda/modalidad/dispositivo sin nombres; emisión real y moderación | SC-007; móvil/teclado no observados se declaran |
| Recuperación | T077/T078 upgrade 0009→0010/reinicio/restore aislado, datos/orden/ocultación/receipts/referencias conservados, accesos restaurados invalidados y decisiones posteriores perdidas revisadas | [APROBADO localmente](evidence/recovery.md); cinco decisiones revisadas, sin señal de video ni cierre de D13 |
| Operativa | T082: destino externo, custodio de copia/clave, retención y RPO/RTO acordados y verificados, sin claves en documentos | D13 antes de demo persistente/publicación; no resuelto por laboratorio |
| Capacidad | T079/T083: 15.000 cuentas, meta 2.500 activos con mezcla/ventana/rúbrica D10, latencia/errores/recursos/costo S/300; generador externo autorizado, video separado de la academia y pagos simulados | SC-008; escenario combinado se acepta en 007, no afirmar capacidad local |
| Académica | Validación del profesor si V05 cambia criterios de evaluación | No comunicada; aprobación del responsable no la sustituye |

Cloudflare/protección multimedia completa quedan fuera del MVP. Las integraciones
simuladas de pago o señal no pasan a reales por completar un recorrido propio.
T084/T085 pueden actualizar/revisar con brechas declaradas; T086 exige todas sus
condiciones. No cerrar el spec con video/humanos/D10/D13 pendientes ni reescribir
resultados de specs anteriores.


T051–T052 (2026-11-20): [tickets y proxy exacto](evidence/t051-t052.md), **50/86**. Emisión HTTP autorizada y pasiva, 30 s/uniuso, límites 4 por sesión y 3.000 por proceso. Pasan 941 unitarias API, 808 web, 52 HTTP/sync, 50 E2E reales más dos sondas de transporte y seis de privacidad; lint/build/tipos verdes. Las sondas no acreditan gateway Socket.IO ni WSS real. Siguiente T053/T054; T039/T040 externos y FR/SC globales pendientes.


T053–T054 (2026-11-20): [adaptador y cliente de conexión](evidence/t053-t054.md), **52/86**. Pasan 941 unitarias API, 829 web, 13 casos Socket.IO/PG reales en montaje aislado, 52 HTTP/sync, 14 E2E afectados (12 con API/PG real y dos sondas de transporte) y seis de privacidad. Cliente de snapshot/delta, reconexión y sondeo probado con puertos controlados; sigue sin conectarse al aula, que mantiene actualización manual. Siguiente T055/T056: límites, barrido y composición. Sin nueva aceptación FR/SC global, WSS o carga. T039/T040 externos.


T055–T056 (2026-11-20): [admisión y chat automático integrados](evidence/t055-t056.md), **54/86**. Pasan 948 unitarias API, 835 web, 183 integraciones enfocadas (28 Socket.IO compuesto), seis de privacidad, 56 E2E completos y 12 afectados repetidos tras el último ajuste; dos regresiones de identidad. Límites, reautorización, cierre previo a BD y retiro inmediato de generación verificados. Sin aceptación global, WSS, carga o video real. Siguiente T057/T058; T039/T040 externos. Los párrafos anteriores conservan sus checkpoints históricos.


T057–T058 (2026-11-20): [sesión y respuestas tardías](evidence/t057-t058.md), **56/86**. Ocho casos nuevos con API/PG y sockets reales, caída TCP limitada a la API de ensayo y límites temporales con reloj SQL; se conserva aceptación previa. Once regresiones web nuevas y corrección de snapshot que podía restaurar texto ocultado/retroceder cursor. Pasan 170 integraciones; tras aislar logs del ensayo se repiten ocho casos de sesión y seis de privacidad juntos (14/14). Pasan 948 unitarias API, 846 web, 12 E2E afectados y dos de identidad. Foco/historial/logout se repiten en navegador; respuestas antiguas se ordenan en unitarias. Sin aceptación global, carga, WSS o video real; sigue T059/T060, T039/T040 externos.


T059–T060 (2026-11-20): [recorridos y carreras con barreras](evidence/t059-t060.md), **58/86**. Seis E2E nuevos desktop/móvil; repetición de 18 casos de chat. API/PG/Socket.IO reales con fallos de red controlados. Veinticinco carreras verifican bloqueos PostgreSQL, ambos órdenes y persistencia frente a cambios de acceso/estado y cuota. Pasan 142 integraciones enfocadas, seis de privacidad y lint/build/tipos. Sin cambios de producto/migración o nueva aceptación global. No se repiten unitarias completas, 62 E2E totales o CI; sin video real, WSS o carga. Sigue T061/T062; T039/T040 externos.


T061–T062 (2026-11-20): [checkpoint US3](evidence/us3-checkpoint.md), **60/86**. Historial/replay y estados terminales tras reinicio de procesos Node: cinco casos nuevos, 174 integraciones y seis de privacidad. Se acreditan US3.1–6, FR-010/011/012/015 y SC-004; otras filas conservan su pendiente. Muestras RSS/heap/pool/TCP con dos sockets no acreditan carga, costo o 2.500 usuarios. Fuente previa de 18 E2E sin cambios, no repetidos aquí. Restore, moderación, humanos, G-V005, D10/D13 y aceptación global pendientes; T039/T040 externos. Sigue T063/T064: pruebas previas de moderación.


T063–T064 (2026-11-20): [pruebas previas de moderación](evidence/t063-t064.md), **62/86**. 23 reglas puras, 18 casos HTTP/PG y 17 UI escritos en rojo esperado por funciones/rutas/vista ausentes. Regresión previa: 948 unitarias API, 846 web, 116 integraciones y seis de privacidad; lint/build/tipos aprobados. No se acredita US4 ni se cambia la aceptación FR/SC. Sin E2E o CI nuevo; los comandos unitarios normales incluyen los contratos rojos. Siguiente bloque: **T065–T066**, reglas y ocultación transaccional. T039/T040, humanos, restore, D10/D13 y aceptación global conservan pendientes.


T065–T066 (2026-11-20): [reglas y ocultación transaccional](evidence/t065-t066.md), **64/86**. 32 reglas puras y 16 casos de persistencia HIDE con coordinador/PG reales; 980 unitarias API, 116 integraciones de regresión y seis de privacidad aprobadas; lint/build/tipos verdes. Sin aplicación/rutas/UI de moderación: 18 contratos HTTP siguen en rojo esperado, 17 UI previos pendientes. No se amplía aceptación US4/FR/SC ni se repiten web/E2E/CI. Siguiente **T067–T068**, persistencia de silencio/rehabilitación y composición de moderación/proyecciones. Pendientes externos y aceptación global conservados.


T067–T068 (2026-11-20): [restricciones y composición](evidence/t067-t068.md), **66/86**. Silencio/rehabilitación scoped y aplicación HIDE/MUTE/UNMUTE integrados; replay/GET commands, proyecciones actuales y avisos vacíos tras COMMIT. Pasan 980 unitarias API, 25 integraciones nuevas, 215 casos de regresión consolidados y seis de privacidad; lint/build/tipos aprobados. Rutas POST y UI pendientes: 18 contratos HTTP en rojo esperado y 17 UI previos sin repetir. No se amplía aceptación US4/FR/SC ni se repiten web/E2E/CI. Siguiente **T069–T070**, rutas y controles web. Pendientes externos y aceptación global conservados.


T069–T070 (2026-11-21): [rutas y controles de moderación](evidence/t069-t070.md), **68/86**. HIDE/MUTE/UNMUTE con confirmación, recuperación incierta, foco y alcance por clase. Pasan 980 unitarias API, 18 HTTP de moderación, 193 integraciones de regresión, seis de privacidad, 884 unitarias web y 22 E2E afectados (4 nuevos + 18 de regresión); lint/build/tipos aprobados. Transporte web corregido tras el fallo inicial 0/4. No se amplía aceptación US4/FR/SC ni se ejecuta CI global. Siguiente **T071–T072**, carreras y moderación E2E ampliada. Pendientes externos y aceptación global conservados.


T071–T072 (2026-11-21): [carreras y recorridos de moderación](evidence/t071-t072.md), **70/86**. Pasan 27 carreras nuevas con bloqueos PostgreSQL observados, 131 integraciones de regresión y seis de privacidad; 980 unitarias API, 884 web y 32 E2E afectados (10 nuevos + 22 previos). Lint/build/tipos aprobados. Móvil emulado y cuentas sintéticas; sin CI global o aceptación humana/video/capacidad. No se amplían todavía las filas US4/FR/SC: siguen T073–T074, auditoría y checkpoint de moderación. Pendientes externos y aceptación global conservados.


T073–T074 (2026-11-21): [auditoría y checkpoint de US4](evidence/us4-checkpoint.md), **72/86**. 35 casos HTTP/PG de auditoría, 166 integraciones de clases y 119 de auditorías compartidas aprobados; seis casos de privacidad repetidos tras ambas matrices. Pasan 983 unitarias API, 884 web y 14 E2E de moderación; lint/build/tipos verdes. Se corrige atribución privada de denegaciones por rol ya autenticado, sin conceder permisos ni serializar sesiones. Se acreditan US4.1–5, FR-016/017/020 y SC-005 en automatización propia; resto de filas conserva su estado. No CI global o aceptación humana/video/restore/capacidad. Siguiente **T075–T076**, configuración CI y regresión transversal local. Pendientes externos y aceptación global conservados.


T075–T076 (2026-11-21): [configuración CI y regresión transversal local](evidence/automated.md), **74/86**. Pasan 987 unitarias/arquitectura API, 884 web, 3810 integraciones completas (incluyen 654 de clases y seis de privacidad), 2 de Argon2/SMTP y 649 E2E en 14 grupos. Lint/build y seis chequeos de tipos aprobados; chat E2E ya incluido en tipos. Video simulado, sin GitHub Actions o push; no eleva pendientes de video, humanos, restore o capacidad. Siguiente **T077–T078**.


T077–T078 (2026-11-22): [upgrade/reinicio](evidence/upgrade-restart.md) y [restore cifrado aislado](evidence/recovery.md) aprobados; **76/86**. Cinco fases integrales, once regresiones de historial/privacidad, siete pruebas de cifrado y cinco guardas; tipos/lint/build aprobados. Datos/catálogo/ACL y recibos conservados; accesos restaurados invalidados y cinco decisiones perdidas revisadas en el laboratorio. Sin cambios de aplicación/migraciones, sin push o tráfico público. D13 externo y aceptación integral pendientes. Siguiente **T079**, recursos locales; T080 requiere participantes/consentimiento propios de 005.

T079–T080 (2026-11-22): [recursos locales](evidence/local-resources.md) aprobados,
**77/86**. Corpus de 400 mensajes sintéticos, cinco sockets reales, nueve SEND,
31 ocultaciones; 38 cambios recuperados en tres páginas, plaza liberada y
reutilizada, replay sin duplicado y respaldo cifrado local. Lint/tipos/build y
regresión focalizada registrados; sin cambios de producto o migraciones, sin push.
No acredita 2.500 usuarios, video real ni D13 externo. [T080](evidence/human-acceptance.md)
tiene consentimiento específico, Chrome/Windows 11 y laptop con ratón/teclado;
constan inicio, mensajes, silencio y rehabilitación. Faltan ocultación/finalización
y resultados humanos por paso/modalidad. Acceso conservado y tarea
sin marcar. Sigue completar ese recorrido; T084–T085 pueden avanzar de forma
independiente, registrando T039/T040 y T081–T083/T086 pendientes de evidencia.

Cierre T080 (2026-11-22): **78/86**. [Ensayo consentido de gestión/chat/moderación](evidence/human-acceptance.md)
realizado con guía en laptop, Chrome/Windows 11. El responsable comunica resultado
correcto; agregados finales corroboran cuatro mensajes, una ocultación y una clase
finalizada, además de silencio/rehabilitación. Sin fallos nuevos comunicados.
No se acredita ejecución autónoma, repetición solo con teclado, móvil físico o
pasos sin reporte específico; permanecen explícitos para revisión T085/T086.
SC-007 sigue parcial y T039/T040, T081–T083/T086 pendientes de evidencia externa
o integral. Siguiente bloque independiente: **T084–T085**, sincronización y revisión
preliminar de aceptación. Sin push ni cambios de aplicación o migraciones.
