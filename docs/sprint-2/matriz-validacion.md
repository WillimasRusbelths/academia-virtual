# Matriz de validación de atributos de calidad — Sprint 2

<!-- capacity-targets-20261127 -->
> **Aclaración vigente del responsable, 2026-11-27:** objetivo de **2500 usuarios
> concurrentes en matrícula y 500 en clases**, ambos sin acreditar. Prevalece sobre
> la interpretación anterior de 2500 activos agregados. La coincidencia de ambas
> cargas requiere un ensayo conjunto; no se presume aprobada. Los históricos no
> cambian. [Protocolo inicial de matrícula](../../load-tests/enrollment/README.md).

Corte documental: **2026-11-27, America/Lima**. Los once IDs EQ y los atributos
AC01–AC07 proceden del [Sprint 1](../01-analisis-de-sistema/08-escenarios-atributos-calidad.md).
No se sustituyen objetivos ni se ejecutan pruebas por actualizar esta matriz.
Los enlaces a informes históricos acreditan solo su fecha, revisión y entorno.

**CUMPLE LOCAL**: se obtuvo la medida indicada en el ensayo delimitado.
**PARCIAL**: hay evidencia de una parte; falta una condición del escenario.
**NO CUMPLE REFERENCIAS**: el ensayo se ejecutó y sus resultados no alcanzaron
sus referencias declaradas. **PENDIENTE**: no existe la ejecución exigida.
Los umbrales provisionales de D10 se distinguen de criterios aprobados.

