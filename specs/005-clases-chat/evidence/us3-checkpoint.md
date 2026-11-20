# T061–T062 — Checkpoint US3: chat, historial y reinicio

2026-11-20, America/Lima. **60/86 tareas completadas** (T001–T038 y T041–T062).
Fuente local `234a47a993f32b4deb7ac71ab5816e9179c8ee91`. [Resultados, hashes y observaciones](t061-t062-results.json).
Sin push, CI o producción. Esta pasada añade ensayos y documentación; no cambia
código de producto, migraciones o hechos financieros de 003.

## Historial y persistencia verificados en T061

Cinco casos nuevos con HTTP/Socket.IO y PostgreSQL reales:

| Caso | Resultado observado |
| --- | --- |
| CH61A | Tras finish real, alumno vigente, docente actual y admin leen el mensaje confirmado y estado FINISHED. Nuevo SEND se rechaza para los tres. Fingerprint de clase/mensajes/eventos/receipts/auditoría no cambia por esas consultas/rechazos. |
| CH61B | Alumno de otro grupo, sin matrícula y docente anterior reciben 404 al historial finalizado; visitante 401. No hay datos ni cambios duraderos. |
| CH61C | Con diez mensajes en la ventana, el undécimo falla; replay confirmado sigue respondiendo 200. Antes y después de finish conserva diez mensajes y fingerprint, recupera commandId y no produce otro aviso en la ventana quieta observada. |
| CH61D | Historial FINISHED accesible en fin−1 μs. En fin y fin+1 μs se deniegan historia, replay y lookup propios. Socket abierto cierra y un ticket previo ya no concede reconexión. No se modifica Enrollment. |
| CH61E | Un proceso Node confirma mensaje, finaliza una clase y cancela otra; termina con SIGTERM/salida 0. Otro PID conserva los mismos estados y fingerprint, deniega reabrir/nuevo envío y recupera el replay como tombstone. Un ticket uniuso sin consumir del proceso anterior falla y uno nuevo permite conexión. |

CH61E usa composición real de clases en procesos separados y puertos efímeros
loopback. Se pausan solo workers ajenos (reserva/expiración/correo), como en el
harness existente; no se añade un controlador permisivo. El reloj SQL pertenece
al esquema de ensayo. Logs del proceso usan directorio privado propio; cada
fixture comprueba la huella financiera y limpia únicamente su esquema.

La ocultación de CH61E es un hecho SQL de fixture: comprueba persistencia y
proyección actual sin texto, no los comandos/UI futuros de moderación. El reinicio
es ordenado de la API; no prueba crash del servidor, reinicio PostgreSQL, restore,
cuarentena o invalidación de sesiones restauradas. Las sesiones vigentes sobreviven
al reinicio ordinario; los tickets y sockets efímeros se descartan.

La primera pasada dio 3/5: dos expectativas nuevas exigían 201 para replay.
El contrato vigente diferencia creación 201 y recuperación 200. Se corrigen las
expectativas, manteniendo 201 obligatorio para cada mensaje nuevo. La repetición
integrada da 174/174; informe inicial y final conservados por hash.

## Protocolo, recuperación y matriz acumulada

Chromium usa Vite del mismo origen → API Nest real → PostgreSQL primario.
Socket.IO 4.8.4 usa solo WebSocket, path `/api/v1/classes/socket.io`, namespace
`/classes`, Origin/cookie/ticket actual y uniuso. Solo circula `sync.required {}`;
el texto y comandos autorizados van por HTTP. Sin recovery automático de Socket.IO,
reenvío offline de mensajes o autoridad basada en pertenecer a una sala.

Snapshot inicial y deltas paginados aplican versiones/tombstones y cursor; aviso
perdido se recupera por sondeo visible de 5 s. Reconectar exige ticket nuevo y
delta, no otro snapshot automático. Logout/cambio de cuenta retira la generación,
borrador, intención y respuestas anteriores. Un POST incierto solo se resuelve
por lookup o reintento explícito de la misma intención.

| Condición | Evidencia propia y alcance |
| --- | --- |
| Envío/autor/rol/orden y rechazo inválidos | T045/T046, 45 contratos HTTP de T048 y CHUI01/CH59A/B; texto inerte y cuerpos cerrados. |
| Grupo propio/ajeno, matrícula/reserva/pendiente y rol | Matriz T042/T043 y acceso actual del coordinador; T059 dos grupos; CH61A/B finales. |
| Sesión revocada/idle/absoluta/authVersion, cuenta y docente anterior | T055–T058: Socket.IO real, sesión persistida y límites de identidad; nuevas decisiones denegadas y generación retirada. |
| Fin original de matrícula | T057, veinte cruces de T060 y CH61D: fin−1 μs, fin y fin+1 μs; no extensión de fechas originales. |
| Misma intención, otro digest, respuesta/COMMIT perdido | CH02–CH08/CH20, 16 de store, tres carreras de cuota/replay y CHUI02/CH59B/CH61C/E; resultado único consultable. |
| Pérdida de aviso, corte y reconexión | SY05/SY06 y CH59C con servidor real y fallos de transporte controlados: delta/orden/dedupe, ticket nuevo, foco/borrador sin POST. |
| Snapshot tardío, HIDE, generación y logout fallido | T058 y CHUI05; HIDE/MUTE son hechos de fixture mientras falten comandos de US4. No aceptan moderación. |
| Cuota/actores y cambios de acceso concurrentes | 25 carreras T060 con barreras y pg_blocking_pids; ambos órdenes, receipts/auditoría/eventos duraderos. Cambios de propietarios preparados por SQL no aceptan sus comandos. |
| BD inaccesible | CS06 corta TCP solo de API→PG; 503 sin contenido, cierra socket y conserva aceptación previa. No equivale a apagar/recuperar PostgreSQL. |
| Historial finalizado y reinicio | CH61A–E; lectura vigente, no nuevo SEND, estados terminales y tombstone duraderos. Restore pendiente. |

