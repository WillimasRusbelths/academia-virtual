# Plan técnico: clases en vivo y chat por grupo — 005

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


**Rama Git**: `feat/005-clases-chat`. **Fecha**: 2026-11-17, America/Lima.
**Entrada**: [spec.md](spec.md), V01–V05; constitución 2.0.0.
**Base**: `c24dcdbe0cac72d85fc17585615240188c8dee96`, merge del PR #5.

**Estado: T001–T038, T041–T080 y T084–T085 completadas (80/86); gestión y aula mínima probadas con API real.**
[T032–T033: consulta del alumno y video deshabilitado](evidence/us2-access.md).
[T034–T035: adopción y contrato de video revisados](evidence/t034-t035.md). [T036: pruebas escritas y protocolo](evidence/t036.md), 68 API y 42 player en rojo esperado. El checkpoint rojo se conserva; [T037–T038](evidence/t037-t038.md) implementan y verifican referencia/player con proveedor simulado.
[Checkpoint T027–T029](evidence/us1-checkpoint.md). Commits locales; sin push hasta terminar 005.
[Gestión web T024–T026](evidence/t024-t026.md): cliente cerrado, confirmaciones, recuperación y navegación por rol.
[Lecturas T030–T031](evidence/t030-t031.md): grupos, listas, detalle y video deshabilitado, sin reproducción real.
[Evidencia T020–T023](evidence/t020-t023.md): dominio, persistencia, casos de uso y seis rutas reales.
Las 44 pruebas puras y 55 HTTP de T018–T019 ya pasan; su [checkpoint previo](evidence/t018-t019.md) se conserva.
El aula del alumno dispone de chat automático integrado; US3 y US4 están verificadas en automatización; recuperación y recursos locales aprobados; T080 realizado con guía y límites declarados; D13 externo y ensayo de reproducción real pendientes. US1.4 consolidada para controles propios; aceptación integral pendiente; FR-001–FR-003 y SC-001 probados.
Orden corregido sin ampliar alcance: T030–T031 tras T023 aporta las consultas
compartidas que necesita T024–T026. Se conservan sus IDs y clasificación US2;
T032 espera T029 y T031. [Dependencias](tasks.md).
[Fundamentos T014–T017](evidence/t014-t017.md), [participantes T010–T013](evidence/t010-t013.md),
[fixtures T008–T009](evidence/t008-t009.md) y [persistencia T005–T007](evidence/t005-t007.md) conservan sus evidencias.
La preparación conserva su [checkpoint](evidence/t001-t004-results.json). El responsable
aprobó V05 y la enmienda 2.0.0. YouTube Live + OBS se usa para probar emisión y
reproducción, con permisos propios de aula/referencia/chat y límite externo explícito.
Cloudflare queda fuera del MVP. [Adopción](evidence/video-scope-adoption.md).

[G-V005](video-gate.md) sigue pendiente de pruebas reales y no es un bloqueo por
exigir autorización multimedia del proveedor. [Contrato de video](contracts/video.md)
define referencia/versiones, controles propios, player, CSP y ensayo manual.
Ningún FR/SC se declara implementado por aprobar el alcance. Validación académica
pendiente si cambia criterios de evaluación; D10/D13 conservan sus puertas.

[T041–T042](evidence/t041-t042.md): 36 pruebas puras y 45 HTTP de chat escritas con rojo esperado. Las 895 unitarias previas siguen pasando; no se declara chat funcional ni CI verde. T039/T040 se conservan pendientes por confirmación del responsable del 2026-11-20. Las pruebas de T043/T044 previstas en ese checkpoint ya están escritas; sigue implementar T045–T048.

[T043–T044](evidence/t043-t044.md): 42 contratos de snapshot/delta y 27 de Socket.IO escritos con rojo esperado. No hubo admisión de sockets ni sincronización funcional: faltan rutas/gateway de T048/T051–T056. En ese checkpoint las pruebas de T041/T042 seguían en rojo esperado; T039/T040 conservan su pendiente externo.

[T045–T046](evidence/t045-t046.md): reglas puras y SEND scoped implementados. Pasan 931 unitarias, 16 casos finales de persistencia real, regresiones seleccionadas y privacidad. En ese checkpoint los 114 contratos HTTP/sync/socket seguían detenidos por endpoints ausentes; no se acepta chat completo.

[T047–T048](evidence/t047-t048.md): historial/snapshot/delta bajo clase SHARE y tres rutas HTTP de chat reales. Pasan 931 unitarias, 92 contratos HTTP/sync, 63 regresiones de gestión/ledger, 127 regresiones ampliadas y 6 de privacidad. Los 27 contratos de socket siguen detenidos por la ruta de tickets ausente. Cliente/UI quedaban pendientes de T049/T050 en ese checkpoint.

