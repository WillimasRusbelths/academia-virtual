# US3 — Checkpoint técnico del administrador

2026-11-23. Entorno y versiones en [US1](us1-checkpoint.md).
[Resultados por grupo](session-results.json), [registro](session-coverage.md).

| Escenario | Evidencia de comportamiento |
| --- | --- |
| US3.1 | `admin-panel.test.tsx`, navegación por segmentos y `polish-recovery`: panel con destinos recibidos y cero GET de dominio. `polish-navigation`: 18 destinos positivos, incluido catálogo permitido a admin, detalles, materiales/clases/aula y retorno. |
| US3.2 | El panel no recibe totales ni clientes. `polish-recovery`: listado real de cuentas con cinco filas y total mayor que cinco, separado de las lecturas del panel. Las etiquetas de los listados se conservan; no se presentan ingresos, ocupación o incidencias resueltas. |
| US3.3 | AU01/AU02/AU03: conflicto de precio, respuesta perdida con misma identidad y seguimiento que no resuelve economía. P01/P02 y D12: confirmación/revisión y diagnóstico reservado. No se repiten comandos por volver al panel (`polish-navigation`). |
| US3.4 | `polish-recovery`: alumno/docente en URL de cuentas denegados antes de lecturas de dominio. Regresión de cuentas: control real, filtros, alta/verificación/activación, restricciones y 503 recuperable. |

La composición conserva rutas y guardas contra `52ed047` según
[paridad estática](session-parity.json). El fingerprint financiero sintético de
pulido/materiales se verifica por fixture; la paridad de archivos no sustituye
esa comprobación de estado.

Sin aceptación de integración Izipay, resolución económica, indicadores nuevos,
consentimiento humano, lector real ni operación pública. Los conteos se cierran
por último resultado de cada caso, no por suma de ejecuciones repetidas.
