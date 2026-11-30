# 006 — Revisión y aceptación del pulido

2026-11-26, America/Lima. **ACEPTADO EL ALCANCE LOCAL DE PULIDO 006 — 57/57 tareas completas**.
Continuación local de `52ed047`, rama `feat/006-pulido-aplicacion`, árbol modificado
sin nuevo commit, push, Actions remoto, contratación o publicación.
El informe revisa el alcance completo de 006; no acredita aceptación integral del
MVP, de 005/007 ni operación pública.

## Decisión y método

T053 sincroniza spec, plan, quickstart y hoja de ruta. T054 revisa los 20 FR,
ocho SC, 20 escenarios, 32 patrones/39 variantes y 14 familias, con las
[12 validaciones](../verification.md) reconciliadas por T052. T055 exige las
comprobaciones finales antes de marcar la aceptación del alcance de pulido.
La [auditoría del bloque](t053-t055-results.json) registra ese resultado.

A significa automatización técnica; Hc/Lc validación humana/lector comunicada
por el participante. [T050/T051](t050-t051-results.json) quedan completas por
confirmación final del responsable: una persona P06-01, consentimiento específico
para tres roles, recorridos sin fallos, NVDA y validación con teclado. El guion,
las teclas y los destinos explicados previamente se conservan como ayuda.
No hubo escucha ni observación directa del agente. Las 16 filas del guion y las
14 familias vinculan esa confirmación de alcance; no son 30 relatos individuales.
El detalle de anuncios, pronunciación, dificultad y foco por control no se recogió.
Esta limitación del método permanece explícita en la aceptación del responsable.

## Cobertura por audiencia

| Audiencia | Recorridos y cobertura técnica | Validación humana registrada |
| --- | --- | --- |
| Pública/visitante | Siete destinos: entrada, login, registro, verificación, contraseña inicial, recuperación y restablecimiento | Reconocimiento NVDA y validación general comunicados; visitante no es cuarto rol |
| Alumno | 15 destinos por ancho. Login → inicio → reserva con cupos y sin resultados → orden/detalle → matrícula/detalle; materiales, clases/aula, perfil y oferta | Acceso, rol y grupo/cupos concretamente comunicados; clases/órdenes/matrícula y alcance final teclado/NVDA aceptados con guía |
| Docente | Nueve destinos por ancho: inicio → grupos/listado/detalle → materiales y clases/gestión/chat/moderación, perfil y retorno | Recorrido principal sin fallos y confirmación final del alcance con teclado/NVDA; relato agregado con guion previo |
| Administrador | 18 destinos por ancho: inicio, cuentas, oferta, precios, compromisos/incidencias, materiales, clases/chat/moderación y perfil | Recorrido principal sin fallos y confirmación final del alcance con teclado/NVDA; relato agregado con guion previo |

Son 49 visitas positivas por ancho y tres roles de cuenta. Índigo editorial
cubre todas las pantallas y recorridos existentes, incluido acceso/recuperación.
El panel alumno y los componentes compartidos heredados son avance reutilizado;
las familias y los paneles docente/admin también están implementados.
[Inventario con tareas](../route-coverage.md) y [familias](us4-checkpoint.md).

## Calidad y regresión

Resultados efectivos de [T047](automated.md) y [T048](parity.md), con hashes
de fuentes revisados de nuevo al cierre. Esta pasada documental no ejecuta
nuevamente lint, tipos, build o suites de producto ni suma sus checkpoints.

| Comprobación | Resultado conservado |
| --- | --- |
| Lint y arquitectura | PASS |
| Tipos | PASS: siete proyectos y comprobación adicional del test de correo |
| Build API/web | PASS; advertencia de chunk JS >500 kB conservada |
| Unitarias | API 987/987 + web 905/905 = 1.892 |
| E2E | 808/808 únicos: 649 heredados + 159 pulido, 15 configuraciones; cero fallos/skips/retries seleccionados |
| PG/HTTP/Socket.IO | 3.811 casos/161 archivos: inicialmente 3.809 PASS + 2 FAIL, código 1 |
| Verificación de correcciones API | Correo 25/25 y adaptadores TLS 25/25, código 0; no se añaden al total ni equivalen a pase conjunto limpio |
| Argon2/SMTP | 2/2 |
| Paridad de datos | 138 comparaciones financieras/cupos/períodos, cero diferencias |
| Paridad estática | 32 patrones/39 variantes, tres roles, nueve contratos idénticos; cero backend de producto/migraciones modificados |
| CI local | 14 grupos heredados intactos + pulido; sin Actions remoto |

Las dos incidencias originales fueron de prueba/laboratorio y se conservan
con su resolución en T047. No queda un fallo de autorización o integridad
introducido por 006 documentado sin resolver. No se ocultan fallos mediante
skips, reintentos, suma de repeticiones o sustitución del código de salida inicial.
La paridad no se infiere de capturas. Se conservan reglas API, permisos, dinero,
vigencias, cupos, confirmaciones, revisión, recuperación y negocio de 001–005.

