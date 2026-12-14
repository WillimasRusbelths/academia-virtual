# Base de datos, caché y balanceo: análisis del Sprint 2

<!-- capacity-targets-20261127 -->
> **Aclaración vigente del responsable, 2026-11-27:** objetivo de **2500 usuarios
> concurrentes en matrícula y 500 en clases**, ambos sin acreditar. Prevalece sobre
> la interpretación anterior de 2500 activos agregados. La coincidencia de ambas
> cargas requiere un ensayo conjunto; no se presume aprobada. Los históricos no
> cambian. [Protocolo inicial de matrícula](../../load-tests/enrollment/README.md).

> **Actualización 2026-12-10:** desde el PR #15 (2026-12-06) la API tiene una caché de
> 2 s para el catálogo de matrícula, y Cloudflare guarda los archivos estáticos. Lo que
> se dice abajo sobre la ausencia de caché describe el estado del 2026-11-27. Ver
> [implementación de caché](../infraestructura/cache.md).

Corte documental: **2026-11-27**. Se revisaron fuentes e informes existentes;
no se ejecutó carga nueva. Esta página documenta una decisión y un protocolo de
evaluación, no acredita capacidad ni incorpora infraestructura.

## Qué utiliza actualmente el sistema

- PostgreSQL conserva cuentas, sesiones, oferta, cupos, reservas, órdenes,
  matrículas, materiales (incluidos bytes), clases, chat y entregas de correo.
- [Un pool por aplicación](../../apps/api/src/infrastructure/database/database.ts)
  sirve a Prisma y SQL. `DB_POOL_MAX` tiene
  [valor predeterminado 10](../../apps/api/src/infrastructure/config/environment.ts).
  Es configuración por proceso, no un límite global entre réplicas.
- Los protocolos de [transacción](../../apps/api/src/infrastructure/database/)
  mantienen bloqueos, revalidación de autorización e invariantes. El servidor
  decide precios, disponibilidad y efectos únicos; la interfaz no los autoriza.
- La resolución de sesión consulta la base primaria. Las respuestas protegidas
  usan [Cache-Control: no-store](../../apps/api/src/http/transport.ts), también
  para [descargas](../../apps/api/src/http/binary-response.ts). No hay Redis ni
  caché de negocio distribuida implementados. Los buffers propios de PostgreSQL
  son un mecanismo diferente de una caché de respuestas de aplicación.
- La web usa un proxy Vite hacia una API en desarrollo. Esto no demuestra
  balanceo de varias réplicas ni tolerancia a la caída de un servidor.

## Qué se midió y qué permite concluir

El informe histórico [T103, 2026-10-18](../../specs/001-identidad-acceso-roles/evidence/load-resources.md)
ensayó identidad con 1000 VU en una laptop compartida por servidor y generador.
No es carga de matrícula/chat ni validación de 2000/2500 usuarios.

| Perfil histórico | `/me` p95 / p99 | Login p95 | Observación |
| --- | --- | --- | --- |
| PG 2 CPU; k6 1 CPU/512 MiB | 1940,833 / 2641,435 ms | 2711,367 ms | Cero errores inesperados observados; nueve sesiones se crearon después de comenzar la meseta |

Ese perfil **no cumple** las referencias provisionales `/me` p95<500 ms,
p99<1000 ms ni la continuidad de 1000 sesiones durante toda la meseta. Los
otros perfiles documentados tampoco aprobaron. La tasa de errores por sí sola
no permite declarar éxito. Las referencias siguen sujetas a D10.

En las trazas del servidor analizadas, la espera del pool representó **77,347 %
del tiempo acumulado observado**; no es una fracción del tiempo de todos los
usuarios ni una medición actual. La
[investigación](../../specs/001-identidad-acceso-roles/evidence/load-investigation.md)
incluye `EXPLAIN` de sesión: acceso por índices `Session_tokenHash_key` y
`User_pkey`. No basta decir que toda consulta lenta necesita otro índice.
No se observaron bloqueos en las muestras del ensayo; eso no demuestra ausencia
de bloqueos en cualquier carga.

**Inferencia limitada:** conviene investigar primero espera de conexiones,
duración de transacciones, recursos de PostgreSQL y contención del generador.
No hay evidencia suficiente para afirmar que una caché o un balanceador
resolverían el incumplimiento. Aumentar el pool sin comprobar capacidad de la
base puede trasladar o agravar la saturación.

## Cómo decidir si hace falta una caché

