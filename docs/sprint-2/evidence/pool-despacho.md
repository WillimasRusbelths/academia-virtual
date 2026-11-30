# Diagnóstico del pool y despacho de reservas

**No aprobó conjuntamente el recorrido y sus referencias provisionales con 100 VU.** [Datos completos](pool-despacho.json).
Fecha UTC: 2026-11-29T04:21:53.644226+00:00. Escenario local, no capacidad de producción.

## Hallazgo e intervención

La línea base instrumentada separa catálogo, preview, admisión, estado y orden.
En `request-status`, p95 de espera acumulada de conexiones fue
**3060.01 ms**, frente a p95 HTTP interno
**3467.45 ms**. No se suman/restan percentiles para
calcular un porcentaje. Hubo esperas de cuentas y cursos; el confirmador comparte
pool con guardas de sesión y lecturas. La concurrencia produce esperas de pool y
locks; esto no identifica por sí solo una sentencia lenta o causa exclusiva.

Se implementó [afinidad acotada de conexión](../../../apps/api/src/infrastructure/database/account-connection.ts)
para el [despachador](../../../apps/api/src/modules/enrollment/infrastructure/dispatch.ts):
una conexión del mismo pool durante hasta ocho decisiones o 250 ms evaluados
entre transacciones. La operación activa termina aunque supere ese plazo.
Después devuelve la conexión y vuelve a competir por el pool. No reserva una
conexión permanente ni abre un pool adicional. Cola vacía o fallo conservan
la espera de 250 ms; entre decisiones se cede el event loop.

Cada reserva conserva BEGIN/COMMIT propios, mutex durable `DispatchState`,
orden de admisión, locks canónicos, revalidación, token temporal y auditoría.
No se comparten filas, autorización, precios ni tokens entre reservas. Rollback
devuelve la conexión física antes de cualquier reintento; conexión rota se
destruye. Se mantiene el presupuesto de tres intentos ante abortos conocidos,
sin reintentar commit ambiguo. Shutdown espera la decisión y la devolución del lote.

## Comparación con 100 VU

Ejecuciones `enrollment-load-1e147f223a77` y `enrollment-load-ef4736228b76`. Ambas: API 2 CPU/1 GiB, PG 2 CPU/512 MiB,
k6 1 CPU/512 MiB, pool 10 y hashing iguales. Se comprobaron hashes iguales del
escenario, Compose y clasificadores; las fuentes de despacho/transacciones
cambian deliberadamente. La línea base no guardaba hashes de los dos archivos
de infraestructura adicionales; la variante nueva sí los registra.
No cambian los límites ni la rampa 20 s / meseta 60 s / descenso 10 s salvo aborto.
Un curso con diez grupos de diez cupos y cien cuentas nuevas por ejecución.

Tiempos p95 en milisegundos. SQL final se obtiene con la API detenida y puede
incluir confirmaciones posteriores al aborto del cliente.

| Variante | Logins | Confirmadas k6 | Confirmadas SQL | Login p95 | Lectura p95 | Confirmación p95 | Recorrido | Referencias |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Antes | 100 | 30 | 100 | 5162.79 | 4033.32 | 30534.50 | No | No |
| Lote acotado | 100 | 72 | 100 | 2396.60 | 2238.67 | 27890.50 | No | No |

| Variante | Estado HTTP interno p95 | Estado espera pool acumulada p95 | Transacción estado p95 | Adquisición background p95 | Cola pool máxima | Cola reservas máxima |
| --- | --- | --- | --- | --- | --- | --- |
| Antes | 3467.45 | 3060.01 | 255.57 | 865.04 | 79 | 82 |
| Lote acotado | 2078.93 | 1820.49 | 212.10 | 647.79 | 74 | 65 |

La métrica transaccional agrega las transacciones de guarda/aceptación de sesión
y lectura asociadas a la operación. `background` incluye despacho y otros
trabajos/monitor; no equivale exclusivamente a confirmación. Los bloqueadores
se muestrean sin texto SQL, parámetros, PID o referencias de cuentas. Su clase
es la última consulta observada y puede estar entre sentencias. Ver JSON.
Un contador SQL correcto no sustituye confirmaciones oportunas del cliente.
Percentiles de ejecuciones abortadas están truncados; no prueban una mejora
porcentual general. La instrumentación añade trabajo y comparte conexiones.

En esta pareja, login p95 pasó de 5162.79 a 2396.60 ms
y admisión de 3670.72 a 1707.06 ms;
en la variante nueva ambos cumplen 3000 ms. Lecturas y confirmación siguen por
encima de sus referencias. Se conserva el ajuste como mejora parcial, sin
afirmar estabilidad repetida ni aprobación de capacidad.

La espera de `background/sql/LOCK_UPDATE_AcademicCourse` no desapareció:
p95 308.62 →
716.33 ms, suma de duraciones
8283.24 →
19481.25 ms.
En la variante nueva aumentó; los períodos observados también son distintos.
Son 100 adquisiciones por variante, pero no es tiempo exclusivo del motor:
incluye espera/planificación. Este es el siguiente punto a aislar: los lectores
toman SHARE sobre cursos/grupos y el confirmador necesita UPDATE. No se eliminan
esos locks, ni se introduce caché, para disimular el costo de consistencia.

## Verificación

- 27 controles unitarios/lifecycle/arquitectura aprobados.
  Incluyen commits separados, liberación ante rollback, presupuesto, commit
  ambiguo, conexión rota, cierre y límites de ocho decisiones/250 ms.
- 225 casos PostgreSQL/diagnóstico aprobados en esta revisión:
  reservas, admisión, prioridad, último cupo, rollback, expiración, revocación,
  consultas, HTTP y fronteras temporales. El control nuevo con PG verifica dos
  IDs transaccionales y tokens distintos compartiendo una conexión física.
- Compilación y lint/capas aprobados. En el desarrollo se corrigieron un
  argumento señalado por lint, el cierre antes de un yield y el reloj del control
  temporal. Una ejecución de lint agotó 15 s bajo carga de validación y se repitió
  con margen de 60 s; no se relajaron criterios de negocio ni umbrales de k6.
- No se recalculó cobertura ni se presenta la cobertura anterior como nueva.
- Tras las regresiones, la BD aislada terminó con salida 137 y OOM=false durante
  el cierre. Los 225 resultados ya estaban registrados; no se presenta ese cierre
  como prueba de recuperación. Las verificaciones SQL de carga se conservan por
  separado, anteriores a la reutilización de esa BD para schemas de regresión.

## Decisión

No subir la carga. El ajuste no cierra rendimiento: continuar con el costo y la contención del protocolo de lecturas/escrituras, conservando esta evidencia.

No se implementó caché ni balanceador. Este experimento evalúa planificación
de conexiones del confirmador, no prueba caché ni réplicas. Siguen pendientes
2500 concurrentes en matrícula, 500 en clases, población representativa y pagos
simulados en la mezcla ampliada. No hubo cobros ni servicios externos.
Los proyectos se detuvieron y conservaron sus volúmenes.