[T049–T050](evidence/t049-t050.md): cliente cerrado, reductor de versiones/tombstones e interfaz de chat manual para alumno y gestor. Pasan 808 unitarias web, 50 E2E reales escritorio/móvil, 931 unitarias API y 6 de privacidad, con lint/build/tipos verdes. No hay actualización automática o socket todavía; siguen T051/T052.

[T051–T052](evidence/t051-t052.md): tickets HTTP uniuso y proxy exacto verificados. Pasan 941 unitarias API, 808 web, 52 HTTP/sync, 50 recorridos reales de navegador, dos sondas de transporte y seis de privacidad. El gateway y la conexión automática siguen pendientes; próximo T053/T054.

[T053–T054](evidence/t053-t054.md): adaptador Socket.IO probado con API/PG reales en montaje explícito aislado y cliente de conexión/sondeo probado con puertos controlados. Pasan 941 unitarias API, 829 web, 65 de integración, 14 E2E afectados y seis de privacidad. El aula sigue manual; faltan admisión y composición de T055/T056.

[T055–T056](evidence/t055-t056.md): admisión, reautorización, cierre y chat automático compuestos. Pasan 948 unitarias API, 835 web, 183 integraciones, seis de privacidad, 56 E2E completos y repetición final de 12 afectados; dos regresiones de identidad. Siguiente T057/T058; no hay aceptación global, carga, WSS o video real.

[T057–T058](evidence/t057-t058.md): ocho casos de sesión/caída TCP y once regresiones web; corregida recuperación que perdía tombstones/cursor. Pasan 170 integraciones; tras aislar logs del ensayo se repiten ocho casos de sesión y seis de privacidad juntos (14/14). Pasan 948 unitarias API, 846 web, 12 E2E afectados y dos de identidad. Siguiente T059/T060; aceptación global pendiente.

[T059–T060](evidence/t059-t060.md): seis E2E nuevos, repetidos junto con doce existentes (18/18), y 25 carreras con barreras. Pasan 142 integraciones enfocadas, seis de privacidad y lint/build/tipos; sin cambios de producto o migración. Siguiente T061/T062; aceptación global pendiente.

[T061–T062](evidence/us3-checkpoint.md): historial, replay y reinicio en procesos separados; cinco casos nuevos y 174 integraciones, seis de privacidad. Recursos puntuales con dos sockets, sin carga. Se acreditan US3.1–6, FR-010/011/012/015 y SC-004; moderación, restore, video real, humanos y capacidad siguen pendientes. Siguiente T063/T064.

## Summary

Añadir `classes` al monolito: sesiones manuales por grupo, una sola en curso;
chat de texto persistido y autorizado; historial de solo lectura al finalizar
mientras el derecho original siga vigente; ocultación y silencio por clase.
Se conservan las cuatro historias y todos los criterios del spec.

HTTP transporta comandos, consultas y texto autorizado. Socket.IO avisa que se
necesita sincronizar, sin difundir cuerpos de mensajes. PostgreSQL conserva
mensajes y una secuencia de cambios por clase; recuperar no depende de que una
conexión sobreviva. Reautorizar operaciones y avisos; una sala no acredita permiso.

Video usa un puerto separado, inicializado como no configurado; el adaptador implementado
solo devuelve el ID de ensayo a participantes autorizados de clase LIVE. El
backend no sirve segmentos, integra cuenta YouTube o almacena streamKeys. Gestión
y player están implementados bajo el contrato aprobado, con pruebas reales separadas de
los dobles locales. [Investigación actualizada](research.md).

## Technical Context