## Revisión de los 20 FR y ocho SC

Las conclusiones se limitan a los métodos y entorno ensayados; «Conforme técnico»
no convierte un estado no relatado en observación humana. SC-005/007 se aceptan
con el método declarado por el responsable, sin certificación de accesibilidad.

| ID | Evidencia propia / validaciones | Decisión dentro del alcance de 006 |
| --- | --- | --- |
| FR-001 | [Paneles US1](us1-checkpoint.md), [US2](us2-checkpoint.md), [US3](us3-checkpoint.md); V006-01/03/04 | Conforme: panel por rol y destinos actuales; Hc tres roles con guía. |
| FR-002 | [US1](us1-checkpoint.md); V006-01/02 | Conforme: vigencia/histórico/órdenes separados; recorrido alumno aceptado por responsable. |
| FR-003 | [US2](us2-checkpoint.md); V006-03 | Conforme: grupos y operaciones docentes propias; sin padrón ni finanzas nuevas. |
| FR-004 | [US3](us3-checkpoint.md); V006-04 | Conforme: destinos administrativos existentes y restricciones conservadas. |
| FR-005 | [US1](us1-checkpoint.md), [US2](us2-checkpoint.md), [US3](us3-checkpoint.md); V006-01/03/04/06 | Conforme técnico: total autorizado y vista parcial; sin agregados de una sola página. |
| FR-006 | [US1](us1-checkpoint.md); V006-02 | Conforme técnico: estados reales y acceso vigente; señal externa no acreditada. |
| FR-007 | [Inventario](../route-coverage.md), [familias US4](us4-checkpoint.md); V006-08 | Conforme: 32 patrones/39 variantes, acceso/recuperación y todos los roles. |
| FR-008 | [US4](us4-checkpoint.md), [contraste](contrast.md); V006-08 | Conforme: marco/componentes/navegación compartidos; guiones aceptados con guía. |
| FR-009 | [Carreras](us4-automated.md), [US4](us4-checkpoint.md); V006-07/08 | Conforme técnico: directas/recarga/historial sin escrituras adicionales. |
| FR-010 | [Contraste y reflujo](contrast.md), [US4](us4-checkpoint.md); V006-08/10 | Conforme técnico: 360/768/1280 y texto 200%; móvil físico/zoom humano no acreditados. |
| FR-011 | [Accesibilidad](accessibility.md), [US4](us4-checkpoint.md); V006-09 | Conforme en entorno ensayado: automatización de foco y validación final con teclado declarada. |
| FR-012 | [Accesibilidad](accessibility.md); V006-09/10 | Conforme en entorno ensayado: estructura/contraste y validación NVDA declarada; detalle de anuncios no recogido. |
| FR-013 | [Recuperación](recovery-checkpoint.md), [carreras](us4-automated.md); V006-05/06/07 | Conforme técnico en combinaciones/estados aplicables documentados; variantes humanas sin relato no observadas. |
| FR-014 | [Carreras](us4-automated.md), [paridad](parity.md); V006-07/11 | Conforme técnico: confirmaciones, revisiones y consulta manual sin replay automático. |
| FR-015 | [US1](us1-checkpoint.md), [US2](us2-checkpoint.md), [US3](us3-checkpoint.md), [paridad](parity.md); V006-01/02/03/04/11 | Conforme técnico: autorización servidor, pertenencia y vigencia; ocultar enlaces no sustituye guardas. |
| FR-016 | [Carreras y sesión](us4-automated.md), [regresión](automated.md); V006-05 | Conforme técnico: retiro de datos/borradores/URLs/socket/player y respuestas tardías. |
| FR-017 | [Decisiones R03/R04](../research.md), [paridad](parity.md); V006-01/03/04/11 | Conforme: lecturas existentes acotadas; sin endpoints ni agregados nuevos. |
| FR-018 | [US2](us2-checkpoint.md), [US3](us3-checkpoint.md), [modelo](../data-model.md); V006-03/04 | Conforme: padrón/ocupación/asistencia/notas y finanzas nuevas permanecen excluidos. |
| FR-019 | [Regresión completa](automated.md), [paridad](parity.md); V006-11 | Conforme por regresión reconciliada y paridad; dos incidencias iniciales verificadas tras corregir prueba/laboratorio. |
| FR-020 | [Registro humano](human-acceptance.md), [lector](accessibility.md), [regresión](automated.md); V006-10/11/12 | Conforme: métodos, guía, límites del relato y pendientes externos conservados. |
| SC-001 | [Inventario](../route-coverage.md), [US1](us1-checkpoint.md), [US2](us2-checkpoint.md), [US3](us3-checkpoint.md); V006-01/02/03/04/08 | Conforme técnico: destinos y denegaciones inventariados para tres roles. |
| SC-002 | [US1](us1-checkpoint.md), [US2](us2-checkpoint.md), [US3](us3-checkpoint.md), [recuperación](recovery-checkpoint.md); V006-01/03/04/06 | Conforme técnico: cero/una/varias páginas, datos y significado del conjunto autorizado. |
| SC-003 | [Familias US4](us4-checkpoint.md), [inventario](../route-coverage.md), [recuperación](recovery-checkpoint.md); V006-08 | Conforme: revisión técnica de todas las familias; validación humana de alcance aceptada con límites. |
| SC-004 | [Contraste/reflujo](contrast.md), [US4](us4-checkpoint.md); V006-08/10 | Conforme técnico en tres anchos y texto 200%; sin certificar dispositivo móvil físico. |
| SC-005 | [Accesibilidad](accessibility.md), [contraste](contrast.md); V006-09/10 | Aceptado en entorno ensayado: teclado/contraste técnicos y confirmación de alcance teclado/NVDA del responsable. |
| SC-006 | [US1](us1-checkpoint.md), [US2](us2-checkpoint.md), [US3](us3-checkpoint.md), [US4](us4-checkpoint.md); V006-02/03/04/05/06/07/08 | Conforme técnico: panel/destino/retorno y estados/carreras; validación humana de guiones declarada. |
| SC-007 | [Consentimiento y relatos](human-acceptance.md); V006-12 | Aceptado por responsable: consentimiento específico, una persona/tres roles, guiones con ayuda y teclado/NVDA; relato agregado. |
| SC-008 | [Regresión](automated.md), [paridad](parity.md), esta reconciliación; V006-05/07/11/12 | Revisión reconciliada completa; sin fallo introducido de autorización/integridad pendiente documentado; alcance externo preservado. |

