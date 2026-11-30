# Diagnóstico inicial de reservas: resultados reales

Fecha: 2026-11-27, America/Lima. Fuente: [resultados agregados JSON](matricula-linea-base.json).
Objetivos vigentes: **2500 usuarios concurrentes en matrícula y 500 en clases**,
sin acreditar. Esta ejecución es una línea base local de reservas de 2, 50 y 100 VU.

## Escenario y resultados

Cuenta y cookie propias por VU; login real, oferta, previsualización, admisión,
sondeo hasta confirmación, replay idempotente y consultas de orden propia.
Rampa de 20 s, meseta de 60 s y descenso de 10 s, más gracia. Grupos de diez cupos
con un curso a PEN 125,00; una reserva por usuario. No hay pagos, matrícula pagada,
tráfico externo ni prueba de último cupo con demanda superior al inventario.

Los tiempos son p95 en **milisegundos**. “Referencias” son las propuestas del
[protocolo](../../../load-tests/enrollment/README.md), no umbrales aprobados por D10/profesor.

| VU | Confirmadas observadas por k6 | Login | Lecturas/preview | Admisión | Confirmación desde envío | Recorrido completo | Referencias |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 2 | 141.94 | 128.29 | 34.68 | 581.25 | Sí | Sí |
| 50 | 50 | 639.79 | 694.63 | 316.70 | 7726.45 | Sí | Sí |
| 100 | 23 | 4714.90 | 4187.80 | 3646.78 | 30751.90 | No | No |

“Recorrido completo” combina checks HTTP, cantidades de usuarios y revisión SQL; no equivale
a aceptación integral del producto. Las lecturas agrupan consulta de oferta,
previsualización y orden; no son un percentil independiente de cada endpoint.

## Observación del servidor

| VU | Máximo de usuarios recientes | Muestras con todos recientes | Máximo en cola de reservas | Máximo esperando pool | Máximo de locks en espera | Memoria API máxima MiB |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | 2 | 76 | 0 | 0 | 0 | 153.63 |
| 50 | 50 | 73 | 14 | 12 | 3 | 201.36 |
| 100 | 100 | 16 | 81 | 83 | 4 | 213.19 |

Las muestras son aproximadamente por segundo. “Reciente” significa actividad en
los últimos 15 s; las muestras con todos recientes incluyen fronteras y descenso,
no acreditan actividad continua durante toda la meseta. No se resta este dato del
requisito de usuarios válidos. La instrumentación agrupa rutas académicas como
`other`, separa tiempo acumulado SQL y adquisición del pool, y observa event loop,
hashing, memoria y conexiones. SQL incluye esperas de locks: no es tiempo de CPU
del motor. El muestreo usa el mismo pool y su sobrecosto no está cuantificado.

Se preservan verificaciones SQL por ejecución: una solicitud/orden por alumno,
una plaza por reserva, precio/moneda correctos, 86400 segundos exactos de vigencia,
titular/selección consistentes, sin sobreventa, duplicados, pagos ni matrículas
pagadas creados. Consultar los booleanos y cantidades reales del JSON, también
cuando una ejecución no completa todos los usuarios.

## Interpretación y decisión

El caso de 100 VU **abortó a los 40,5 s**: una reserva permaneció pendiente tras
el sondeo de 30 s. Hubo 100 logins y 100 solicitudes admitidas, pero k6 observó
23 confirmaciones y 21 replays. La revisión SQL posterior, con la API detenida,
encontró **39 reservas confirmadas y 61 solicitudes pendientes**; no encontró
sobreventa, órdenes duplicadas, precios/plazos incorrectos ni pagos/matrículas
pagadas. El trabajo pendiente quedó persistido; no se presenta como terminado.

El p95 de confirmación de 100 VU (30,75 s) usa solo las confirmaciones observadas,
no incluye a quienes quedaron esperando. El aborto dejó 100 iteraciones
interrumpidas: sus percentiles no describen una meseta completa. `unexpected_errors`
puede ser cero porque falló la confirmación de negocio y no un status HTTP;
el check fallido, las cantidades incompletas y la revisión SQL impiden aprobarlo.
No se aumenta a 250/2500 ni se prueba 500 en clases con este incumplimiento abierto.

