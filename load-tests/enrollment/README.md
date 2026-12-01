# Diagnóstico inicial de matrícula

Objetivos confirmados por el responsable el 2026-11-27: **2500 usuarios concurrentes
en matrícula y 500 en clases**. Se evalúan por separado; una coincidencia de ambos
grupos necesita un escenario conjunto explícito. Los perfiles históricos de
identidad no cambian. Los 2000 VU de la consigna son un escalón, no el objetivo final.

## Alcance y criterios antes de implementar

Este incremento prepara y ejecuta smoke de 2 VU y diagnósticos de 50/100 VU de
reserva, con HTTP, autenticación Argon2 y PostgreSQL reales. Cada VU tiene cuenta,
intención y cookie propias; consulta oferta, previsualiza, solicita una reserva,
espera confirmación y mantiene consultas de su orden. Repite su intención una vez
para verificar idempotencia. No confirma pagos ni crea matrículas pagadas; no llama
a Izipay, SMTP externo o video. Tampoco representa aún un pico sincronizado sobre
el último cupo ni una población de 15 000 cuentas.

Aceptación técnica del escenario: todos los VU configurados deben iniciar sesión,
confirmar exactamente una reserva y verificar su replay. Al finalizar, comprobar
en SQL una orden por alumno/intención, inventario no excedido, total PEN=12500,
plazo exacto 86400 segundos y ausencia de pagos/matrículas creados. Una admisión
ADMITTED no se cuenta como reserva confirmada. Cero cruces de titular y errores
deben quedar registrados. Los fallos no se convierten en éxito al repetir el ensayo.

Referencias **provisionales de diagnóstico**, propuestas por este ensayo y no
aprobadas por el profesor/D10: login p95<3000 ms; lecturas/previsualización p95<1000
ms; admisión p95<3000 ms; confirmación desde envío p95<10000 ms; errores inesperados
<1 %. Independientemente de esa tasa, las invariantes y checks exigen cero fallos.
Sondeo de confirmación hasta 30 s; una petición en vuelo puede añadir su tiempo
(timeout HTTP 10 s). Pausas de 2–4 s tras
confirmar. Rampa 20 s, meseta 60 s y descenso 10 s. La actividad real y el tiempo
en alcanzar reservas se reportan; VU configurados no acreditan toda la meseta.

Tareas: preparar entorno privado y guardas; crear fixtures sin sesiones prefabricadas;
implementar recorrido k6; observar pool/SQL/CPU/RAM/event loop/bloqueos; verificar
invariantes; exportar informe sin secretos; ejecutar 2→50→100 sin ampliar si falla
integridad o una condición de parada. No cambia código de producto.

## Ejecución reproducible