| Escenario / atributo | Prueba y resultado esperado | Resultado observado y evidencia | Estado de evaluación | Qué falta para cerrar el alcance |
| --- | --- | --- | --- | --- |
| **EQ-01 · AC01** Acceso secuencial | 20 accesos válidos; al menos 19 muestran inicio autorizado en <3000 ms | [T105, 2026-10-18](../../specs/001-identidad-acceso-roles/evidence/login-timing.md): 20/20, 118,2–396,1 ms en el ensayo principal. No es carga concurrente | **CUMPLE LOCAL** en esa revisión | Repetir si se pretende acreditar la versión integrada actual o un entorno distinto; conservar protocolo y duraciones individuales |
| **EQ-02 · AC01** Sesiones concurrentes | Histórico ID-LOAD-01: 1000 sesiones válidas durante la meseta; referencias provisionales `/me` p95<500 ms, p99<1000 ms, login p95<3000 ms, error inesperado<1 % | [T103, recursos del 18/10](../../specs/001-identidad-acceso-roles/evidence/load-resources.md): PG2/k6 CPU1, `/me` p95=1940,833 ms, p99=2641,435 ms; cero errores inesperados observados, pero nueve sesiones creadas después de iniciar meseta. Otros perfiles tampoco aprobaron | **NO CUMPLE REFERENCIAS**; capacidad sin aprobar | Acordar D10 y entorno/generador; ejecutar escenario vigente hasta 2000 VU para la consigna y evaluar 2500 en matrícula y 500 en clases con sus escenarios propios. No extender los históricos |
| **EQ-03 · AC01** Cómputo de autenticación | Dos trabajos Argon2 simultáneos, cola≤50, espera≤5 s, rechazo seguro de saturación sin reducir seguridad | [Reglas/límites](../../specs/001-identidad-acceso-roles/evidence/reglas-credenciales-limites.md), [investigación de carga](../../specs/001-identidad-acceso-roles/evidence/load-investigation.md) y [enumeración](../../specs/001-identidad-acceso-roles/evidence/enumeration.md): límites y comportamiento local; ID-LOAD-02 histórico no demuestra capacidad general | **PARCIAL**, controles locales respaldados | Conservar medición de cola, espera, CPU/memoria y rechazos en el destino que se vaya a evaluar; no equiparar autenticaciones/s a usuarios activos |
| **EQ-04 · AC02** Recuperación | Restore aislado, integridad, migraciones e invalidación de secretos antes de reabrir; medir recuperación | [Identidad](../../specs/001-identidad-acceso-roles/evidence/recovery.md), [matrícula](../../specs/003-reservas-ordenes-matricula/evidence/recovery.md), [materiales](../../specs/004-materiales-estudio/evidence/recovery.md), [clases](../../specs/005-clases-chat/evidence/recovery.md) y [006](../../specs/006-pulido-aplicacion/evidence/recovery-checkpoint.md): ensayos locales delimitados | **PARCIAL**, recuperación local probada | D13: destino externo, custodia/copia/clave, retención, responsables y metas RPO/RTO; medir ejercicio operativo. Un volumen Docker no sustituye un respaldo |
| **EQ-05 · AC03** Matrícula y cupos | Cero sobreventa/duplicados, precios y plazo correctos; carga de 2500 usuarios en matrícula, con mezcla y latencias definidas | [T084 de 003](../../specs/003-reservas-ordenes-matricula/evidence/acceptance.md) y pruebas de [concurrencia de oferta](../../apps/api/tests/integration/academic-offering-concurrency.spec.ts), [reservas](../../apps/api/tests/integration/reservations-execution.spec.ts) y [pagos](../../apps/api/tests/integration/enrollment-payments.spec.ts): consistencia local; [línea base real de reservas 2/50/100 VU](evidence/matricula-linea-base.md), sin pagos ni carga objetivo | **PARCIAL** para integridad; **PENDIENTE** para capacidad | Definir mezcla/ventana/umbrales D10; k6 aislado, cuentas distintas y verificaciones SQL antes/después; conservar pagos simulados fuera de Izipay real |
| **EQ-06 · AC03** Clases/video/chat | Ensayar 500 usuarios en clases y medir conexiones activas, mensajes, reconexión, latencia y reproducción real | [005](../../specs/005-clases-chat/evidence/final-acceptance.md) y [recursos locales](../../specs/005-clases-chat/evidence/local-resources.md): cinco sockets reales, recuperación de cambios y controles propios; proveedor/player simulado | **PARCIAL** para chat funcional; **PENDIENTE** para capacidad y medios externos | T083/D10 para carga; T039/T040/T081 para OBS→YouTube y reproducción real. No equiparar páginas abiertas, sockets, personas y espectadores |
| **EQ-07 · AC04** Seguridad de identidad/transporte | Denegar todos los negativos del conjunto, sin datos/efectos; revocación y caducidad 30 min/8 h; CSRF/cookies/logs | [US5](../../specs/001-identidad-acceso-roles/evidence/us5.md), [T106](../../specs/001-identidad-acceso-roles/evidence/regression.md), [revisión de identidad](../../specs/001-identidad-acceso-roles/evidence/acceptance.md); [Swagger/Chrome 27/11](../api/evidence/browser-verification.json): `/me` 401, logout 204 con CSRF y escritura sin CSRF 403 | **CUMPLE LOCAL** para los conjuntos ejecutados; aceptación integral de identidad pendiente | Si se quiere acreditar toda la versión integrada actual, repetir su regresión de seguridad pertinente y resolver los pendientes humanos/hallazgo CLI. No inferir seguridad universal |
| **EQ-08 · AC04** Acceso académico directo | Denegar recursos propios ajenos, acceso tras fin de matrícula y cruces de chat; declarar límite externo del video | [004](../../specs/004-materiales-estudio/evidence/final-acceptance.md), [005](../../specs/005-clases-chat/evidence/final-acceptance.md), pruebas [materiales/matrícula](../../apps/api/tests/integration/materials-enrollment.spec.ts) y [acceso a clases](../../apps/api/tests/integration/classes-access.spec.ts): controles propios reales | **PARCIAL** para escenario completo; controles locales respaldados | Ensayo de referencia compartida y reproducción externa pendiente. La autorización del aula no protege los segmentos de YouTube ni evita grabaciones |
| **EQ-09 · AC05** Integridad de pagos | Efecto único, importes/moneda válidos y transacción atómica; autenticidad del proveedor aparte | [T084](../../specs/003-reservas-ordenes-matricula/evidence/acceptance.md), [invariantes](../../apps/api/src/modules/enrollment/domain/payment-invariants.test.ts), [verificación](../../apps/api/src/modules/enrollment/domain/payment-verification.test.ts) y [PG/pagos](../../apps/api/tests/integration/enrollment-payments.spec.ts): pagos verificados simulados | **PARCIAL / SIMULADO**; **PENDIENTE Izipay** | Implementar/validar protocolo y autenticidad en sandbox Izipay; acceso/tarifas/modalidad D02. No presentar una simulación como notificación auténtica ni cobro externo |
| **EQ-10 · AC06** Mantenibilidad | Conservar dependencias, contratos y regresiones al cambiar módulos/adaptadores | [Capas](../../apps/api/tests/architecture/layers.spec.ts), [imports](../../apps/api/tests/architecture/import-boundaries.spec.ts), [políticas](../../apps/api/tests/architecture/endpoint-policies.spec.ts); [27/11: 995 API + 905 web](../testing/README.md), lint/configuración y compilación verificados en sus informes | **PARCIAL**, límites y ejemplos comprobados | Una firma TypeScript no acredita sustituibilidad completa: falta el ensayo de proveedor externo real o suite común cuando se afirme esa capacidad. CI configurado, ejecución remota sin acreditar |
| **EQ-11 · AC07** Caída de correo | HTTP continúa, entregas persistidas se reintentan/recuperan y no renuevan secretos ni duplican efectos de consumo | [Entregas](../../specs/001-identidad-acceso-roles/evidence/entregas-persistidas.md), [retención](../../specs/001-identidad-acceso-roles/evidence/retention.md), [US7](../../specs/001-identidad-acceso-roles/evidence/us7.md) y [aceptación V13](../../specs/001-identidad-acceso-roles/evidence/acceptance.md): SMTP/Mailpit local y recuperación funcional | **PARCIAL**, mecanismos locales probados | Entrega externa real, configuración/costos del proveedor y ejercicio operativo de caída/reanudación. Aceptación SMTP no garantiza llegada/lectura en buzón |

## Evidencia transversal nueva ya disponible