## Revisión de los 20 escenarios

Cada escenario conserva su evidencia técnica y la granularidad humana del
checkpoint T052 anterior al cierre. Los P de detalle humano que aparecen a
continuación significan observación individual no recogida; la confirmación
final aceptada del alcance de guiones/familias está registrada en T050/T051 y
no se usa para inventar estados, anuncios o retornos individuales adicionales.

| Escenario | Evidencia técnica | Detalle humano individual conservado de T052 |
| --- | --- | --- |
| US1.1 | [US1](us1-checkpoint.md): polish-panels/navigation, MS01 | Hc matrícula/clases general; curso/grupo/vista parcial/materiales no desglosados |
| US1.2 | [US1](us1-checkpoint.md): student-panel, MS03, SQL reserva sin matrícula | H/L distinción de derechos P |
| US1.3 | [US1](us1-checkpoint.md): vacío, carga retenida, 503 y recuperación local | H/L vacío/error P |
| US1.4 | [US1](us1-checkpoint.md): cinco de más de cinco, sin fanout | H/L vista parcial y listado completo P |
| US1.5 | [US1](us1-checkpoint.md): CS01/CS02, preparada/LIVE/finalizada | Hc consulta/vista de clases; estados/permiso actual/fecha no detallados |
| US2.1 | [US2](us2-checkpoint.md): adaptador acotado y nueve destinos por ancho | Hc docente sin fallos, grupos/horarios/vista parcial no detallados |
| US2.2 | [US2](us2-checkpoint.md): D01 y regresiones de materiales/clases/moderación | Hc docente general; operaciones/confirmaciones concretas P |
| US2.3 | [US2](us2-checkpoint.md): D05/06/09/10/11 y reasignación real | H/L vacío/pérdida de acceso P |
| US2.4 | [US2](us2-checkpoint.md): capacidad máxima nullable, sin occupancy | H/L significado de capacidad P |
| US3.1 | [US3](us3-checkpoint.md): panel sin GET y 18 destinos por ancho | Hc administrador sin fallos, destinos concretos P |
| US3.2 | [US3](us3-checkpoint.md): total de cuentas separado del panel | H/L interpretación del total P |
| US3.3 | [US3](us3-checkpoint.md): AU01/02/03, P01/02, D12 | H/L conflicto/revisión/seguimiento P |
| US3.4 | [US3](us3-checkpoint.md): alumno/docente denegados en cuentas | H/L acceso administrativo denegado P |
| US4.1 | [US4](us4-checkpoint.md): inventario tres anchos y texto 200% | Portátil declarado; móvil físico/zoom humano P |
| US4.2 | [US4](us4-checkpoint.md): marco/menú/retorno/directas/historial | Hc recorridos generales; retorno/recarga/historial por rol P |
| US4.3 | [US4](us4-checkpoint.md): Tab/Shift+Tab/Enter/Escape y foco | Uso mixto teclado/ratón declarado; teclado exclusivo P |
| US4.4 | [Recuperación](recovery-checkpoint.md), [accesibilidad](accessibility.md), [contraste](contrast.md) | Lc correo/contraseña/botón; avisos/errores/otros controles P |
| US4.5 | [Carreras](us4-automated.md), [paridad](parity.md): consulta/manual sin replay | H/L conflicto/incertidumbre P |
| US4.6 | [Carreras](us4-automated.md): generaciones/sesión/datos/socket/player | H/L pérdida de acceso y respuestas tardías P |
| US4.7 | [US4](us4-checkpoint.md), [regresión](automated.md): aviso compartible/proveedor simulado | Sin señal YouTube/cobro real acreditados; pendientes 005/007 conservados |

