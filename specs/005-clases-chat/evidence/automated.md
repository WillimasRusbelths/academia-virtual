# T075–T076 — Regresión automatizada transversal

2026-11-21, America/Lima. **74/86 tareas completadas** (T001–T038 y T041–T076).
Fuente local `5563a5cf9182b1a49bda1f637966ba010ef4e32c`; base `d79f375`. [Resultados y hashes](t075-t076-results.json).
Sin push ni GitHub Actions: estos resultados corresponden al laboratorio local.

## Configuración corregida

API ofrece `typecheck:classes` y `test:integration:classes`; esta última es una
selección enfocada para diagnóstico y no reemplaza la regresión completa.
El chequeo de tipos incluye la configuración Vitest. Web incluye por patrón
todos los soportes y E2E de clases: faltaba `classes-chat.spec.ts` en el listado
anterior. Lint incluye todas las configuraciones Playwright. No cambian reglas
de negocio. La selección de unitarias API incorpora también los cuatro contratos
existentes de matrícula omitidos antes; lint API incorpora la configuración Vitest.
No cambian permisos,
dependencias o migraciones.

El workflow conserva los 14 grupos E2E de 000–005, unitarias/arquitectura,
compatibilidad SMTP/Argon2 y las suites integrales API/PG de 001–004.
Regenera ambos clientes Prisma y ejecuta integración con un worker, como en esta
pasada local. Las migraciones siguen antes de iniciar API/web; las pruebas de
video se identifican como simuladas. El YAML no se ejecutó en GitHub.
El timeout pasa de 60 a 180 minutos para dar margen a la regresión ampliada:
son 3810 casos de integración, más los 14 grupos E2E
secuenciales; solo oferta académica comprende 168 casos de navegador.
Las pasadas integrales históricas ya tardaban 24,5–28 minutos solo en integración,
antes del chat/moderación completos y de los E2E restantes.
Es un límite del job, no un tiempo de respuesta del producto ni una duración de
GitHub Actions medida. No se ha consumido una ejecución remota.

## Entorno y ejecución

Laboratorio Compose aislado, PostgreSQL 16.14, Mailpit 1.31.3, Node 22.23.1,
npm 10.9.8; TypeScript 6.0.3, Vitest 5.0.2, Playwright 1.63.0 y Socket.IO 4.8.4
del lockfile. Chromium 153.0.8010.12; el ID de imagen queda
en el JSON. La primera pasada quedó interrumpida sin informe final y no se cuenta
como aprobada. Para reanudar se construyó una imagen local derivada del navegador
del laboratorio: compara el lockfile byte por byte, conserva las dependencias
instaladas y copia las fuentes actuales dentro de Linux. Prisma y API/web se
regeneran/compilan en esa imagen; evita el costo de lectura del montaje Windows.
La única modificación posterior de pruebas es la de privacidad, montada en solo
lectura desde el commit indicado. El código de aplicación permanece idéntico
a la imagen; los diez lotes que no incluyen esa prueba conservan fuentes y
resultados verificados, sin repetirlos ni sumarlos otra vez.
Las fixtures crean esquemas aislados y aplican migraciones reales con rol owner;
la aplicación usa el runtime restringido. No se migra una BD de producción.

Lint/build completos; seis chequeos de tipos de API/web para matrícula,
materiales y clases; `probe:migrate` y `probe:check`; unitarias completas de ambos
workspaces; integración API completa con `--maxWorkers=1`; compatibilidad
Argon2/SMTP; y los 14 grupos Playwright con un worker por grupo y cero retries.
El proceso principal conserva el orden del workflow. Materiales y clases se ejecutan, uno tras otro, en
un segundo contenedor mientras avanza ese proceso: loopback, logs y esquemas
por caso separados, sin interacción con el correo de los otros grupos. Antes
de lanzar el segundo runner se comprueban aislamiento y recursos (8 CPU, 6,74 GiB;
el runner activo ocupaba aproximadamente 844 MiB). Sus informes aprobados se
reutilizan en el proceso principal y se cuentan una sola vez. El CI configurado
sigue siendo secuencial; esta coordinación local no es una prueba de carga.
La integración se reparte en lotes de hasta 15 archivos, sin alterar pruebas:
se verifica que el inventario final sea exactamente el de la suite completa,
sin duplicados u omisiones. Cada lote tiene su informe y hash, además del agregado.
Los informes JSON/logs quedan privados, sin adjuntar cookies, tickets o cuerpos.
Se desactivan trazas, capturas y video. Infraestructura usa una configuración
privada que conserva sus pruebas y arranca Vite actual en loopback. La
configuración privada usa ESM (`.mts`) y una carpeta absoluta de
resultados, porque esa configuración vive fuera del árbol del proyecto. Los
intentos de configuración previos no produjeron resultados de pruebas y sus
logs se conservan por separado.
Los otros
grupos utilizan sus configuraciones del repositorio y las fixtures de cada
archivo: recorridos de negocio con API/PG reales y ensayos UI aislados con
respuestas controladas para errores, foco y recuperación. No todos los E2E
constituyen por sí solos una validación completa del backend.

Esto valida código en Linux/Compose; no equivale a ejecutar todo el workflow
remoto o desplegar el MVP. La revisión local conserva
el orden de migraciones del workflow; upgrade/restore ampliados son T077/T078.

## Resultados

| Comprobación | Aprobadas |
| --- | ---: |
| Unitarias y arquitectura API | 987 |
| Unitarias web | 884 |
| Integración completa API/PG/HTTP/Socket.IO | 3810 |
| Subconjunto de clases incluido en integración | 654 en 28 archivos |
| Privacidad incluida en integración | 6 |
| Argon2/SMTP | 2 |
| E2E completos | 649 |

