# Comparación de CPU de PostgreSQL con 100 VU

Fecha de publicación UTC: 2026-11-29T03:54:19.598Z. **La ejecución con dos CPU no aprobó conjuntamente el recorrido de 100 VU y sus referencias provisionales.**
[Datos completos](recursos-postgresql.json).

## Método

Dos ejecuciones nuevas y secuenciales: `enrollment-load-1ff81242193e` y `enrollment-load-46e9a8e3f406`.
Se comprobaron hashes iguales de código, escenario y Compose base, versiones,
pool 10 y parámetros de hashing. La única diferencia configurada es la cuota CPU
de PostgreSQL: 1 → 2; memoria 512 MiB. API: 2 CPU/1 GiB. Generador: 1 CPU/512 MiB.
Cuotas efectivas verificadas en Docker. El override es
[compose.pg2.yml](../../../load-tests/enrollment/compose.pg2.yml).
No equivale a dos máquinas dedicadas: API, BD y generador comparten laptop/VM.
Ambas ejecuciones usan 180 s de gracia de arranque para compilar, sin relajar
los umbrales de carga. El intento `enrollment-load-2a47a46b1ce2` agotó el plazo
anterior antes de k6: se conserva como incidente de preparación en JSON y no se
cuenta como una prueba de capacidad.

Rampa de 20 s, meseta de 60 s y descenso de 10 s, salvo aborto. Login real,
catálogo, preview, admisión, sondeo de confirmación, repetición idempotente y
lectura de orden propia. Datos nuevos de igual estructura, un curso con diez grupos de diez
cupos; no hubo pagos ni llamadas externas. SQL se verifica con la API detenida.

## Resultado

Tiempos p95 en milisegundos. SQL final puede incluir confirmaciones posteriores
al aborto del cliente; no sustituye el recorrido completo.

| PostgreSQL | Login completado | Confirmadas k6 | Confirmadas SQL | Login p95 | Lectura p95 | Confirmación p95 | Recorrido | Referencias |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 CPU | 69 | 3 | 36 | 4946.58 | 3872.93 | 10859.40 | No | No |
| 2 CPU | 100 | 53 | 100 | 3450.54 | 2814.12 | 30885.20 | No | No |

| PostgreSQL | Cola máxima | Espera pool máxima | Locks en espera máximos | Usuarios recientes máximos | Invariantes SQL aprobadas |
| --- | --- | --- | --- | --- | --- |
| 1 CPU | 31 | 69 | 3 | 92 | No |
| 2 CPU | 72 | 76 | 5 | 100 | Sí |

El resultado global SQL también exige completar las 100 reservas. Un valor
negativo no significa por sí solo sobreventa o duplicados; los controles
individuales están en el JSON.

- **1 CPU:** SQLSTATE 55P03 (LOCK_USER); HTTP 503 (other). Aborto del cliente: Falló request-status; conservar resultados.
- **2 CPU:** sin fallos registrados en failures.jsonl. Aborto del cliente: Reserva sin confirmar en 30 segundos.

| PostgreSQL | Muestras CPU BD | CPU BD media % | CPU BD máxima % | CPU API media % | CPU API máxima % |
| --- | --- | --- | --- | --- | --- |
| 1 CPU | 3 | 78.45 | 87.98 | 173.38 | 192.63 |
| 2 CPU | 9 | 98.00 | 107.83 | 129.34 | 170.05 |

CPU 100 % equivale aproximadamente a un núcleo. Con cuota de dos núcleos,
100 % no implica saturación de la cuota. El muestreo puntual no demuestra
saturación sostenida y el monitor comparte el pool, añadiendo trabajo.

Usuarios recientes significa actividad en los últimos 15 s, no actividad
continua acreditada de todos durante la meseta. Los umbrales siguen siendo:
login p95 < 3 s, lectura < 1 s, admisión < 3 s, confirmación < 10 s;
100 logins, confirmaciones y replays; checks sin fallos y errores inesperados < 1 %.
No se relajaron para aprobar. Las interrupciones, checks y umbrales incumplidos
están conservados en JSON. Percentiles de pruebas abortadas son parciales;
no se calcula una mejora porcentual general.

## Decisión

No aumentar todavía los usuarios. Investigar el tiempo de transacciones, locks y espera del pool con un diagnóstico acotado; más CPU no ha resuelto por sí sola el criterio de aprobación.

No se incorpora caché ni balanceador con este experimento. No se evaluó una
caché con invalidación ni réplicas coordinadas: no se puede afirmar que sean
necesarias o innecesarias para la capacidad objetivo. Los datos de cupos,
pagos y permisos siguen revalidándose transaccionalmente. El cambio de CPU
afecta solo los proyectos aislados de prueba, no la configuración de producción.

Quedan pendientes 2500 concurrentes en matrícula, 500 en clases y el escenario
ampliado con pagos simulados y población representativa. Una ejecución por
configuración no demuestra causalidad exclusiva ni estabilidad repetida.
La prueba anterior `enrollment-load-372a10b8535a`, sin resumen final, continúa
excluida de los resultados aprobados. Los volúmenes se conservan para auditoría.
Reproducir siguiendo la [guía](../../../load-tests/enrollment/README.md).
