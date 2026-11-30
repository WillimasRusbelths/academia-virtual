# Entrega del Sprint 2

<!-- capacity-targets-20261127 -->
> **Aclaración vigente del responsable, 2026-11-27:** objetivo de **2500 usuarios
> concurrentes en matrícula y 500 en clases**, ambos sin acreditar. Prevalece sobre
> la interpretación anterior de 2500 activos agregados. La coincidencia de ambas
> cargas requiere un ensayo conjunto; no se presume aprobada. Los históricos no
> cambian. [Protocolo inicial de matrícula](../../load-tests/enrollment/README.md).

Corte documental actualizado: **2026-11-30**. Esta carpeta reúne la implementación y sus evidencias;
no declara terminado el MVP ni aprobados todos los atributos de calidad.

## Entregables y estado

| Entregable de la consigna | Dónde mostrarlo | Estado y alcance |
| --- | --- | --- |
| Código según arquitectura propuesta | [Arquitectura implementada](../02-arquitectura-software/implementacion-sprint2.md), `apps/api` y `apps/web` | Monolito modular por capas/Clean Architecture; dependencias y ejemplos enlazados |
| Primera versión funcional | [Inicio del proyecto](../../README.md) y evidencias 001–006 enlazadas en la arquitectura | Flujos locales y pantallas por rol con marca AcademiaMedix; pago aprobado en Mercado Pago sandbox y matrícula verificados. Video externo y aceptación integral pendientes |
| SDD: especificaciones, aceptación y tareas técnicas | [Especificaciones 001–006](../../specs/) | Cada feature conserva `spec.md`, `plan.md`, `tasks.md`, contratos y verificación; tareas pendientes no se marcan completas |
| API REST con OpenAPI/Swagger | [Guía API](../api/README.md) | 89 operaciones documentadas; JSON validado y UI comprobada localmente |
| Pruebas automatizadas y cobertura | [Informe Vitest](../testing/README.md) | 1011 API + 908 web aprobadas el 2026-11-30; líneas API 24,86 %, web 68,38 %. Vitest según alternativa autorizada por la profesora |
| BD y estrategia de caché | [Análisis y decisión](analisis-bd-cache-escalado.md) | Pool, persistencia, consultas y resultados históricos; caché/balanceo condicionados a medición, sin incorporación de Redis |
| SOLID y patrones aplicables | [Diseño interno](../03-diseno-de-software/diseno-interno/principios-de-diseno.md) y [patrones](../03-diseno-de-software/diseno-interno/patrones-de-diseno.md) | Ejemplos concretos del código; no se afirma sustituibilidad completa por tener interfaces |
| Evidencias de atributos de calidad | [Matriz EQ-01–EQ-11](matriz-validacion.md) | Resultado, alcance, fuente y pendiente por escenario; capacidad objetivo sin acreditar |
| Integración continua recomendada | [Workflow](../../.github/workflows/v00-linux.yml) y [guía de cobertura](../testing/README.md) | Configuración local revisada; ejecución remota no acreditada |

## Diagnóstico de carga inicial

[Línea base de reservas de 2, 50 y 100 VU](evidence/matricula-linea-base.md),
con HTTP/PostgreSQL reales e invariantes verificadas por ejecución. El ensayo
de 100 VU abortó; no acredita la capacidad objetivo. El
[protocolo de optimización](optimizacion-reservas.md) conserva la hipótesis y
verificaciones del ajuste del despacho y su repetición.

## Qué falta para completar la validación

Estado vigente: se retiró el experimento adverso de lecturas y se recuperó la
variante anterior para continuar el desarrollo. El
[diagnóstico por préstamos del pool](evidence/aislamiento-pool.md) separa la
espera y retención de conexiones de identidad y matrícula. Pasaron 229 casos
PostgreSQL/diagnóstico sobre el código recuperado. El experimento y sus
resultados conservan su paquete original; no se presentan como código vigente.
La nueva carga de 100 VU confirmó las 100 reservas en SQL, sin sobreventa ni
duplicados, pero k6 recibió solo 54 confirmaciones antes del aborto; p95 de
confirmación 30,20 s. Sigue sin aprobar tiempos. Se prioriza estudiar la lectura
de estado: acumuló 209,86 s-cliente de ocupación frente a 35,62 s-cliente de
matrícula en segundo plano, bajo polling de diagnóstico cada 500 ms. La web
vigente consulta mediante botón manual; no se equipara esa carga a personas.
[Paquete del diagnóstico](../../artifacts/sprint2-aislamiento-pool.zip).