No se suman subconjuntos a sus totales. Cero fallos/omisiones en los informes
aprobados; los E2E además tienen cero flaky y cero reintentos.

El primer intento del lote 7 tuvo 258 aprobadas y un fallo de entorno:
`spawnSync openssl ENOENT`. El runner derivado del navegador no incluía ese
ejecutable; el Dockerfile API utilizado por CI sí instala OpenSSL. La siguiente
repetición detectó además la ausencia de su configuración estándar, antes de
alcanzar la comprobación TLS. Se copiaron binario/configuración desde la imagen
API local, con origen y hashes registrados; se comprobó la generación del
certificado y la suite de correo aislada (25/25) antes de repetir
el lote completo. La herramienta se añadió al PATH del ejecutor privado y su
configuración se monta en la ruta estándar. No cambió producto o aserciones,
ni se desactivó `rejectUnauthorized`. Se repitió el lote 7 completo; se conservan
los seis lotes anteriores aprobados con la misma imagen/fuentes. El informe
inicial queda separado y no se suma al total final. Las fixtures siguen usando
esquemas aislados; la continuación se ejecuta en un nuevo contenedor de pruebas.

El lote 11 también reveló un problema de aislamiento del verificador de
privacidad: leía registros previos válidos de otras familias como si hubieran
sido emitidos por identidad. Se conserva el contenido del prefijo anterior y se
validan todos los registros nuevos del recorrido, incluidos worker y CLI.
La suite deja deliberadamente un registro previo de clases para reproducir el
caso; sus seis comprobaciones y listas estrictas de campos/acciones se mantienen.
Además, SMTP/CLI deben aportar registros nuevos, evitando positivos por datos
anteriores. Lint y seis casos aislados pasan antes de repetir el lote 11 completo.
El fallo inicial y sus hashes quedan registrados; no se contabiliza como aprobado.

| Grupo E2E | Aprobadas |
| --- | ---: |
| infrastructure | 5 |
| identity | 21 |
| registration | 14 |
| first-admin | 14 |
| admin-users | 20 |
| password-reset | 36 |
| security | 28 |
| profile | 8 |
| accessibility | 56 |
| login-timing | 1 |
| academic-offering | 168 |
| enrollment | 160 |
| materials | 42 |
| classes | 76 |

## Q01–Q16: alcance comprobado

| Escenario | Evidencia actual y límite |
| --- | --- |
| Q01 | Gestión HTTP/store y carreras de inicio: una LIVE, conflictos/replay, identidad del grupo. |
| Q02 | Transiciones/replay y `classes-history` con procesos separados; no emisión automática. Upgrade ampliado sigue T077. |
| Q03 | Matrices de autoridad, acceso, video/tickets/socket y moderación; roles propios/ajenos/anteriores. Reproducción externa no evaluada. |
| Q04 | Límites originales ±1 μs, revocación/reasignación, sesión abierta y denegación de nuevas decisiones propias. |
| Q05 | Texto/cuota/Unicode/XSS inerte y carreras SEND; UI con texto literal. |
| Q06 | Ledger/digest, replay/lookup, commit perdido simulado y rollback; sin nueva intención automática. |
| Q07 | Snapshot/delta/paginación/reconexión y HIDE sin SEND posterior, avisos perdidos controlados. |
| Q08 | Finalización contra SEND/replay, historial vigente de solo lectura; órdenes con barreras PG. |
| Q09 | HIDE contra lectura/replay; proyección actual y tombstones dominan respuestas tardías. |
| Q10 | MUTE/UNMUTE con dos conexiones y competencia SEND; otra clase no hereda silencio. |
| Q11 | Tickets uniuso/expirados/origen/sesión, liberación de plazas y lectura pasiva. |
| Q12 | Caída TCP/BD, límites funcionales y reinicio con recuperación de confirmados. Lector lento y medición ampliada de recursos siguen T079; no capacidad demostrada. |
| Q13 | Logout/cambio de generación/cuenta, fetch/socket pendientes y error logout. Automatización, sin observación humana. |
| Q14 | Auditorías de clases y 001–004, rollback, denegaciones atribuidas, DTOs/errores y seis pruebas globales de redacción de secretos. |
| Q15 | Persistencia y schema probados; upgrade desde 0009 y restore cifrado ampliados permanecen pendientes T077/T078. |
| Q16 | Referencia/revisión/replay/retirada, permisos y player doble con teardown/CSP/generaciones. YouTube real pendiente T039/T040/T081. |

Las matrices de integración de rutas, restricciones y Socket.IO usan API y
PostgreSQL reales, con fallos de red controlados. Los recorridos de negocio E2E
se complementan con UI aislada; las respuestas simuladas no acreditan permisos
del backend. SMTP se comprueba contra Mailpit, sin entrega externa. Cuentas,
mensajes y pagos son sintéticos; el player usa un doble local.
No se prueban emisión OBS, acceso externo al enlace conocido,
revocación por YouTube ni calidad audiovisual. Ninguna aceptación pendiente
se eleva automáticamente por pasar una regresión.

## Pendientes y siguiente bloque

Siguiente **T077–T078**: ampliar el laboratorio de upgrade/reinicio y ejecutar
restore cifrado aislado, conservando mensajes, ocultación, silencio, secuencias y
recibos e invalidando accesos restaurados. Después T079 y revisión T084/T085.
T039/T040, G-V005, humanos T080/T081, D13 externo T082 y capacidad/rúbrica D10
T083 siguen pendientes. No se acreditan 15.000 cuentas, 2.500 concurrentes,
costo S/300, WSS/VPS o producción. Cloudflare sigue fuera del MVP; 006/007 no iniciados.