## Los 32 patrones y variantes por rol

La matriz distingue los tres anchos, texto 200%, teclado, estados y lector.
Las 39 variantes se desglosan en el [inventario](../route-coverage.md); las
14 familias y avisos representativos en [accesibilidad](accessibility.md).
Acceso denegado y ruta desconocida tienen pruebas transversales adicionales.
No se aprueba toda variante de error por asociación con una carga positiva.

| Patrón | Audiencias | Método y alcance |
| --- | --- | --- |
| `/` | Público | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/login` | Público | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/registro` | Público | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/verificar-correo` | Público | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/establecer-contrasena` | Público | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/recuperar` | Público | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/restablecer` | Público | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/inicio` | Alumno / docente / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/perfil` | Alumno / docente / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/admin/cuentas` | Admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/admin/cuentas/:id` | Admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/admin/oferta` | Admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/admin/oferta/cursos/:id` | Admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/admin/oferta/grupos/:id` | Admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/oferta` | Alumno / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/oferta/cursos/:id` | Alumno / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/oferta/cursos/:courseId/grupos/:id` | Alumno / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/mis-grupos` | Docente | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/mis-grupos/:id` | Docente | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/reservar` | Alumno | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/mis-ordenes` | Alumno | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/mis-ordenes/:id` | Alumno | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/mis-matriculas` | Alumno | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/mis-matriculas/:id` | Alumno | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/admin/precios` | Admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/admin/compromisos` | Admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/admin/incidencias/:id` | Admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/materiales` | Alumno / docente / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/materiales/grupos/:groupId` | Alumno / docente / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/clases` | Alumno / docente / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/clases/grupos/:groupId` | Alumno / docente / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |
| `/clases/sesiones/:classId` | Alumno / docente / admin | A: inventario/recorridos/estados según matriz; Hc/Lc: confirmación de alcance con límites |

## Modalidades no acreditadas y pendientes externos

- Móvil físico y zoom humano 200% no acreditados; tres anchos y texto 200% sí
  comprobados por automatización. El portátil usa Windows 11, Chrome detectado
  158.0.8127.37 y NVDA 2026.3.1; teclado validado por declaración final.
- Variantes de carga/vacío/error/revocación sin relato individual conservan
  No observado en el registro humano. T038/T043 y regresiones aportan evidencia
  técnica propia de los estados aplicables; no se la presenta como humana.
- No se acredita señal real YouTube, su protección por matrícula, cobros reales
  ni desempeño de proveedores por los dobles del player o fixtures de pago.
- 005 conserva 80/86 y T039/T040/T081/T082/T083/T086 pendientes. El ensayo
  YouTube real fue aplazado a la validación final del sistema; no se elimina.
- 007 sigue separado y sin iniciar; D10/D13 y aceptación académica/operativa
  conservan sus condiciones. Cloudflare fuera; sin capacidad de 2.500 concurrentes,
  costo S/300 o SLA demostrados. Padrón/ocupación, agenda futura, asistencia/notas
  y finanzas nuevas siguen excluidos. Q006-01/Q006-02 no se implementaron.

Estos límites se conservan al cerrar el pulido: no se convierten en éxitos ni
se trasladan a specs anteriores. [Aceptación preliminar 005](../../005-clases-chat/evidence/final-acceptance.md)
y [hoja de ruta](../../../docs/planificacion/hoja-ruta-005-007.md).

## Registro de cierre del bloque

T053: documentos sincronizados con avance, evidencia, límites y brechas actuales.
T054: revisión preliminar completa, con matrices y modalidades no acreditadas.
T055: aceptación del alcance local de 006 completada tras comprobar cobertura,
evidencias y T047/T048/T050/T051. Las modalidades no acreditadas y limitaciones
del relato se conservan; no se promueve aceptación integral del MVP/005/007.
La revisión preliminar de T054 se contrastó antes de esta decisión; la auditoría
del bloque registra la comprobación final y el índice de 57/57 tareas.
No se publica, contrata, despliega ni crea Spec 007 por este informe.