- [Diagnóstico y lote acotado del despacho](evidence/pool-despacho.md), EQ-05/EQ-10:
  27 controles unitarios/arquitectura y 225 PostgreSQL/diagnóstico aprobados en
  esta revisión. K6 observó 72/100 confirmaciones antes de abortar; SQL final
  conservó 100 reservas correctas. Login/admisión cumplen sus referencias;
  lecturas/confirmación no. No cambia el estado pendiente de capacidad.

- Actualización 2026-11-28: [comparación de PostgreSQL con 100 VU](evidence/recursos-postgresql.md),
  aplicable a EQ-05. Con dos CPU quedaron 100 reservas correctas en SQL, pero
  k6 solo observó 53 confirmaciones antes de abortar por espera superior a 30 s.
  Ambas cuotas fallaron las referencias. La capacidad de 2500 sigue pendiente;
  caché y balanceador no se incorporaron. No se acredita EQ-06 con este ensayo.

- [OpenAPI/Swagger](../api/README.md): 88 operaciones REST documentadas; no convierte
  sus ejemplos en pruebas de carga ni completa Izipay.
- [Cobertura Vitest](../testing/README.md): API 23,27 % y web 68,28 % de líneas en las
  suites seleccionadas; dominio backend 89,84 %. Incluye archivos no ejecutados.
  No suma integración/E2E y no es porcentaje de requisitos aceptados.
- [Pulido 006](../../specs/006-pulido-aplicacion/evidence/final-acceptance.md): aceptación
  local de interfaz por alcance, con límites del método humano/NVDA conservados.

## Protocolo pendiente para la carga académica

Estado vigente: los cambios del experimento de lecturas se retiraron tras su
resultado adverso. El [diagnóstico por préstamos](evidence/aislamiento-pool.md)
registra la regresión sobre la variante recuperada y la nueva carga de 100 VU;
sus resultados no acreditan por sí solos los objetivos de matrícula y clases.
Pasaron 229/229 casos sobre la revisión recuperada. La carga de 100 VU dejó
100 reservas válidas en SQL, con 54 confirmaciones observadas por k6 y p95
30,20 s: recorrido y referencias fallidos. Se conservan el polling de 500 ms y
los umbrales; no representa directamente la consulta manual de la interfaz.

Actualización EQ-05/EQ-10, 2026-11-29: [lecturas y bloqueos](evidence/lecturas-bloqueos.md).
27 controles unitarios/arquitectura y 228 casos PostgreSQL/diagnóstico pasaron
con el coordinador ajustado y CTE OR; tras cambiar únicamente el predicado a
UNION pasaron 51 casos de consultas/persistencia/HTTP, incluidos en los 228.
No se suman como casos nuevos ni se afirma repetir los 228 sobre UNION.
El primer ensayo de regresión tuvo un fallo HTTP no reproducido; se conserva
sin causa confirmada. La carga final de 100 VU falló: 36 confirmaciones k6,
43 SQL y 57 pendientes; sin sobreventa ni duplicados. No acredita capacidad.

La [línea base de 2/50/100 VU](evidence/matricula-linea-base.md) ya tiene resultados;
el [ajuste del despacho](optimizacion-reservas.md) se evalúa por separado. El
escenario completo sigue **sin aprobación de capacidad**. Proponer escalones
50→100→250→500→1000→1500→2000→2500 VU en matrícula; acordar antes el escenario, duración de cada
escalón/meseta, población, mezcla, pausas, entorno, latencias y tasa de error aceptable.
Clases se evalúa por separado hasta 500 usuarios, con chat y video delimitados.
No se altera el histórico de 1000 sesiones de identidad. El diagnóstico inicial
de reserva no valida por sí solo la matrícula pagada ni el escenario completo.

1. Usar proyecto/esquema y cuentas sintéticos exclusivos; generador separado del
   servidor si se pretende evaluar capacidad del destino. Conservar cuotas/recursos
   reales y versión de fuentes. No usar la revisión manual con datos conservados.
2. Medir usuarios/sesiones válidos realmente activos y RPS, no solo VU configurados;
   latencias p50/p95/p99 por operación, errores por código y causas de descarte.
3. Medir CPU, memoria, GC/event loop, cola de hashes, espera del pool, tiempo SQL,
   bloqueos, WAL y recursos/iteraciones descartadas del propio generador.
4. Comprobar cupos, compromisos, precios, idempotencia y permisos antes/después.
   No incluir cobros reales ni llamar a Izipay/YouTube en una carga simulada.
5. Conservar fallos y abortos. Acordar paradas por OOM, espera de hashing >5 s,
   crecimiento no acotado de colas o fallo del monitor. Las condiciones heredadas
   del protocolo histórico no se eliminan silenciosamente.
6. Ejecutar primero una línea base; cambiar una variable por experimento. Usar el
   [diagnóstico de BD/caché/balanceo](analisis-bd-cache-escalado.md) para decidir qué
   cambio probar. Una gráfica favorable no sustituye las invariantes funcionales.

Hasta acordar y ejecutar ese protocolo, EQ-02/EQ-05/EQ-06 conservan sus límites.
Esta matriz no marca tareas externas completadas ni atribuye una aprobación al profesor.