Ensayo previo del 2026-11-29: [lecturas y bloqueos](evidence/lecturas-bloqueos.md).
Se redujeron consultas repetidas conservando las garantías de concurrencia,
pero la carga empeoró respecto de su nueva línea base: k6 observó 98 → 36
confirmaciones y SQL final registró 100 → 43. La confirmación p95 fue
29,25 → 30,57 s. No hubo sobreventa ni duplicados; quedaron 57 solicitudes
pendientes. Es un experimento local sin aprobación de rendimiento, no una
optimización acreditada para producción. No se sube a 250 VU. Las pruebas y
los tres ensayos, incluido el intento intermedio adverso, están conservados en
[el paquete de evidencias](../../artifacts/sprint2-lecturas-bloqueos.zip).

Actualización del 2026-11-28: el [informe de optimización de reservas](evidence/optimizacion-reservas.md)
conserva los intentos adversos y las regresiones. Con 100 VU, la variante C
registró finalmente 100 reservas en SQL, pero abortó por confirmaciones tardías;
no aprobó el recorrido de clientes. La repetición con dos CPU para PostgreSQL
(`enrollment-load-372a10b8535a`) no tiene informe final: no se considera aprobada.
Se ejecutó una [nueva comparación completa de CPU PostgreSQL](evidence/recursos-postgresql.md):
ambas variantes fallaron sus referencias. Con dos CPU, k6 observó 53 confirmaciones
antes del aborto por espera superior a 30 s; SQL final registró 100 reservas válidas.
No se sube a 250 VU ni se adopta un cambio de producción con este resultado.
El [diagnóstico posterior del pool y despacho](evidence/pool-despacho.md) añade
un lote acotado sobre una conexión del mismo pool. Pasaron 27 controles
unitarios/arquitectura y 225 casos PostgreSQL/diagnóstico. En la nueva pareja de
100 VU, k6 observó 30 → 72 confirmaciones antes de abortar; ambas dejaron 100
reservas válidas en SQL. Login/admisión cumplieron sus referencias tras el ajuste,
pero lecturas y confirmación siguen fallando. La capacidad no queda aprobada.
Se mantienen pendientes la capacidad objetivo y la decisión de incorporar
caché o balanceador. No se ha implementado ninguno de los dos.

1. Acordar escenario/entorno/umbrales D10 y ejecutar carga progresiva hasta
   2000 VU conforme a la consigna, guardando resultados y recursos del generador
   y servidor. Los objetivos propios son 2500 en matrícula y 500 en clases; siguen pendientes.
   El ensayo histórico de 1000 no aprobó sus referencias y se conserva como tal.
2. Ejecutar los escenarios restantes en el entorno que se vaya a acreditar:
   capacidad de matrícula y chat, recuperación operativa con RPO/RTO definidos,
   y regresión pertinente de seguridad de la versión integrada actual.
3. Completar el escenario rechazado y la entrega externa de notificaciones de
   Mercado Pago sandbox; el pago aprobado y su matrícula ya fueron verificados.
   Ensayar OBS/YouTube y SMTP reales. La carga utiliza pagos simulados y no llama
   a la pasarela. No se habilitan cobros reales.
4. Resolver aceptación humana/integral y pendientes de las features; registrar
   una ejecución remota de CI si se desea mostrarla como evidencia ejecutada.

La cobertura es evidencia disponible y también una limitación: no hay un umbral
académico aprobado registrado. No confundir 1919 casos aprobados con cobertura
completa del backend ni con aceptación de todos los requisitos.

## Recorrido para presentar al profesor

1. Abrir la [arquitectura vigente](../02-arquitectura-software/implementacion-sprint2.md)
   y explicar web → entrada API → aplicación/dominio → adaptadores PostgreSQL.
   Mostrar el ejemplo real de login y la separación de dependencias.
2. Levantar el entorno siguiendo el README/guía API. Recorrer las pantallas
   locales de los tres roles con cuentas de demostración; anunciar las simulaciones.
3. Abrir `http://localhost:5173/api/docs/` con el entorno de revisión activo.
   Mostrar rutas, esquemas, respuestas y una operación permitida. La
   [guía API](../api/README.md) explica cookies/CSRF y las limitaciones de ejecución.
4. Mostrar el [reporte HTML de cobertura](../testing/README.md), sus totales y
   archivos con baja cobertura. Los resultados históricos conservan su fecha.
5. Abrir la [matriz](matriz-validacion.md), mostrar un resultado favorable y el
   incumplimiento de carga; explicar qué se midió y qué falta sin ocultar fallos.

Las capturas/diagramas anteriores se conservan como antecedentes; el diagrama
Mermaid de implementación es la vista actual para esta presentación.