**Language/Version**: TypeScript 6.0.3, Node 22.23.1, npm 10.9.8 existentes.
**Primary Dependencies**: NestJS/platform-express 12.1.0, Prisma 7.10.0, pg,
React 19 y Vite 8. Socket.IO y socket.io-client **4.8.4** fijados en T004,
instalación con npm ci, tipos y protocolo básico comprobados en Linux;
[dependencias](evidence/dependencies.md). Transporte integrado en T055/T056; matriz ampliada de sesión verificada en T057/T058.
Integración en servidor HTTP existente, sin requerir adaptador Nest adicional.
**Storage**: PostgreSQL 16, mismo pool; migración aditiva aplicada y verificada
`0010_classes_chat`, después de 0009, sin modificar migraciones aplicadas.
**Testing**: Vitest dominio/arquitectura/PG real/HTTP; cliente Socket.IO real para
su protocolo; Playwright escritorio/móvil. Observación humana y video real separados.
**Target Platform**: Windows y runner Linux/Compose; HTTPS/VPS en 007.
**Project Type**: web y API, dos workspaces, monolito modular.
**Performance Goals**: cuota funcional 10 mensajes nuevos/10 s por usuario/clase;
medir latencia, avisos, sincronización y reconexión. 15.000 cuentas y 2.500 activos
siguen sin demostrar; mezcla/umbrales prospectivos de 007 sujetos a D10.
**Constraints**: S/300 total; JSON 16 KiB; sin Redis o cola ilimitada. Límites
iniciales revisables: 4 sockets por actor, 3.000 por proceso, una clase por socket,
un aviso pendiente por socket, una sincronización concurrente por cliente.
Son límites implementados y verificados funcionalmente; no capacidad o disponibilidad acreditadas.
**Scale/Scope**: 4 historias, 24 escenarios, 23 FR, 8 SC. Sin nuevas reglas de
matrícula, asistencia, calificaciones, grabaciones, chat externo o paneles generales.

## Constitution Check

Revisión del diseño frente a la constitución 2.0.0 adoptada en V05:

| Principio | Diseño y evidencia requerida | Resultado |
| --- | --- | --- |
| I. Incrementos | V01–V05; tareas/análisis antes del código | Fundamentos, gestión/chat/moderación y regresión local probados; cierre integral pendiente |
| II. Backend | Cuenta/sesión/rol y grupo/matrícula actuales en cada operación | Coordinador, operaciones HTTP y Socket.IO con revalidación verificados en regresión T076 |
| III–VII. Finanzas | Solo leer derecho original de 003 por contrato público | Sin cambios financieros ni aceptación de Izipay |
| VIII. Video | Ensayo YouTube, permisos propios y límite externo explícito | Alcance aprobado; reproducción real y evidencia pendientes |
| IX. Entornos | Harness aislado y datos ficticios, sin tocar `.env`/BD manual | API/PG aislados y ensayo humano T080 ejecutados; laboratorio humano detenido |
| X. Recuperación | Dump conjunto, restore aislado, accesos invalidados | [T077/T078 aprobados en laboratorio](evidence/recovery.md); D13 operativo pendiente |
| XI. Capacidad | Separar cuentas/activos/conexiones/mensajes/video | Recursos locales T079 medidos; capacidad combinada no aprobada, D10 pendiente |
| Arquitectura/costo | Un proceso/pool, fronteras públicas | Compatible para el alcance independiente |

C1 se resuelve como discrepancia de alcance por V05/enmienda 2.0.0; no como
protección demostrada. No hay excepción tácita o video protegido aprobado.
Antes de código, revisar tareas/contratos y realizar análisis. La aprobación del
responsable no sustituye validación académica cuando afecte evaluación.

## Project Structure

### Documentation (this feature)

```text
specs/005-clases-chat/
  spec.md
  video-feasibility.md
  plan.md
  research.md
  data-model.md
  video-gate.md
  contracts/{api,realtime,integration,ui,video}.md
  quickstart.md
  evidence/planning-review.{md,json}
```

La lista [tasks.md](tasks.md) organiza T001–T086: 80 tareas
completadas (T001–T038, T041–T080 y T084–T085), 6 pendientes. Gestión probada con API real, E2E y carreras; aceptación completa pendiente. [Matriz](verification.md) creada en T003; todavía no
acredita aceptación integral. Las filas probadas conservan su evidencia; G-V005 exige ensayo real.

### Source Code (repository root)

Contratos/persistencia, fixtures, permisos y participantes de oferta/matrícula/autores
ya implementados en T005–T013. T014–T017 añade coordinador, ledger, video no
configurado y composición. T020–T023 añade dominio/store/casos de uso y seis
entrypoints de gestión. T030–T031 añade class-queries y cinco lecturas HTTP;
T024–T026 añade gestión web y sus rutas por rol. Aula, chat automático, handlers y moderación ya implementados; estructura principal actual:

