# Optimización del despacho de reservas

Fecha: 2026-11-27. Continuidad de la [línea base](evidence/matricula-linea-base.md).
Objetivo de este cambio: reducir espera artificial de la cola y repetir el
diagnóstico de 100 VU, sin cambiar recursos, pool, seguridad ni escenario k6.
No acredita aún 2500 usuarios en matrícula ni 500 en clases.

## Hipótesis y alcance previo

El ejecutor espera 250 ms tras cada decisión, incluso con cola pendiente. Se
propone continuar en otro turno del event loop después de CONFIRMED/REJECTED y
mantener 250 ms después de IDLE o error. Cada decisión sigue siendo su propia
transacción, con mutex durable, prioridad por secuencia y revalidación de permisos.
No se añade concurrencia al loop ni se cambia el orden de locks o las consultas.

Una mejora del despacho puede no bastar: la línea base también muestra CPU,
contención y espera del pool. La comparación debe conservar resultados adversos.

## Criterios de verificación

1. Pruebas de lifecycle: drenar decisiones sin pausa artificial; esperar en vacío
   y ante error; no solapar trabajos; esperar al activo durante shutdown.
2. Regresión PostgreSQL de ejecución/admisión/consistencia: prioridad, revocación,
   rollback, expiración, cupos e idempotencia con transacciones reales.
3. Compilación y lint; suites de capas/contratos/unidades pertinentes.
4. Repetir 100 VU con el mismo perfil, cuotas, límites, inventario y referencias
   provisionales. Una reserva ADMITTED no equivale a confirmación.
5. Verificar SQL con la API detenida; conservar línea base, fallos y comparación.

## Tareas

- Reproducir el problema con controles de lifecycle.
- Cambiar solo la programación del siguiente ciclo.
- Ejecutar verificaciones y repetir k6.
- Registrar resultado real y decidir el siguiente experimento según evidencia.

Este documento conserva el protocolo del cambio; los resultados están enlazados
al final, sin modificar las referencias para declarar aprobación.

## Segundo experimento: consultas con menos viajes a PostgreSQL

La repetición de 100 VU con solo el ajuste del despacho volvió a abortar. Se
conserva como experimento A, sin declararlo suficiente. La siguiente hipótesis
reduce trabajo SQL por lectura: no consultar items/grupos de conjuntos vacíos y
obtener el inventario de la página en una sentencia parametrizada, en lugar de
una por grupo. Mantiene transacciones, locks, revalidación, tiempo de decisión y
respuestas públicas. No modifica intervalo de sondeo del cliente ni referencias.

Verificar con las suites de consultas, persistencia de lecturas y HTTP, que cubren
autorización, expiración, conversión concurrente, precio cero/ausente y sobreocupación.
Añadir un control de crecimiento del número de consultas al aumentar los grupos.
Compilar, revisar capas/lint y repetir 100 VU con el mismo perfil.

La sentencia de inventario sigue evaluando los grupos seleccionados; agruparla
reduce viajes de red, no convierte el costo del motor en constante ni crea una
caché. La paginación y las invariantes originales se conservan.

## Tercer experimento: estabilizar referencias financieras bajo locks de oferta

B registró un 503 del catálogo bajo concurrencia; su repetición diagnóstica
mostró 42 rollbacks de lecturas y ningún error SQL registrado. Esto orienta a
investigar invalidaciones de topología, sin afirmar todavía una causa exclusiva.

Reproducir con un escritor que confirma una reserva mientras el lector espera
el curso. El lector READ debe bloquear primero sus raíces curso/grupo, redescubrir
las referencias financieras bajo esas raíces y adquirir luego los locks financieros
en orden canónico, antes del recheck final y el reloj. Si cambia una raíz, conserva
rollback/reintento y su presupuesto. No omite locks ni relaja autorización o tiempo.
WRITE mantiene su protocolo. Probar de nuevo las lecturas concurrentes y regresiones
de reservas antes del siguiente ensayo de 100 VU.

## Experimento de recursos después de C

C confirmó 100/100 solicitudes en SQL, sin rollbacks de lectura ni 503, pero el
cliente abortó por una confirmación tardía. Ocho muestras Docker mostraron CPU
de PostgreSQL media 84,94 %, mediana 86,69 % y máximo 95,96 % sobre cuota de una
CPU; API media 121,25 % sobre cuota de dos. No hay margen demostrado para aumentar
el pool. Se mantiene en 10 y se compara solo cuota PG 1→2 CPU, memoria PG 512 MiB,
API/generador, hashing, código, perfil y referencias iguales. Es configuración
del proyecto aislado, no un cambio de producción ni contratación. Conservar el
resultado aunque no apruebe.

## Resultados conservados

La [ronda de lecturas y bloqueos del 2026-11-29](evidence/lecturas-bloqueos.md)
redujo consultas, pero no mejoró la carga de 100 VU: 98 → 36 confirmaciones
observadas y 100 → 43 finales en SQL. Se conserva como experimento local,
sin aprobación de rendimiento. No aumentar carga ni desplegar por ese resultado.

El experimento retirado conservaba SHARE/UPDATE, reloj y recheck final, y reducía trabajo
repetido bajo las raíces: una adquisición de curso/grupo por lectura, referencias
de órdenes/items en una CTE y ninguna estabilización intermedia cuando no hay
recursos descubiertos. La aparición de referencias se sigue rechazando en el
recheck final. RQ01d/RQ01e y el control EF de descubrimiento vacío verifican la
concurrencia y la cobertura de órdenes multigrupo. Su resultado de carga debe
evaluarse por separado; menos consultas no equivale automáticamente a aprobar.
Tras el resultado adverso se restauraron los dos archivos de producción a sus
hashes anteriores. RQ01d mantiene la comprobación de bloqueo real e inventario,
sin exigir una sola adquisición. Ver [diagnóstico por préstamos](evidence/aislamiento-pool.md).

- [Diagnóstico de transacciones y lote acotado del confirmador](evidence/pool-despacho.md):
  27 controles unitarios/arquitectura y 225 PostgreSQL/diagnóstico aprobados.
  En la nueva comparación, 30 → 72 confirmaciones observadas por k6; 100 SQL en
  ambas. Mejora parcial: login/admisión cumplen, lecturas/confirmación pendientes.

- [Optimización A/B/C y regresiones](evidence/optimizacion-reservas.md).
- [Comparación nueva de PostgreSQL 1 y 2 CPU](evidence/recursos-postgresql.md):
  ambas variantes fallaron sus referencias; con dos CPU se completaron 100
  reservas en SQL, pero solo 53 confirmaciones fueron observadas por k6 antes
  de abortar por espera superior a 30 s. No subir la carga todavía.

El ensayo incompleto `enrollment-load-372a10b8535a` permanece excluido de
resultados aprobados. Las ejecuciones nuevas mantienen hashes de código,
escenario, pool, hashing y versiones iguales; solo cambia la cuota CPU de PG.
