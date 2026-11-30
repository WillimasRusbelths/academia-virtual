# Lecturas: menos trabajo bajo bloqueos de oferta

**El recorrido de 100 VU todavía no aprueba conjuntamente todas sus referencias.** [Datos completos](lecturas-bloqueos.json).
Fecha UTC: 2026-11-29T21:13:09.156019+00:00. Objetivos 2500 matrícula / 500 clases pendientes.

## Cambio y garantías

Se mantuvo el protocolo de locks y su orden. El [coordinador](../../../apps/api/src/infrastructure/database/enrollment-transaction.ts)
separa raíces de oferta y recursos financieros: READ bloquea curso/grupo una sola
vez, redescubre las referencias financieras bajo esas raíces y bloquea los recursos
financieros en orden canónico. Conserva el recheck final y captura el reloj después
de todos los locks. Los locks siguen retenidos hasta COMMIT; no se liberan antes.
WRITE conserva raíces antes de recursos financieros y su mismo protocolo.

Si el descubrimiento READ no contiene ningún recurso salvo la cuenta del actor,
se omite la pasada de estabilización vacía, pero permanece el recheck final: si
aparece una raíz o referencia nueva, se hace rollback y se usa el presupuesto de
reintentos existente. La autorización previa al descubrimiento no se omite.

[Consultas de referencias](../../../apps/api/src/modules/enrollment/infrastructure/queries.ts):
una CTE obtiene IDs de órdenes, cursos y grupos de sus items en vez de dos viajes
SQL cuando hay órdenes. La oferta se resuelve por su participante público.
La versión final usa UNION para separar alumno, orden propia y grupos, evitando
el filtro OR con EXISTS correlacionado por cada orden. La consulta conserva todos los grupos de cada orden, aunque la página seleccione
solo uno, e incluye historial y órdenes de terceros que afecten al inventario.
Solo se reconstruyen referencias; no se reutilizan hechos de cupo, precios ni
autorización entre peticiones. No se introduce caché ni se cambian endpoints.

## Validación de concurrencia

- 27 controles unitarios/lifecycle/arquitectura aprobados;
  compilación y lint/capas correctos.
- 228 casos PostgreSQL/diagnóstico aprobados para el coordinador
  y la primera CTE con OR; después del cambio final a UNION se aprobaron
  51 casos de consultas/persistencia/HTTP, superpuestos con
  esa suite. Los 228 no se presentan como otra repetición completa
  sobre UNION ni se suman los 51 como casos nuevos.
  Incluyen prioridad, último cupo, rollback, revocación, expiración, HTTP,
  estabilización de referencias y reloj después de bloqueos.
- RQ01d observa un escritor realmente bloqueado por el lector hasta terminar su
  inventario: antes hay un cupo libre y después una reserva confirmada. Verifica
  una sola adquisición de cada familia de raíces sin acortar su protección.
- RQ01e comprueba que una página de un grupo siga esperando el lock de otro grupo
  de la misma orden multigrupo. No pierde la clausura de referencias financieras.
- El control EF de descubrimiento vacío verifica tres abortos sin publicar un
  resultado cuando aparece una raíz en el recheck. No se relajan seguridad,
  presupuesto, reloj, idempotencia, límites de cupo o escritura de pagos.
- No se recalculó cobertura: los reportes anteriores mantienen fecha y revisión.
- El primer ensayo tuvo 227/228 aprobados: EH02 no recibió el objeto esperado
  al consultar la solicitud confirmada. Se conservó el fallo. La reproducción
  HTTP aislada con diagnóstico pasó 4/4 sin errores SQL registrados; no se
  confirmó su causa. Se retiró esa instrumentación temporal, se añadió una
  aserción explícita de HTTP 200 y se repitió la suite completa antes de la carga.
  El resultado favorable posterior no convierte el fallo inicial en aprobado.
- La base aislada reutilizada para regresiones terminó con salida 137 y OOM=false
  al cerrarse tras las pruebas. Los resultados ya estaban guardados. No se usa
  ese cierre como evidencia de recuperación ni cambia el SQL final de la línea
  base, registrado antes de reutilizar el entorno para schemas de prueba.

