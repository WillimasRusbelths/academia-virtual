# Preparación, ejecución y evidencias — 005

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


2026-11-17. **Guía inicial de pruebas; la evidencia ejecutada se enlaza en el estado vigente.** Alcance V05 y diseño
del ensayo sincronizados; [G-V005](video-gate.md) exige evidencia real, no protección
multimedia externa. [Adopción](evidence/video-scope-adoption.md).
T008–T009 añaden fixtures y pruebas de autoridad previas al coordinador;
[checkpoint](evidence/t008-t009.md). Su matriz se verifica después en T014–T017.

T010–T013 implementan permisos y participantes de oferta, matrícula y autores:
[evidencia](evidence/t010-t013.md). T014–T017 ya verifica el coordinador y T009:
[fundamentos](evidence/t014-t017.md). T020–T023 verifica la gestión manual en API:
[gestión](evidence/t020-t023.md). T030–T031 verifica las consultas autorizadas:
[lecturas](evidence/t030-t031.md). T024–T026 implementa cliente/UI de gestión:
[cliente/UI](evidence/t024-t026.md). T027–T029 verifica E2E real y carreras:
[gestión](evidence/us1-checkpoint.md). T032–T033 verifica el aula mínima del alumno
y video deshabilitado: [consulta del alumno](evidence/us2-access.md). T034–T035 revisa alcance/contrato:
[contrato](evidence/t034-t035.md). T036 escribe [pruebas y protocolo](evidence/t036.md):
68 casos nuevos de API y 42 de player en rojo esperado; scripts normales los incluyen.
Ese checkpoint rojo se conserva. [T037–T038](evidence/t037-t038.md) implementan referencia y player y pasan las pruebas locales con proveedor simulado; no se ejecutó CI ni emisión real. En ese checkpoint faltaban chat y ensayo real; el chat se completó después, el ensayo real sigue pendiente.

Gestor: abrir una clase → «Video de prueba» → escribir solo el ID de 11 caracteres y guardar. Vaciar el ID retira la referencia. La clase debe estar preparada o en curso. Los conflictos requieren comparar/adoptar revisión; una respuesta incierta exige consultar el comando antes de reintentar.
Alumno con matrícula vigente: abrir el aula en curso y pulsar «Reproducir video». El player revalida cada cinco segundos visibles y se retira ante pérdida de acceso o incertidumbre. Para una señal real, seguir el [protocolo autorizado](evidence/youtube-rehearsal.md); el agente no inicia emisiones.

T018–T019 escribe las suites de dominio y HTTP: [informe](evidence/t018-t019.md).
El checkpoint previo conserva su rojo; ahora pasan con T020–T023 mediante los
comandos normales de unitarias/integración. La suite HTTP exige primero una ruta real positiva;
ningún 404 por falta de handler cuenta como denegación de permisos probada.

T001–T004 prepararon entorno/dependencias y [matriz](verification.md).
T005–T007 implementan contratos/puertos, pruebas SQL y migración 0010:
[evidencia](evidence/t005-t007.md). Las fixtures compartidas y la gestión de API
están verificadas, junto con las lecturas de grupos/sesiones; chat y transporte pendientes en ese checkpoint, completados después en T055/T056. La persistencia no acredita reproducción real.

T041–T042 escribe [contratos previos de chat](evidence/t041-t042.md): `message.test.ts` y `classes-chat.spec.ts`. Las suites normales los ejecutan; en ese checkpoint fallaban explícitamente por funciones de T045 y rutas de T048 aún ausentes. Las 36 pruebas puras ahora pasan con T045; los 45 HTTP ya pasan con T048. No omitirlos ni interpretar el 404 de una ruta sin handler como permiso denegado probado. T043/T044 prepara las pruebas de sincronización/transporte antes de implementar.

T043–T044 añade [pruebas previas de snapshot/delta y Socket.IO](evidence/t043-t044.md). `classes-sync.spec.ts` exige lecturas reales positivas antes de comprobar cursores o negativas; `classes-socket.spec.ts` usa socket.io-client y exige ticket HTTP más admisión real antes de probar el protocolo. En aquel checkpoint se detenían por endpoints ausentes. T047/T048 ya verifica consultas y rutas; en ese checkpoint socket seguía detenido en POST socket-tickets; T055/T056 completó la admisión real.

