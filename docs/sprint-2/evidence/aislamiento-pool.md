# Recuperación de variante y aislamiento del pool

Fecha UTC: 2026-11-29T21:27:58.165013+00:00. Ejecución `enrollment-load-9e39b5aca43f`. [Datos](aislamiento-pool.json).

## Código vigente y alcance

Se retiró del código activo el experimento de adquisición única de raíces READ
y CTE de referencias. Coordinador y consultas coinciden byte a byte con los
hashes de `enrollment-load-8032dc90fdf5`. Se conserva inventario por lote,
afinidad acotada del confirmador, pool 10, permisos, locks, rechecks y reloj.
El experimento adverso permanece intacto en `sprint2-lecturas-bloqueos.zip`;
la huella del paquete se registra en el JSON. No se usó reset del repositorio.

RQ01d sigue comprobando bloqueo real del escritor e inventario coherente;
se retiró su aserción de una sola adquisición, propia del experimento descartado.
RQ01e y el control de referencias nuevas siguen activos. Pasaron
229/229 casos de reservas, consultas,
persistencia, HTTP, fundamentos, límites temporales e instrumentación sobre
la revisión recuperada. Compilación, lint de archivos modificados y tipos de
instrumentación se verificaron sin recalcular cobertura.

## Cómo se separó la medición

La instrumentación opcional mide cada préstamo físico desde adquisición hasta
liberación, con su espera previa del pool, duración ocupada y tiempo SQL.
Se clasifica por familias de tablas consultadas: `identity`, `enrollment`,
`other`. La clasificación cubre todo el préstamo, no cada función: un préstamo
de matrícula incluye su revalidación de identidad. Las rutas distinguen login,
catálogo, vista previa, admisión, consulta de estado y orden propia. El
confirmador automático queda en `background`; el monitor usa `monitor`.
No se exportan SQL, parámetros, cuentas, cookies, tokens ni identificadores.

Se conservan promesas y callbacks de pg y la liberación del cliente reutilizado.
El monitor comparte pool y la instrumentación tiene coste. Solo se agregan
préstamos liberados; los tiempos de distintos clientes se superponen y no
equivalen a segundos de duración de la prueba. SQL incluye espera de locks;
ocupación menos SQL también incluye aplicación, red y planificación.
La espera para obtener un cliente no identifica qué otro cliente causó la cola.

## Resultado de 100 usuarios

API 2 CPU/1 GiB; PostgreSQL 2 CPU/512 MiB; generador 1 CPU/512 MiB;
pool 10. Rampa 20 s, meseta 60 s, descenso 10 s salvo aborto. Cuentas nuevas,
un curso con diez grupos de diez cupos, sin pagos ni llamadas externas.
Se conserva la consulta automática de estado cada 500 ms del escenario de
diagnóstico. La web actual usa el botón «Consultar estado de la solicitud»
en `apps/web/src/features/enrollment/reservation-page.tsx` y su adaptador API
no incorpora polling. Por tanto, esta carga exigente no representa directamente
100 personas usando las pantallas; tampoco permite inferir capacidad para 2500.
No se cambió la frecuencia ni los umbrales para conseguir un resultado favorable.

- Login: 100 usuarios; confirmación recibida:
  54; SQL final confirmado:
  100; pendientes:
  0.
- p95 observado: login 5557.36 ms, lecturas
  4016.93 ms, admisión 3958.20 ms,
  confirmación 30196.90 ms.
- Recorrido completo: False; referencias provisionales:
  False; máximo observado de espera del pool:
  88.
- Invariantes individuales: sin sobreventa =
  True; sin duplicados =
  True.

Los percentiles de un ensayo abortado solo incluyen respuestas completadas.
El conteo SQL posterior al aborto no sustituye la confirmación al usuario.
La instrumentación cambió respecto de ensayos anteriores: no se atribuye una
mejora o regresión causal comparando sus tiempos directamente.

## Préstamos liberados por ruta y familia

Tiempos en ms; ocupación y SQL totales suman tiempos de conexiones simultáneas.
El p95 de espera pertenece a préstamos individuales, no a peticiones completas.

