# US2 — Checkpoint técnico del docente

2026-11-23. Mismo entorno y versiones de [US1](us1-checkpoint.md).
[Conteos efectivos](session-results.json), [registro común](session-coverage.md).

| Escenario | Evidencia de comportamiento |
| --- | --- |
| US2.1 | Adaptador docente: una llamada page=1/pageSize=5 con signal, orden/nulos intactos. `polish-recovery`: cinco de más de cinco grupos reales, error con recuperación manual y vacío real. `polish-navigation`: los nueve destinos positivos y retorno, tres anchos. |
| US2.2 | D01 abre grupos por Tab/Enter; destinos propios de materiales/clases/aula en el inventario positivo. Las regresiones de materiales, gestión de clases/chat/video/moderación conservan confirmaciones, revisión y control de acceso. |
| US2.3 | D05/D06: vacío y referencia ajena después de un control positivo. D09: revocación/cambio de rol. D10: respuesta retrasada después de logout. D11: quitar asignación retira acceso en la siguiente consulta. `polish-recovery`: inhabilitado sin datos y reasignación real de un borrador retira ese grupo del panel al consultar de nuevo, conservando los grupos propios restantes y la regla terminal de cancelados. |
| US2.4 | `teacher-panel.test.tsx` y `dashboard-sources.test.ts`: capacidad máxima nullable, estado y horario conservados, sin occupancy en la proyección. Texto explícito de ocupación/disponibilidad no calculadas. D12 reserva diagnóstico de revisión para admin. |

`dashboard-state.test.ts` prueba el retiro/aborto de la sección reutilizada y
rechaza más de cinco filas o un total incoherente. La reasignación se comprueba
con API/PG y navegador en lugar de duplicar el controlador en una prueba estática
del componente. No hay padrón, asistencia, notas ni acceso financiero docente.

El panel no agrega sondeo: el permiso actual se comprueba en cada lectura o
acción existente. Las observaciones reales, lector y video externo permanecen
pendientes; este checkpoint es técnico y no cierra la aceptación integral.