T045–T046 verifica [dominio y SEND scoped](evidence/t045-t046.md): 931 unitarias y 16 casos finales PostgreSQL pasan. La capacidad interna `foundation.run(..., WRITE, c => c.chat.send(...))` está compuesta; el agente no abre endpoints provisionales. `classes-chat-store.spec.ts` prueba efectos/replay/cuota/autoridad/rollback/commit incierto sin sustituir el store. En ese checkpoint los 114 contratos posteriores permanecían en rojo esperado. T047/T048 ya vuelve verdes los de envío/sync; los 27 de sockets conservaron rojo esperado hasta T055/T056, donde pasaron sin omitirlos.

T047–T048 verifica [chat HTTP e historial/sincronización](evidence/t047-t048.md). Endpoints reales: POST y GET `/api/v1/classes/sessions/:classId/messages`, y GET `/api/v1/classes/sessions/:classId/changes?after=0`. Requieren sesión y acceso vigente; POST exige procedencia/CSRF. Historial admite `beforeSeq` positivo opcional y `limit` 1–100 (50); delta exige `after` decimal ≥0. El envío nuevo confirma 201, replay 200; recuperar commandId ante incertidumbre. GET changes es pasivo. En ese checkpoint aún no había composer/UI; T049/T050 ya lo incorporan con actualización manual.

T049–T050 añade [cliente e interfaz](evidence/t049-t050.md). Alumno: abrir una clase LIVE/FINISHED desde Mis clases. Gestor: abrir el detalle de la clase. El chat aparece con historial autorizado; escribir y pulsar Enviar mensaje solo en LIVE y sin silencio propio. El borrador no cuenta como entrega. Usar Actualizar chat y Cargar mensajes anteriores: así funcionaba el checkpoint manual; hoy la conexión automática notifica y sincroniza desde T055/T056. Ante resultado incierto, Consultar envío recupera el mismo commandId; NOT_CONFIRMED solo habilita un reintento manual con idéntica intención. FINISHED conserva lectura; pérdida de acceso retira datos y borrador.

## Preparación segura

Usar Node/npm y lockfile existentes, PostgreSQL 16 y el
[harness aislado](../../ops/docker/test-harness.md). Crear proyecto/volumen privado
de ensayo con APP_ENV=test y credenciales efímeras, sin publicar puertos por defecto;
no reutilizar `.env`, BD/cuentas manuales o bootstrap real. Owner migra; runtime
solo permisos mínimos. No reset, borrado de volúmenes o cambios en migraciones previas.

Fixtures existentes de ensayo: admin, dos docentes (habilitado/asignado y ajeno), alumnos de
grupos propios/ajenos, sin matrícula, vencida y de límite exacto. Dos grupos con
sesiones preparadas, clases LIVE separadas y mensajes ficticios. Matrícula activa
desde fixtures autorizadas de 003 con pagos **simulados**; no confirma Izipay.

Con configuración privada solo del harness y la migración 0010 versionada, aplicar
primero compatibilidad, comprobar permisos y migraciones antes de iniciar API:

```powershell
npm.cmd run probe:migrate
npm.cmd run probe:check
npm.cmd run db:migrate:deploy
npm.cmd run db:generate
npm.cmd run build --workspace @academia/api
```

Estos comandos ya existen, pero **no ejecutarlos sobre el entorno manual** ni
suponer que validan clases antes de que se implemente. Mantener el orden de inicio
corregido del CI: db/mailpit→compatibilidad→migraciones→api/web. No desactivar
guardas de arranque para compensar una BD sin migrar.

## Comprobaciones automatizadas

Gestión de backend ya ejecutada en el harness aislado:

```sh
npm run test:unit --workspace @academia/api -- --maxWorkers=2
npm exec --workspace @academia/api -- vitest run tests/integration/classes-management-http.spec.ts tests/integration/classes-management-store.spec.ts --maxWorkers=2
```

### Gestión ya verificada con API real

[Resultados T027–T029](evidence/us1-checkpoint.md). En el harness aislado, con
API generada/compilada y en la imagen de navegador:

