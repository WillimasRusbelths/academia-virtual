# Despacho y consultas de reservas: comparación de 100 VU

2026-11-27, America/Lima. **El experimento C tampoco completó el recorrido de 100 VU; la capacidad sigue sin aprobar.**
[Datos y verificaciones JSON](optimizacion-reservas.json).

## Cambios implementados

- [Despacho](../../../apps/api/src/modules/enrollment/infrastructure/dispatch.ts): después de
  una decisión continúa en otro turno del event loop; conserva 250 ms al quedar
  vacío o fallar. Cada transacción se espera antes de iniciar la siguiente.
- [Consultas](../../../apps/api/src/modules/enrollment/infrastructure/queries.ts): inventario
  por página en una sentencia parametrizada y omisión de consultas de referencias
  vacías. El `Map` del inventario solo organiza el resultado de esa lectura; no
  almacena respuestas entre peticiones ni introduce una caché.
- [Lecturas transaccionales](../../../apps/api/src/infrastructure/database/enrollment-transaction.ts):
  bloqueo de cursos/grupos, redescubrimiento financiero bajo esas raíces, locks
  financieros canónicos, recheck final y reloj. Si cambia una raíz, conserva
  rollback/reintento y el presupuesto original. WRITE conserva su protocolo.

Se conservan mutex durable, secuencia de admisión, locks, revalidación de permisos,
token temporal, precios, cupos e idempotencia. No cambian el perfil k6, su sondeo,
cuotas, pool, hashing ni referencias de latencia. Se cambió primero solo despacho
(A), después se redujeron viajes SQL (B) y luego se estabilizó READ (C).
B abortó dos veces por catálogo; la repetición diagnóstica registró HTTP 503,
42 rollbacks y ningún error SQL. La prueba RQ01c verifica una reserva confirmada
mientras el lector espera el curso, con inventario posterior y sin rollback si
las raíces no cambian. Los intentos adversos se conservan.

## Resultado observado

Cada ejecución configura 100 VU, cuentas/intenciones propias y datos de igual
estructura (IDs nuevos). Tiempos p95 en **milisegundos**. “SQL” es el conteo tras
detener la API; puede superar lo observado por clientes antes de un aborto.

| Variante | Confirmadas por k6 | Confirmadas SQL | Login p95 | Lecturas/preview p95 | Confirmación p95 | Recorrido completo | Referencias |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Base | 23 | 39 | 4714.90 | 4187.80 | 30751.90 | No | No |
| A: despacho | 13 | 53 | 7412.32 | 6333.79 | 32723.80 | No | No |
| B: consultas | 9 | 49 | 1700.30 | 1612.46 | 6621.60 | No | No |
| B: diagnóstico | 16 | 22 | 2460.02 | 2069.94 | 10738.00 | No | No |
| C: lectura estable | 39 | 100 | 3276.63 | 2582.33 | 28249.30 | No | No |

Las referencias siguen siendo propuestas de diagnóstico, no aceptación D10 del
profesor. En ejecuciones abortadas, confirmación p95 usa solo respuestas observadas;
no incluye reservas pendientes y no permite afirmar una mejora porcentual global.
Una tasa HTTP sin errores no sustituye la confirmación de reservas ni los checks SQL.

| Variante | Máximo en cola | Máximo esperando pool | Locks en espera | Máximo usuarios recientes | Muestras con todos recientes | Rollbacks de lecturas |
| --- | --- | --- | --- | --- | --- | --- |
| Base | 81 | 83 | 4 | 100 | 16 | 25 |
| A: despacho | 87 | 92 | 3 | 100 | 12 | 13 |
| B: consultas | 36 | 32 | 4 | 60 | 0 | 29 |
| B: diagnóstico | 43 | 54 | 1 | 87 | 0 | 42 |
| C: lectura estable | 77 | 84 | 5 | 100 | 20 | 0 |

“Reciente” significa actividad en los últimos 15 s; las muestras no acreditan
continuidad durante toda la meseta. El monitor usa el pool compartido y añade
carga. La laptop aloja API, BD y generador; la contención y el sobrecosto no están
aislados. Las pocas repeticiones no establecen causalidad exclusiva.

La verificación final de C obtuvo **100 reservas
confirmadas y 0 solicitudes no confirmadas**.
Sus booleanos de SQL se conservan en JSON: sobreventa, duplicados, precio/PEN,
plazo de 86400 s, titular/selección y ausencia de pagos/matrículas pagadas.
No se convierten solicitudes ADMITTED en reservas completadas al informar resultados.

## Verificación de corrección

- **998 casos únicos de unidades/contratos/arquitectura** con resultado final
  aprobado: 999/1000 en la primera revisión; se corrigió el import señalado por
  ESLint y se repitieron los controles afectados (12/12 y 14/14, superpuestos).
  No se suman las repeticiones como casos nuevos. Incluye cinco controles nuevos
  de lifecycle que reproducían la pausa en dos casos antes del ajuste.
- **221 casos únicos de integración/diagnóstico aprobados a lo largo de los
  incrementos**: 98 de admisión/despacho/expiración/ejecución en A; en la revisión
  C, 49 de consultas/persistencia/HTTP, 71 financieros/temporales y tres de
  instrumentación. Los primeros 98 no se presentan como una nueva repetición
  sobre C. Cubren último cupo,
  prioridad, revocación, rollback, concurrencia, tiempo efectivo, precio cero/
  ausente y aislamiento. El control nuevo verifica que ampliar la página de
  uno a dos grupos no añada un viaje SQL por grupo. La prueba concurrente nueva
  RQ01c verifica la estabilización de referencias financieras. Tres controles de
  diagnóstico verifican promesas/callbacks y que errores exporten solo SQLSTATE,
  sin mensajes SQL ni parámetros. La primera invocación de estos controles fuera
  del entorno Docker fue rechazada; se repitieron en el entorno correcto.
- Compilación, lint y fronteras aprobados. La configuración inicial de PG fue
  rechazada por la guarda antes de las fixtures; se corrigieron las URLs base,
  sin relajar la guarda. El reporte de cobertura previo conserva sus resultados;
  no se recalcula ni se presenta como cobertura de este ajuste.

## Decisión y límites

No aumentar la carga: el siguiente experimento debe aislar las consultas/locks y tiempo de conexión del recorrido todavía lento, conservando este resultado.

Los datos todavía no justifican instalar caché o balanceador como solución
automática. Hay presión de API y acceso a BD; aumentar réplicas no elimina el
mutex global ni garantiza margen en PostgreSQL. Un eventual cacheado de catálogo
no sustituiría la revalidación transaccional de cupos y permisos.

Quedan pendientes 2500 concurrentes en matrícula, 500 en clases, matrícula con
pagos simulados, población representativa de 15000 cuentas y ensayo conjunto si
ambas cargas deben coincidir. No hubo cobros ni llamadas externas. Los proyectos
de prueba se detuvieron y conservaron sus volúmenes; no se usaron datos de demostración.

Reproducir desde el [protocolo](../optimizacion-reservas.md) y
[herramientas](../../../load-tests/enrollment/README.md). Las fuentes del escenario,
Compose, despacho y consultas tienen hashes en los nuevos resultados, comprobando
que A/B/C mantienen perfil/configuración. C añade el hash del protocolo lector.
La base histórica
no tenía esos hashes; conserva su commit y estado de árbol con cambios.