## Comparación nueva con 100 VU

Ejecuciones `enrollment-load-8032dc90fdf5`, `enrollment-load-c00596ec0b81` y `enrollment-load-06dd14de5844`: API 2 CPU/1 GiB, PG 2 CPU/512 MiB,
k6 1 CPU/512 MiB, pool 10. Versiones, hashing, instrumentación, perfil y Compose
iguales; hashes comprobados. Solo cambiaron los dos archivos de producto citados.
Un curso con diez grupos de diez cupos, cuentas/intenciones nuevas por ejecución;
no hubo pagos ni llamadas externas. Rampa 20 s, meseta 60 s y descenso 10 s salvo
aborto. SQL final se verifica con la API detenida antes de reutilizar el entorno.

Tiempos p95 en milisegundos. Las confirmaciones SQL finales pueden ser posteriores
al aborto del cliente y no sustituyen confirmaciones observadas oportunamente.

| Variante | Confirmadas k6 | Confirmadas SQL | Login p95 | Lecturas p95 | Confirmación p95 | Recorrido | Referencias |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Antes | 98 | 100 | 3185.79 | 1880.11 | 29246.45 | No | No |
| Raíces + CTE OR | 16 | 68 | 7248.67 | 5607.81 | 29585.00 | No | No |
| Raíces + CTE UNION | 36 | 43 | 5422.22 | 4231.29 | 30565.50 | No | No |

| Variante | Consultas catálogo mediana / máximo | Consultas estado mediana / máximo | Estado espera pool acumulada p95 ms | Espera UPDATE curso background p95 ms |
| --- | --- | --- | --- | --- |
| Antes | 39 / 39 | 23 / 37 | 1547.63 | 780.96 |
| Raíces + CTE OR | 34 / 34 | 22 / 32 | 4753.04 | 622.19 |
| Raíces + CTE UNION | 34 / 34 | 22 / 32 | 2957.11 | 649.93 |

Las cuentas de consultas incluyen guarda, actividad de sesión y lectura, no solo
el inventario. Los percentiles de pruebas abortadas excluyen solicitudes sin
completar; no se calcula una mejora porcentual global. `background` incluye
despacho y otros trabajos/monitor. El tiempo de una consulta de lock incluye
espera y planificación, no es tiempo exclusivo del motor.

La variante intermedia con OR redujo el catálogo de 39 a 34 consultas, pero la
carga empeoró: solo 16 confirmaciones observadas por k6, con 68 finales en SQL.
No se declara una mejora por bajar el conteo. Se conserva ese intento adverso.
Después se compararon las búsquedas con los mismos datos mediante EXPLAIN ANALYZE
y comprobación de referencias equivalentes. El JSON conserva costes estimados,
tiempos del motor y tiempos observados por el cliente; no se confunden ni se
usan como prueba de capacidad. No se detectó compilación JIT en esos planes.

## Decisión

No aumentar la carga: los umbrales incumplidos se conservan; el trabajo repetido se redujo pero eso no acredita el objetivo de latencia.

La variante final tampoco mejoró la línea base: hubo 36 confirmaciones observadas
por k6 y 43 finales en SQL, frente a 98 y 100 antes del cambio. Quedaron 57
solicitudes pendientes al detener la API; no se consideran confirmaciones futuras.
La confirmación p95 observada fue 30,57 s frente a 29,25 s. No hubo sobreventa,
duplicados ni precios inválidos en las reservas creadas. El resultado funcional
global falla por incompletitud. Este cambio queda como experimento local con
corrección cubierta, sin aprobación de rendimiento ni despliegue a producción.

Una ejecución por variante no demuestra causalidad exclusiva ni estabilidad.
No se incorpora caché ni balanceador. El experimento reduce viajes SQL bajo los
locks existentes; no prueba que caché o réplicas sean necesarias o innecesarias.
Siguen pendientes la capacidad objetivo, la mezcla con pagos simulados,
población representativa y la prueba separada de 500 usuarios en clases.
Los contenedores se detuvieron y los volúmenes se conservan.