| Ruta | Familia | Préstamos | Ocupación total | Ocupación p95 | Espera pool p95 | SQL total | Consultas |
| --- | --- | --- | --- | --- | --- | --- | --- |
| login | identity | 400 | 55826.8 | 414.6 | 1427.7 | 55552.0 | 2800 |
| offerings | identity | 200 | 11723.6 | 186.8 | 1369.9 | 11658.0 | 700 |
| offerings | enrollment | 100 | 50121.7 | 987.1 | 1328.4 | 49742.8 | 3142 |
| preview | identity | 200 | 9000.5 | 159.4 | 1302.6 | 8905.1 | 700 |
| preview | enrollment | 100 | 33953.2 | 795.7 | 1283.3 | 33720.2 | 2449 |
| admission | identity | 308 | 10956.9 | 129.6 | 1256.6 | 10906.7 | 1078 |
| admission | enrollment | 154 | 26856.2 | 407.9 | 1154.5 | 26781.2 | 1894 |
| request-status | identity | 2536 | 67320.8 | 77.7 | 930.7 | 66941.5 | 8876 |
| request-status | enrollment | 1268 | 142540.2 | 245.8 | 946.2 | 141325.7 | 21072 |
| own-order | identity | 440 | 10460.0 | 64.6 | 818.2 | 10410.1 | 1540 |
| own-order | enrollment | 220 | 56886.6 | 651.9 | 885.4 | 56497.2 | 7260 |
| background | identity | 14 | 828.3 | 173.2 | 790.7 | 778.9 | 70 |
| background | enrollment | 116 | 35623.3 | 960.6 | 878.1 | 35253.1 | 3884 |
| background | other | 26 | 257.8 | 23.3 | 834.5 | 255.4 | 26 |
| monitor | identity | 45 | 498.6 | 36.7 | 889.3 | 490.4 | 45 |
| monitor | other | 90 | 1232.6 | 42.3 | 1059.8 | 1218.1 | 90 |
| other | other | 23 | 152.3 | 16.3 | 1237.4 | 150.3 | 23 |

## Decisión

La consulta de estado acumuló 67.32 s-cliente
en identidad y 142.54 s-cliente en matrícula,
frente a 35.62 s-cliente de matrícula en segundo
plano. Se registraron 2536 préstamos de identidad y
1268 de matrícula en esa ruta. Son préstamos liberados,
no necesariamente respuestas HTTP recibidas por el generador: hay operaciones
en curso cuando se aborta. El confirmador automático y otros trabajos comparten
`background`, así que no se atribuye todo ese tiempo exclusivamente a confirmar.

Esto prioriza reducir el trabajo de consulta de estado. Actualmente `request()`
en `queries.ts` descubre las órdenes propias y ejecuta el protocolo financiero
de lectura completo, además de lookup y actualización de actividad de sesión
en `PostgresSessionStore`. El siguiente experimento debe estudiar una lectura
específica para la intención solicitada, conservando propiedad, estado durable,
revocación y consistencia con el escritor. No se sustituye por una lectura sin
protección ni se modifica ese protocolo durante este diagnóstico. La frecuencia
representativa de consulta debe definirse por separado del perfil exigente actual.

La mayor ocupación acumulada observada, excluido el monitor, corresponde a
`enrollment` (345981.1 ms-cliente). Es una pista
de diagnóstico, no una atribución exclusiva ni una prueba de saturación de CPU.
Las filas anteriores permiten comparar identidad de consulta de estado y
lectura de matrícula, además del confirmador en segundo plano.

No se incorporan caché ni balanceador, ni se aumenta el pool por conjetura.
No se despliega el experimento retirado. Se conservan los umbrales originales.
Antes de subir a 250 VU se exige completar 100 y cumplir referencias de forma
consistente. El siguiente cambio debe atacar la familia medida, con un único
cambio de negocio por ensayo y regresión de revocación, expiración y cupos.
Siguen pendientes 2500 usuarios de matrícula, 500 de clases, población de
15000, mezcla de pagos simulados y aceptación D10. No hay capacidad acreditada.