```text
apps/api/src/modules/classes/
  domain/{class-session,message,moderation}.ts
  application/{ports,commands,queries,chat,moderation,tickets,video}.ts
  public/{classes,errors}.ts
  infrastructure/{class-store,class-queries,chat-store,chat-queries,change-store,moderation-store,restriction-store,command-store,socket-tickets,socket-lifecycle,video-disabled,video-access}.ts
  entrypoints/http/classes.controller.ts
  entrypoints/http/video.controller.ts
  entrypoints/realtime/class-socket.ts
apps/api/src/infrastructure/database/classes-transaction.ts
apps/api/src/modules/academic-offering/public/classes-access.ts
apps/api/src/modules/enrollment/public/classes-access.ts
apps/api/prisma/migrations/0010_classes_chat/migration.sql
apps/api/tests/integration/classes-*.spec.ts
apps/web/src/features/classes/{api.ts,management-page.tsx,classroom.tsx,chat.tsx,video-player.tsx}
apps/web/src/app/classes-routes.tsx
apps/web/tests/e2e/classes-*.spec.ts
apps/web/tests/support/classes-fixture.ts
apps/web/playwright.classes.config.ts
ops/recovery/rehearse-classes.ps1
```

**Structure Decision**: dominio puro, puertos públicos sin SQL/Nest/Socket;
infraestructura implementa persistencia/transporte. AppModule y arranque componen
participantes y ciclo de vida. Web recibe capacidades desde `app`, sin imports
laterales de features. Autorización, sesión, proxy, CSP, errores e inventarios
de rutas se amplían de forma explícita y con regresión.

## Diseño y secuencia prevista

1. Revisar versión exacta de Socket.IO/compatibilidad; pruebas de fronteras,
   esquema y participantes públicos, con harness separado.
2. Coordinador con orden de locks, vigencia original y replay; probar inicios
   concurrentes y matriz por rol. Entrega independiente de gestión US1.
3. Chat durable: intención, cuota móvil, orden y cambios; HTTP para enviar/leer,
   historial cerrado y tombstones. Carreras antes del transporte persistente.
4. Tickets y Socket.IO solo para avisos; recuperación HTTP y degradación visible.
   No reenviar comandos automáticamente tras iniciar sesión.
5. Moderación y UI por rol: generaciones de sesión, conflictos y accesibilidad.
6. Regresión 001–004, upgrade/reinicio/restore y ensayo humano de lo disponible.
7. Implementar referencia/gestión/player según contrato del ensayo. Los tests
   locales pueden usar doble; emisión/reproducción YouTube y permisos propios
   requieren prueba real autorizada separada. Registrar límites externos,
   calidad/fallos y operación manual al finalizar antes de aceptar US2.

| Historia / requisitos | Diseño principal | Verificación prevista |
| --- | --- | --- |
| US1 / FR-001–004,013,018 | Estados/revisión, índice único parcial, ledger | Dos inicios, docente cambiado, replay/COMMIT incierto |
| US2 / FR-005–009 | Consulta vigente, referencia YOUTUBE_DEMO y player | Matriz exacta, límites externos y ensayo real pendiente |
| US3 / FR-010–015 | HTTP + cambios durables + avisos Socket.IO | Cuota, múltiples conexiones, gaps, reconexión/finalización |
| US4 / FR-016–020 | Tombstones, silencio por clase, auditoría | Respuesta tardía, carreras y aislamiento |
| Transversal / FR-021–023 | Generación UI, restore y evidencia separada | Teclado/móvil, cuentas cambiadas, recuperación/capacidad |

[Quickstart](quickstart.md) define matriz y comprobaciones; los comandos futuros
se marcan como tales, sin inventar ejecución o aceptación.

## Riesgos y puertas

Locks por clase serializan envíos/moderación y pueden limitar throughput. El
fanout de lecturas autorizadas consume BD; no dedicar una conexión por socket.
Medir antes de optimizar o añadir infraestructura. Un contador transaccional por
clase ordena commits; una secuencia global de PostgreSQL no basta como cursor.

No hay política de purga aprobada: no programar borrados. Medir crecimiento e
índices/backups. No mantener locks durante espera de red. No se pueden retirar
bytes ya autorizados/en tránsito; las nuevas decisiones se ordenan bajo locks y
la UI descarta proyecciones anteriores al cambio que ya observó. Documentar esa
frontera y probar que nuevas consultas/replays no recuperan texto ocultado.

D13 antes de demo persistente/publicación; D10 antes de afirmar capacidad.
G-V005 conserva la necesidad de evidencia de D07/D08 del ensayo. No se cierran pendientes de 001–004. 006/007 conservan
su [hoja de ruta](../../docs/planificacion/hoja-ruta-005-007.md), sin implementación.

## Complexity Tracking

La enmienda 2.0.0 aprobada delimita el ensayo; no se solicita excepción adicional.
Cambios durables en PostgreSQL y sockets sin texto evitan broker/replay privado.
La referencia de video versionada usa el mismo coordinador/ledger y no convierte
el backend en distribuidor de video. Cloudflare requiere otro incremento.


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