Una candidata razonable sería una lectura repetida y costosa cuyo resultado
pueda reutilizarse durante un intervalo aceptado, por ejemplo una proyección
pública de catálogo. Primero hay que medir frecuencia, costo, repetición de
claves, tasa esperada de aciertos y tolerancia a datos desactualizados.

Antes de implementarla se debe definir clave (incluido contexto de acceso),
TTL, invalidación tras cambios, comportamiento cuando no está disponible y
prueba de aislamiento. Comparar luego latencia p95/p99, RPS, carga de BD,
aciertos/fallos y corrección contra la misma línea base. El patrón
[Cache-Aside de Microsoft](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)
explica las limitaciones de consistencia e invalidación.

En este proyecto **no se propone cachear decisiones de cupo, pagos, permisos o
revocación de sesión**: una copia desactualizada puede permitir una acción
incorrecta. Aunque se cacheara una proyección informativa, la operación final
debe seguir revalidándose transaccionalmente. No se cambia `no-store` por esta
revisión documental.

## Cómo decidir si hace falta un balanceador

Un [balanceador HTTP](https://nginx.org/en/docs/http/load_balancing.html)
distribuye solicitudes entre instancias. Tiene sentido evaluar réplicas cuando
la API es el límite medido (CPU/event loop/colas) y la BD tiene margen, o cuando
se define y prueba una necesidad de disponibilidad ante caída de instancia.
No proporciona capacidad adicional a una base de datos saturada.

Antes de replicar este backend hay que resolver y probar:

1. Presupuesto de conexiones: `réplicas × pool máximo`, más workers, CLI y
   herramientas. No abrir pools nuevos sin reservar capacidad de PostgreSQL.
2. Límite de hashing por proceso y presión total de CPU/memoria. Dos ejecutores
   por proceso no equivalen a dos ejecutores globales.
3. [Tickets de socket en memoria](../../apps/api/src/modules/classes/infrastructure/socket-tickets.ts)
   y distribución de eventos de chat entre procesos. La persistencia del chat
   en PG no coordina por sí sola todos los sockets activos.
4. Terminación TLS, upgrade WebSocket, readiness, cierre/reconexión, entregas de
   correo, secretos compartidos y ensayos de revocación/caída entre instancias.

El cliente actual usa solo transporte WebSocket. La documentación de
[Socket.IO sobre múltiples nodos](https://socket.io/docs/v4/using-multiple-nodes/)
distingue coordinación de mensajes y afinidad por transporte. No se presenta
la afinidad de sesión como solución completa a tickets y eventos de este código.

## Decisión y siguiente experimento

| Hallazgo medido | Qué investigar primero | Evidencia para aceptar una mejora |
| --- | --- | --- |
| Espera alta del pool o SQL lento | Duración de transacciones, consultas, planes, índices y recursos de BD | Menor espera/latencia con mismas invariantes y carga |
| Lecturas repetidas caras y reutilizables | Caché acotada con invalidación y prueba de aislamiento | Aciertos útiles, menor presión de BD, ausencia de datos/accesos incorrectos |
| API saturada con BD disponible | Recursos del proceso o réplicas coordinadas y balanceo | Más capacidad a igual SLO, sin fallos de sesiones/chat/pagos |
| Necesidad de continuidad por caída | Réplicas, salud y dependencias sin punto único tolerado | Ensayo real de caída y recuperación frente al objetivo acordado |

Se mantiene la implementación actual y se prepara la
[validación progresiva](matriz-validacion.md#protocolo-pendiente-para-la-carga-académica).
Medir primero; cambiar una variable; conservar resultados desfavorables; decidir
con el mismo escenario. Para analizar PostgreSQL se usa como referencia su
[documentación de rendimiento](https://www.postgresql.org/docs/current/performance-tips.html).
La elección de caché/balanceador queda condicionada a esas mediciones, D10,
coordinación del estado y presupuesto. No se contrata ni despliega nada aquí.

## Nuevo diagnóstico local de reservas

El [informe de línea base](evidence/matricula-linea-base.md) conserva métricas de
confirmación, SQL, pool y bloqueos. Con 50 VU se observó confirmación p95=7,73 s
y cola de 14 solicitudes. En esa línea base el despacho pausaba 250 ms tras cada decisión;
conviene investigar ese camino junto a contención transaccional. No extrapolar el
perfil de identidad ni atribuir automáticamente esta espera a falta de caché o
réplicas. El informe distingue hechos medidos de la inferencia sobre el ejecutor.

El [informe posterior de optimización](evidence/optimizacion-reservas.md) registra
los cambios de despacho, consultas y estabilización de lecturas. La variante C
con 100 VU terminó con 100 reservas en SQL, pero abortó por confirmaciones tardías:
no acredita capacidad. La prueba posterior con dos CPU de PostgreSQL no dejó
informe final y queda sin validar. La [nueva comparación completa de recursos](evidence/recursos-postgresql.md)
conserva dos ejecuciones nuevas de 100 VU: ambas fallaron. Con dos CPU, SQL
registró 100 reservas, pero k6 solo observó 53 confirmaciones antes de abortar.
La espera del pool llegó a 76 y hubo hasta cinco locks en espera. Las muestras
de CPU de PG promediaron 98 % sobre una cuota de 200 %; no prueban saturación
de toda esa cuota. Hace falta aislar la duración de transacciones y la contención,
sin atribuir una causa exclusiva a esas pocas muestras. No se aumenta la carga.
Caché y balanceador siguen sin incorporarse;
primero debe resolverse y medirse el recorrido de reservas.

## Diagnóstico de transacciones y ajuste del despacho

El [informe del pool](evidence/pool-despacho.md) distingue operaciones, duración
transaccional y bloqueadores sin guardar SQL ni identidades. La espera acumulada
de pool en la consulta de estado pasó de p95 3060,01 a 1820,49 ms en una pareja
local de ejecuciones; no es una mejora porcentual global ni estabilidad probada.

El confirmador reutiliza una conexión de las diez existentes durante hasta ocho
decisiones o 250 ms comprobados entre transacciones. Cada decisión conserva su
propio COMMIT, locks, revalidación, token y auditoría. Rollback rompe la afinidad;
fin de lote, vacío, fallo o shutdown devuelven la conexión. No es otra instancia
de API, un pool adicional ni caché.

Con el ajuste, login y admisión cumplieron sus referencias provisionales, pero
la prueba abortó: 72 confirmaciones observadas por k6 y 100 finales en SQL. La
espera del confirmador en AcademicCourse UPDATE aumentó, con lectores SHARE
concurrentes. El siguiente diagnóstico debe reducir el trabajo dentro de esa
sección crítica conservando consistencia; más réplicas no eliminan ese conflicto.
No subir la carga ni declarar aprobados 2500/500 con este resultado.

## Ensayo de lecturas del 2026-11-29

El [informe de lecturas y bloqueos](evidence/lecturas-bloqueos.md) conserva una
nueva línea base y dos variantes. READ adquiere curso/grupo una sola vez y
mantiene sus locks hasta COMMIT; las referencias se agrupan sin omitir órdenes
multigrupo. El catálogo bajó de 39 a 34 consultas de mediana, pero la variante
final empeoró el recorrido: 36 confirmaciones observadas frente a 98 antes;
43 finales en SQL frente a 100. La confirmación p95 observada fue 30,57 s y
la espera acumulada del pool en estado p95 fue 2957,11 ms. No hay mejora de
rendimiento acreditada; los planes equivalentes tampoco demuestran capacidad.

El cambio se retiró del código activo, sin desplegarlo, y permanece en su
paquete de evidencia. Se recuperó la variante anterior por hashes. El
[diagnóstico por préstamos](evidence/aislamiento-pool.md) separa ocupación y
espera de identidad y matrícula por ruta, sin alterar reglas de negocio.
No modificar locks ni tamaños de pool sin medir su efecto. Caché y balanceador
continúan sin implementarse: estos datos no justifican que alguno resuelva la
espera observada. La capacidad de 2500 en matrícula y 500 en clases sigue pendiente.

La ejecución recuperada `enrollment-load-9e39b5aca43f` dejó 100 reservas válidas
en SQL, pero k6 recibió 54 confirmaciones antes de abortar y su p95 observado
fue 30,20 s. Pasaron 229 casos de regresión. Los préstamos de consulta de estado
ocuparon 67,32 s-cliente de identidad y 142,54 s-cliente de matrícula; los de
matrícula en segundo plano ocuparon 35,62 s-cliente. Estos tiempos se superponen
entre conexiones y no son duración de la prueba ni atribución exclusiva de causa.
La primera hipótesis a ensayar es una lectura específica del estado de la
intención, conservando propiedad, revocación y consistencia del protocolo.
No se implementó aún esa nueva lectura. El polling cada 500 ms corresponde al
diagnóstico, mientras la interfaz vigente tiene consulta manual. No se cambia
el perfil ni sus umbrales para ocultar el fallo.