## Resultados y fuentes

| Verificación | Resultado |
| --- | --- |
| Build API, tipos y lint de soportes nuevos | PASS |
| Integración US3 ejecutada en este bloque | 174/174 |
| Nuevos casos de historial incluidos | 5/5 |
| Privacidad tras la matriz, mismo contenedor | 6/6 |
| Navegador chat del checkpoint T059/T060 | 18/18, sin repetición en esta pasada |

Las 174 se distribuyen en historial (5), chat HTTP (45), sync (47), Socket.IO (28),
sesión (8), carreras (25) y store (16). No se suman ejecuciones superpuestas.
La matriz actual repite los contratos de T042–T044 y las carreras de T060.
[T055/T056](t055-t056.md), [T057/T058](t057-t058.md) y [T059/T060](t059-t060.md)
conservan sus resultados, correcciones y límites. Se verifican sin cambios los
30 archivos fuente asociados a esos checkpoints, aplicando la versión más reciente
de cada hash. Las 948 unitarias API y 846 web son del checkpoint previo, no repetidas
aquí. Tampoco se repiten los 62 E2E totales, toda integración o GitHub Actions.

Comandos dentro del [harness aislado](implementation-environment.md), tras generar
y compilar API:

```sh
npm exec --workspace @academia/api -- vitest run tests/integration/classes-history.spec.ts tests/integration/classes-chat.spec.ts tests/integration/classes-sync.spec.ts tests/integration/classes-socket.spec.ts tests/integration/classes-session.spec.ts tests/integration/classes-chat-races.spec.ts tests/integration/classes-chat-store.spec.ts --maxWorkers=1
npm exec --workspace @academia/api -- vitest run tests/integration/secret-redaction.spec.ts --maxWorkers=1
```

## Recursos observados: laboratorio de dos sockets

Muestras puntuales del proceso de API mediante IPC. RSS/heap están en bytes;
pool muestra total/ociosas/en espera. TCP incluye keep-alive HTTP y WebSocket,
no equivale al número de sockets de clase. La última fila pertenece al proceso
nuevo; no es una comparación con memoria estabilizada o GC controlado.

| Momento | Sockets clase observados | RSS bytes | Heap usado bytes | Pool total/ociosas/espera | TCP |
| --- | ---: | ---: | ---: | --- | ---: |
| before-restart-without-class-sockets | 0 | 163074048 | 51483648 | 1/1/0 | 2 |
| before-restart-with-two-class-sockets | 2 | 163336192 | 53818360 | 1/1/0 | 4 |
| after-restart-without-class-sockets | 0 | 159961088 | 52849808 | 1/1/0 | 2 |

No se miden pico de memoria, latencia/throughput, duración de carga, tamaño de
BD/WAL, reproducciones, generador externo o costo VPS. Son tres observaciones
de una prueba funcional, no una evaluación de capacidad. **15.000 cuentas y 2.500
concurrentes siguen como metas no alcanzadas**, sujetas a D10 y al spec 007.
Presupuesto S/300 y D13 conservan sus decisiones/ensayos pendientes.

## Aceptación acotada

Con esta matriz y los checkpoints vinculados se acreditan **US3.1–US3.6**, además
de **FR-010, FR-011, FR-012, FR-015 y SC-004**, en automatización propia. FR-011
acredita la cuota funcional, sin convertirla en cifra de capacidad ni cerrar T079.
El resto de requisitos mantiene su estado: FR-013/014/018–023 tienen evidencia
parcial de chat, pero faltan moderación o verificaciones transversales.

**SC-005/006/007/008 siguen pendientes**: moderación real, restore y accesos
restaurados, observación humana consentida y capacidad/costo. SC-002 mantiene
su matriz global pendiente; SC-003 y G-V005 requieren reproducción YouTube real.
T039/T040 continúan externos. No se acepta US4, US2 completa, US1.4 o el spec 005
por este checkpoint. No se publica en producción ni se implementa 006/007.

Siguiente bloque: **T063–T064**, escribir pruebas previas de reglas/API/PG y UI
de moderación. La implementación de sus comandos y controles empieza después.