```sh
npm run typecheck:classes --workspace @academia/web
npm exec --workspace apps/api -- tsc -p tsconfig.classes.json
npm run test:e2e:classes --workspace @academia/web
npm exec --workspace @academia/api -- vitest run tests/integration/classes-management-races.spec.ts --maxWorkers=2
```

### Comprobaciones futuras de aula/chat/UI

Los nombres siguientes son una propuesta de archivos; no existen aún. Desde raíz,
en el runner aislado y después de compilar/generar clientes:

```powershell
npm.cmd run lint --workspace @academia/api
npm.cmd run lint --workspace @academia/web
npm.cmd run build --workspace @academia/web
npm.cmd exec --workspace @academia/api -- vitest run tests/architecture src/modules/classes tests/integration/classes-management.spec.ts tests/integration/classes-chat.spec.ts tests/integration/classes-races.spec.ts tests/integration/classes-socket.spec.ts --maxWorkers=2
# playwright.classes.config.ts ya existe para gestión; el aula/chat se ampliará después.
```

Antes de usar el bloque, la implementación deberá crear todos los archivos y
añadir su configuración de lint/tipos/CI. La selección exacta y resultado se
registrarán en evidencia nueva, con commit, configuración saneada y salida real.
No contar archivos encontrados, comandos lanzados o esta guía como pruebas aprobadas.

## Matriz de aceptación técnica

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

Carreras Q03/Q04/Q08–Q10 incluyen cambios de asignación/eligibilidad, retirada de
oferta, cancelación y revocación, con ambos órdenes y estado persistido final.
Probar dos alumnos con User locks distintos para detectar promoción SHARE→UPDATE.
Tiempo controlado solo en fixture exacta; no acortar las reglas reales del producto.

Regresión: lint/tipos/build de API/web, unitarias, arquitectura, PG/HTTP y E2E
existentes 001–004. Añadir clases al workflow sin omitir suites anteriores. La CI
aprobada del PR #5 es evidencia histórica de esa base, no de esta funcionalidad.
No repetir suites por cambios solo documentales en este bloque.

## Video real — pendiente

Ejecutar [contrato del ensayo](contracts/video.md) y matriz [G-V005](video-gate.md)
con cuenta/contenido autorizados después de implementar el contrato propio. Pruebas
con dobles verifican interfaz pero no completan reproducción US2/SC-003. Registrar
referencia compartida y límites externos; no exigir denegación multimedia YouTube
por matrícula. No contratar/publicar o emitir en cuentas personales por iniciativa
del agente. Validación del profesor pendiente si afecta evaluación.

## Ensayo humano — pendiente

Solicitar consentimiento específico para 005 a docente/alumno y responsable
moderador; no inferirlo del ensayo previo de materiales. Usar cuentas de prueba.
Recorrer entrar a clase, seguir emisión real si está habilitada, escribir y
recuperar chat, leer al finalizar, ocultar/silenciar/rehabilitar. Registrar éxito,
dificultades, ayuda, dispositivo/navegador y modalidad teclado/puntero/móvil sin
nombres/correos. Si falta emisión, separar ensayo de gestión/chat y conservar
SC-007 completo pendiente. Modalidades no observadas se declaran así.

## Recuperación, recursos y cierre — pendientes

Ampliar procedimiento existente con inventario/ensayo de clases; comparar hashes,
estados, orden/restricciones/receipts y decisiones posteriores perdidas. Restore
nunca apunta a BD existente. D13 necesita destino externo/custodia de copia y
clave/retención/RPO/RTO acordados; el ensayo local no cierra esa decisión.

Medir memoria, sockets reales, pool, consultas, fanout, mensajes nuevos/s, retraso
de confirmación/sincronización, reconexiones, BD/WAL/índices/backups. Registrar
carga y duración reales. 15.000 cuentas y 2.500 activos/escenario combinado siguen
como metas de [007](../../docs/planificacion/hoja-ruta-005-007.md), sujetas a D10.
Chat autorizado y video externo se miden por separado; si el video se sirve desde
VPS propio deberá contarse en su tráfico/recursos, sin llamarlo externo.

Cerrar solo con FR/SC trazados a evidencia real; no cerrar US2 ni el spec con
G-V005 pendiente, no aprobar recuperación/capacidad por documentación o mocks.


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