En las muestras de 100 VU, el pool tuvo hasta **83 esperas** y PostgreSQL hasta
cuatro locks pendientes. CPU máxima muestreada: API **196,79 %** (cuota dos CPU),
BD **94,20 %** (cuota una CPU), generador **17,39 %** (cuota una CPU). No se observó
una espera de hashing superior a 5 s ni falta de margen de memoria de la API.
Esto señala presión de API y acceso transaccional a BD, sin aislar todavía una
causa única. Una cuota alta de CPU del backend no demuestra que la BD tenga margen
para recibir el tráfico de más réplicas.

El caso de 50 VU cumple las referencias propuestas, pero confirmación p95=7,73 s,
cola observada de 14, espera del pool y locks ameritan investigar antes de escalar.
La presión del pool no permite concluir por sí sola que falten conexiones: puede
ser consecuencia de transacciones largas o contención de las mismas filas.

Un punto concreto para investigar es el
[ejecutor de reservas](../../../apps/api/src/modules/enrollment/infrastructure/dispatch.ts):
despacha una solicitud por ciclo y programa el siguiente ciclo **250 ms después**
de terminar, incluso cuando queda cola. En una instancia, este ejecutor periódico
tiene un techo teórico inferior a cuatro decisiones por segundo si existe trabajo
SQL; no es una medición de throughput de 2500 usuarios. Una ráfaga de 2500
solicitudes necesitaría al menos 625 s solo por esas pausas bajo ese camino,
sin contar SQL. Es una inferencia del código, no un ensayo de 2500 ni prueba de
que esa sea la única causa de latencia.

No se añade caché ni balanceador con estos datos. Primero estudiar el despacho,
locks de lectura/escritura y consultas con el mismo escenario. La confirmación
de cupos debe conservar transacción, autorización, prioridad e idempotencia.
Más réplicas o una caché de respuestas no deben usarse para eludir esas reglas.
Repetir una mejora controlada antes de ampliar la carga; conservar este resultado.

## Entorno, reproducción y evidencia

API 2 CPU/1 GiB, PostgreSQL 1 CPU/512 MiB, k6 1 CPU/512 MiB; pool 10 y Argon2
original. Generador/API/BD comparten laptop y VM Docker. Se registran recursos
Docker, RAM host antes/después, versiones, código base y árbol con cambios.
Los valores de este equipo no acreditan capacidad de un VPS diferente.

Cada ejecución creó un proyecto, red interna sin puertos, cuentas y volúmenes
exclusivos. El agotamiento inicial de subredes Docker ocurrió antes de generar
tráfico; se resolvió seleccionando una /28 libre, sin borrar redes ajenas.
Se corrigió además el tratamiento de redes sin configuración IPAM. Estos intentos
no cuentan como ejecuciones aprobadas. Los secretos y manifiestos permanecen
privados. Algunos textos de metadatos de los primeros runs muestran un problema
de codificación PowerShell; las métricas numéricas y códigos de salida se conservan.
El script se guardó con BOM UTF-8 para las siguientes ejecuciones.
La primera revisión SQL de 100 VU se hizo mientras el ejecutor seguía trabajando
(35 confirmadas); se conserva como `invariants-live.json`. Se repitió solo esa
consulta con la API detenida (39 confirmadas), sin repetir carga ni cambiar datos.
El runner actual verifica después de detener la API para evitar esa foto móvil.
Las herramientas archivadas incluyen esa corrección posterior; las fuentes del
producto no cambiaron entre ejecuciones y no se afirma un checkout limpio.

El [runner reproducible](../../../load-tests/enrollment/run.ps1) detuvo solo sus
servicios y conservó volúmenes. No se cambiaron datos de demostración ni código
de producto. Comandos y referencias están en el protocolo.

Pendientes: mezcla completa de matrícula con pagos simulados, población
representativa de 15000 cuentas, competencia por último cupo, duración/umbrales
acordados, carga progresiva hasta 2500 y escenario propio de 500 en clases.
Si deben coincidir, falta una prueba combinada. No extrapolar estos resultados.