Desde la raíz, Docker Desktop activo e imagen `academia-openapi-api:local`
disponible (se compilan las fuentes API montadas antes de ejecutar):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File load-tests/enrollment/run.ps1 -Users 2
powershell -NoProfile -ExecutionPolicy Bypass -File load-tests/enrollment/run.ps1 -Users 50
powershell -NoProfile -ExecutionPolicy Bypass -File load-tests/enrollment/run.ps1 -Users 100
```

Cada ejecución crea proyecto, red interna sin puertos, secretos y volúmenes nuevos.
Selecciona una subred /28 libre frente a redes Docker y rutas IPv4 del host; no
elimina redes existentes para liberar el conjunto automático de direcciones.
Solo acepta 2, 50 o 100 VU. BD `academia_v00_test`, schema `t_load_enrollment`,
marcador exclusivo. No monta volúmenes de demostración ni expone un destino HTTP
configurable. No elimina datos ni volúmenes; al terminar detiene solo sus servicios.
Credenciales y trazas privadas se conservan en `.cache/enrollment-load-*` y volumen
privado; resultados agregados en `load-test-results/enrollment/*` (fuera de Git).

API 2 CPU/1 GiB, PG 1 CPU/512 MiB, k6 1 CPU/512 MiB; pool 10, hashing original.
Todos comparten laptop/VM: resultados locales instrumentados, no capacidad de VPS.
El muestreo SQL utiliza el pool de la aplicación y añade carga. CPU de contenedor
se interpreta por núcleos (100 % ≈ un núcleo); no confundir cuota con uso real.
Se guardan Docker stats del generador y host/VM antes/después. El watchdog conserva
parada por espera de hash>5 s, margen API<128 MiB, host<256 MiB, OOM o monitor
indisponible. No cambia planes de energía ni detiene servicios ajenos.

Después de estos ensayos se define una mezcla ampliada y población representativa,
se confirma D10 y se planifica 250→500→1000→1500→2000→2500 en matrícula. Clases
necesita su propio escenario de 500 conexiones/chat y ensayo de video aparte.
El protocolo completo no se declara aprobado por ejecutar esta línea base.

Referencias de implementación: [rampas de VU de k6](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/ramping-vus/)
y [métricas de tráfico, errores y duración](https://grafana.com/docs/k6/latest/using-k6/metrics/).
La versión ejecutada se conserva en `k6-version.txt`; consultar estas referencias
no actualiza la imagen fijada a 1.6.0.

## Continuidad de la línea base

El [protocolo de optimización del despacho](../../docs/sprint-2/optimizacion-reservas.md)
documenta el cambio posterior de código y su comparación, manteniendo el escenario
de este documento. `serve.mjs` incorpora hashes de fuentes para las siguientes
ejecuciones. `regression.mjs` exige el marcador aislado, compila y ejecuta las
suites PostgreSQL en schemas temporales; usa las URLs base que sus guardas esperan.
`compare.mjs` compara dos `summary.json` de igual población sin convertir una
línea base abortada en porcentajes generales de mejora.

El experimento aislado `-ResourceExperiment pg2` añade `compose.pg2.yml`: solo
PostgreSQL pasa de una a dos CPU. Mantiene pool 10 y memoria 512 MiB; el valor
predeterminado sigue siendo `baseline`. Contexto, override y cuotas reales quedan
registrados. Ejemplo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File load-tests/enrollment/run.ps1 -Users 100 -ResourceExperiment pg2
```

La API dispone de 180 s de gracia de arranque para compilar las fuentes montadas
antes de contar los fallos de salud. Es el mismo valor en ambos experimentos;
no modifica los umbrales HTTP ni la duración de k6. El intento
`enrollment-load-2a47a46b1ce2` agotó el plazo anterior antes de iniciar k6 y se
conserva como incidente de preparación, sin resultado de carga.

Publicar la comparación de dos ejecuciones terminadas de 100 VU:

```powershell
node load-tests/enrollment/report-resources.mjs enrollment-load-<baseline> enrollment-load-<pg2>
```

El publicador exige hashes/configuración iguales y verifica las cuotas efectivas
antes de generar `docs/sprint-2/evidence/recursos-postgresql.md` y su JSON.

## Diagnóstico del pool y despacho

[Informe del ajuste](../../docs/sprint-2/evidence/pool-despacho.md).
`diagnostics.ts` clasifica rutas y sentencias sin exportar SQL, parámetros ni
identidades. El monitor observa bloqueadores y el tiempo con transacción abierta;
usa el mismo pool y añade trabajo. `background` incluye distintos trabajos y
monitor, no es una etiqueta exclusiva del confirmador. El clasificador registra
la última sentencia del bloqueador, no toda su operación.

`regression.mjs pool` compila y selecciona 228 casos de reservas, lecturas,
fronteras, reloj y controles de instrumentación en schemas temporales aislados.
Se ejecuta mediante el servicio `runner` del proyecto de prueba con DB/Mailpit
activos; conserva `/load-private/optimization-pool.json`. Nunca usar datos reales.
Validar tipos de instrumentación con
`node node_modules/typescript/bin/tsc -p load-tests/enrollment/tsconfig.json`.

El confirmador usa lotes de hasta ocho decisiones o 250 ms entre transacciones
sobre una sola conexión prestada por el pool existente. Ese límite no interrumpe
una transacción activa; los locks y presupuestos de fallo siguen vigentes.
No se amplía la carga porque la nueva prueba de 100 VU aún falló sus referencias.

Para aislar los cuatro flujos HTTP de integración, el servicio `runner` puede
invocar `node load-tests/enrollment/regression.mjs http`; guarda
`/load-private/optimization-http.json`. No incorpora reintentos automáticos de tests.
La suite completa añade RQ01d/RQ01e (locks retenidos y orden multigrupo fuera de
página) y un control EF de aparición de referencias tras descubrimiento vacío.
El resultado aprobado o fallido se consulta en el reporte de cada ejecución.

La [ronda de lecturas y bloqueos](../../docs/sprint-2/evidence/lecturas-bloqueos.md)
conserva tres ensayos de 100 VU y las revisiones exactas de sus pruebas.
`node load-tests/enrollment/plan-probe.mjs` usa la misma guarda de base aislada
y manifiesto privado que las otras herramientas. Ejecuta SELECT y EXPLAIN
ANALYZE de tres búsquedas sobre cuatro perfiles, comprueba equivalencia de
referencias y exporta solo tiempos/costes a `/load-private/read-plans.json`.
Los costes estimados no son milisegundos; esos planes no acreditan capacidad.

Tras ese ensayo se restauraron coordinador y consultas a sus hashes de la línea
base `enrollment-load-8032dc90fdf5`; la CTE y la adquisición única de raíces ya
no están activas. La instrumentación opcional ahora exporta, por ruta y clase de
préstamo `identity`, `enrollment` u `other`, duración de retención (`held`), espera
previa (`pool`), tiempo SQL (`sql`) y consultas (`queries`). La clase describe
el préstamo completo: un préstamo de matrícula puede incluir revalidación de
identidad. No separa cada línea de aplicación ni atribuye causalidad exclusiva.
El monitor usa ruta `monitor` y sigue compartiendo el mismo pool. Solo se cuentan
préstamos liberados; tiempos simultáneos de clientes distintos se superponen.
Ver [resultados de aislamiento](../../docs/sprint-2/evidence/aislamiento-pool.md).

Para resumir una ejecución que ya contiene esos préstamos:
`node load-tests/enrollment/pool-isolation.mjs load-test-results/enrollment/<proyecto>`.
Genera `pool-isolation.json` con totales y percentiles por ruta/familia, validando
contadores finitos y el directorio de resultados. No cambia los umbrales del
escenario, el resumen original ni la base de datos.

El escenario conserva consultas automáticas de estado cada 500 ms; la web
vigente tiene consulta manual mediante botón. Es un perfil de diagnóstico
exigente, no una equivalencia validada de personas usando las pantallas. El
perfil representativo de matrícula y sus criterios D10 siguen por acordar.
