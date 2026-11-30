# 006 — Matriz de verificación incremental

Actualizada 2026-11-26. Cada celda debe enlazar evidencia propia. P = pendiente; no se
aprueban familias por asociación con el panel. Métodos: A automatizado, H humano,
L lector real. La continuación de `52ed047` aplica Índigo editorial a todas las
familias. [Inventario y tareas](route-coverage.md), [pruebas de esta sesión](evidence/session-coverage.md).
Las celdas se actualizan únicamente con el pase efectivo de cada recorrido.

## Estado vigente tras la confirmación final de T050/T051

2026-11-26, America/Lima. **57/57 tareas completas**. P06-01 solicita cerrar
T050/T051 y confirma «ya valide todo con teclado», después de sus reportes de
NVDA y recorridos sin fallos por alumno/docente/administrador y visitante.
Se acepta como confirmación final del alcance pendiente de guiones y familias,
comunicada por el responsable, sin observación directa del agente.

| Alcance actualizado | Evidencia humana/lector vigente | Límites conservados |
| --- | --- | --- |
| T050 / V006-12 / SC-007 | [Guiones vinculados a la confirmación final](evidence/human-acceptance.md), consentimiento de P06-01 para tres roles | Guía previa; resultado de alcance comunicado, sin relato individual adicional ni participantes independientes |
| T051 / V006-09–10 / componente humano de SC-005 | [14 familias vinculadas a validación con teclado/NVDA](evidence/accessibility.md) | Sin anuncios literales/orden/tiempos desglosados ni escucha directa; contraste y estructura conservan evidencia automática propia |
| Rutas y familias del alcance revisado | [Registro conjunto de cierre](evidence/t050-t051-results.json) | No añade observación individual de estados de carga/vacío/error/revocación no descritos; móvil físico/zoom humano no acreditados |
| Aceptación local 006 / SC-008 | [T053–T055 completas e informe final](evidence/final-acceptance.md); regresión/paridad técnica conservadas | No aprueba MVP integral, proveedores, 005/007, despliegue, capacidad/costo/SLA |

Las tablas y conclusiones de T052 que siguen se conservan como **checkpoint
anterior a esta confirmación final**. Sus P relativos a T050/T051 describen el
estado de ese momento; el estado vigente de cierre es el de esta sección.
La auditoría T052 conserva sus hashes históricos; no se reescribe para aparentar
que la validación final ya existía entonces.

T053–T055 completan la revisión de este estado y cierran exclusivamente el
alcance local de pulido. [Auditoría final](evidence/t053-t055-results.json).

## Checkpoint histórico de T052 — antes del cierre humano

T046 acredita la [integración local de CI](evidence/ci-integration.md).
T047/T048 acreditan [ejecución y paridad](evidence/automated.md): 808 E2E,
1.892 unitarias, 138 comparaciones sin discrepancias. Integración inicial código 1
con dos fallos y verificaciones completas posteriores 25/25 + 25/25. No acredita
aceptación humana. T052 reconcilia estas evidencias en las tablas siguientes,
sin convertir comprobaciones técnicas en aceptación humana o lectura completa.
T049 prepara el [protocolo humano y registros por paso](evidence/human-acceptance.md).
V006-12 conserva P con evidencia parcial: P06-01 consintió los tres roles y
comunica recorridos principales sin fallos y reconocimiento general por NVDA.
El detalle por paso, retorno, ayuda y estados representativos sigue incompleto;
[registro humano](evidence/human-acceptance.md) y [lector](evidence/accessibility.md).
Hc/Lc significan relato comunicado por la persona, sin observación directa del
agente; «parcial» nunca aprueba toda una ruta, familia o requisito. Portátil,
Windows 11, Chrome 158.0.8127.37, NVDA 2026.3.1; teclado y ratón combinados.
Visitante es audiencia pública sin sesión, no un cuarto rol de cuenta.

| Ruta | Roles | Estados a verificar | 360 / 768 / 1280 | Texto 200% | Teclado | Lector real |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/login` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | Lc parcial: correo, contraseña y botón identificados en A06; errores/avisos P |
| `/registro` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/verificar-correo` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/establecer-contrasena` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/recuperar` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/restablecer` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/inicio` | Alumno / docente / admin | Carga, vacío, error local, listo, suspensión de sesión | A / A / A (tres roles) | A (reflujo/controles) | A, disclosure/salto/controles/retorno | P |
| `/perfil` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/admin/cuentas` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/admin/cuentas/:id` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/admin/oferta` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/admin/oferta/cursos/:id` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/admin/oferta/grupos/:id` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/oferta` | Alumno / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/oferta/cursos/:id` | Alumno / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/oferta/cursos/:courseId/grupos/:id` | Alumno / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/mis-grupos` | Docente | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/mis-grupos/:id` | Docente | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/reservar` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/mis-ordenes` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/mis-ordenes/:id` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/mis-matriculas` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/mis-matriculas/:id` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/admin/precios` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/admin/compromisos` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/admin/incidencias/:id` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/materiales` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/materiales/grupos/:groupId` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/clases` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/clases/grupos/:groupId` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |
| `/clases/sesiones/:classId` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | A / A / A | A (reflujo/controles) | A (controles visibles/retorno) | P |

Acceso denegado y ruta desconocida tienen prueba transversal automática en los
tres anchos (`polish-recovery`/`polish-navigation`). La política servidor sigue
siendo la autoridad. Las columnas A acreditan estructura, carga positiva y
reflujo en las audiencias enumeradas, **no todas las variantes de error o contraste**.
Los estados efectivamente probados se detallan en [registro](evidence/session-coverage.md)
y checkpoints por rol. [T038](evidence/recovery-checkpoint.md) acredita estados y
recuperación en 21 combinaciones de lectura/rol por ancho, acceso público y
comandos seleccionados; no acredita por asociación todas las variantes de cada
ruta. [T040](evidence/contrast.md) acredita contraste renderizado en 477 escenas
y 61/61 casos. [T042](evidence/accessibility.md) acredita estructura programática
con 43/43 casos y 432 inspecciones DOM/AX. [T043–T045](evidence/us4-automated.md)
acreditan 203/203 casos del pase actual: 159 de pulido, incluidos 36 de carreras
de sesión/rol/dominio/historial, y 44 regresiones seleccionadas. Los tres anchos
repiten el inventario completo, teclado/texto 200%, estructura y contraste
(459 escenas). T047/T048 añaden el gate completo documentado con incidencias y
verificaciones; lector real T051 conserva P.

La trazabilidad completa de 20 FR y ocho SC está en
[evidence/tasks-coverage.json](evidence/tasks-coverage.json), con asociaciones,
no certificación. Las 20 situaciones de aceptación son US1.1–5, US2.1–4,
US3.1–4 y US4.1–7, reconciliadas individualmente en T052 más abajo.

| Validación | Alcance / referencia | Estado |
| --- | --- | --- |
| V006-01 | [US1](evidence/us1-checkpoint.md), [guion](quickstart.md#catálogo-de-validación) | A técnica; Hc parcial: acceso, órdenes y matrículas mencionados; cero/varias páginas y comprensión no comunicados |
| V006-02 | [US1](evidence/us1-checkpoint.md), [registro humano](evidence/human-acceptance.md) | A técnica: panel→clases, CS01/CS02/MS03; Hc parcial: consulta/vista de clases mencionadas; materiales/estados/retorno no detallados |
| V006-03 | [US2](evidence/us2-checkpoint.md), [registro humano](evidence/human-acceptance.md) | A técnica; Hc general docente sin fallos, sin destinos ni estados detallados |
| V006-04 | [US3](evidence/us3-checkpoint.md), [registro humano](evidence/human-acceptance.md) | A técnica; Hc general administrador sin fallos, sin destinos ni estados detallados |
| V006-05 | [Carreras US4](evidence/us4-automated.md) | A técnica T043/T044: sesión loading/error, logout, dos cuentas/rol real, revocación/vencimiento y respuestas tardías; borrador/URL/socket/player según regresiones seleccionadas; H/L P |
| V006-06 | [Recuperación](evidence/recovery-checkpoint.md), [US1](evidence/us1-checkpoint.md) | A técnica: secciones independientes, vacío y reintento; H/L P |
| V006-07 | [Carreras US4](evidence/us4-automated.md), [paridad](evidence/parity.md) | A técnica: historial/recarga durante conflicto/incertidumbre sin PUT extra; comparación/consulta/replay manual según regresiones; H/L P |
| V006-08 | [Inventario](route-coverage.md), [recuperación](evidence/recovery-checkpoint.md), [contraste](evidence/contrast.md) | A rutas/reflujo/controles y estados según T038; contraste A según T040; estructura A según T042; portátil declarado, móvil físico H P |
| V006-09 | [Accesibilidad](evidence/accessibility.md), [US4](evidence/us4-checkpoint.md) | A controles positivos y diálogos; Lc parcial acceso A06, teclado humano exclusivo P |
| V006-10 | [Contraste](evidence/contrast.md), [lector](evidence/accessibility.md) | A contraste renderizado T040 y estructura T042; NVDA Lc parcial, cobertura representativa T051 P |
| V006-11 | [Regresión](evidence/automated.md), [paridad](evidence/parity.md) | A T047: 14 grupos heredados + pulido, 808 E2E únicos; PG/HTTP/Socket.IO completo con dos fallos iniciales y archivos verificados tras correcciones; no pase conjunto limpio ni proveedor real |
| V006-12 | [Protocolo, consentimiento y relatos](evidence/human-acceptance.md) | Hc parcial: tres roles sin fallos comunicados; faltan resultados/ayuda/retorno detallados de T050; visitante registrado aparte |

Carga/vacío/error son obligatorios para las lecturas de cada familia; conflicto,
incertidumbre y confirmación se verifican en las operaciones ya existentes.
No aplicarlos artificialmente a un enlace estático. La observación humana de
tres roles y lector real requiere sus propios medios; no se sustituye por DOM.

## Checkpoint de la continuación

[US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md) y
[US3](evidence/us3-checkpoint.md) trazan sus escenarios a resultados técnicos.
[Accesibilidad](evidence/accessibility.md) y [contraste](evidence/contrast.md)
delimitan los recorridos de teclado/reflujo y la medición renderizada de T040;
T042 añade estructura/lectura programática; lector real T051 y las puertas
integrales conservan sus pendientes.
[US4](evidence/us4-checkpoint.md) consolida familias y US4.1–7, con
[ejecución](evidence/us4-automated.md) y [resultados/hashes](evidence/us4-results.json).
La evidencia técnica no se convierte en aceptación humana ni en reproducción
real de YouTube. 006 queda en 52/57; T049 preparada, T050/T051 pendientes con
relatos parciales. T052 completa la reconciliación formal siguiente; T053–T055
conservan sincronización documental, revisión preliminar y aceptación final.
La [referencia visual heredada](evidence/visual-reference.md)
se conserva como historia; sus 12 casos se solapan con los 48 de aquel checkpoint y no se
suman. Ningún V006 que incluya pasos no ejecutados se acepta globalmente.

## T052 — Reconciliación por requisito y criterio

2026-11-26, America/Lima. Revisión documental del árbol local, sin modificar
producto, rutas, contratos, permisos o datos del laboratorio. Se contrastaron
spec, inventario, guiones V006, checkpoints y resultados de T047/T048.
Los enlaces de cada fila delimitan el alcance probado; A es evidencia técnica,
no aprobación integral. Las pruebas históricas no se ejecutaron de nuevo por
esta actualización documental ni se suman entre checkpoints.

| Requisito | Evidencia propia / validación | Resultado reconciliado y límite |
| --- | --- | --- |
| FR-001 | [Paneles US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md), [US3](evidence/us3-checkpoint.md); V006-01/03/04 | A tres paneles y rol; Hc acceso Alumno confirmado, otros roles generales |
| FR-002 | [US1](evidence/us1-checkpoint.md); V006-01/02 | A vigencia/histórico/órdenes/destinos; Hc clases/órdenes/matrículas sin detalle completo |
| FR-003 | [US2](evidence/us2-checkpoint.md); V006-03 | A grupos/materiales/clases propios y restricciones; Hc docente general |
| FR-004 | [US3](evidence/us3-checkpoint.md); V006-04 | A destinos administrativos sin indicadores inventados; Hc administrador general |
| FR-005 | [US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md), [US3](evidence/us3-checkpoint.md); V006-01/03/04/06 | A cero/varias páginas, total y vista parcial; comprensión humana P |
| FR-006 | [US1](evidence/us1-checkpoint.md); V006-02 | A estados reales y acceso vigente; Hc consulta/vista de clases, estados concretos P |
| FR-007 | [Inventario](route-coverage.md), [familias US4](evidence/us4-checkpoint.md); V006-08 | A 32 patrones/39 variantes, público y tres roles; H/L por familia incompletos |
| FR-008 | [US4](evidence/us4-checkpoint.md), [contraste](evidence/contrast.md); V006-08 | A navegación, títulos, controles y retorno; retorno humano por rol P |
| FR-009 | [Carreras](evidence/us4-automated.md), [US4](evidence/us4-checkpoint.md); V006-07/08 | A directas/recarga/historial sin escrituras extra; H/L P |
| FR-010 | [Contraste y reflujo](evidence/contrast.md), [US4](evidence/us4-checkpoint.md); V006-08/10 | A 360/768/1280 y texto 200%; portátil declarado, móvil físico y zoom humano P |
| FR-011 | [Accesibilidad](evidence/accessibility.md), [US4](evidence/us4-checkpoint.md); V006-09 | A controles/foco/retorno; humano usa teclado y ratón, teclado exclusivo P |
| FR-012 | [Accesibilidad](evidence/accessibility.md); V006-09/10 | A labels/avisos/DOM-AX y contraste; Lc campos/botón login, lectura representativa completa P |
| FR-013 | [Recuperación](evidence/recovery-checkpoint.md), [carreras](evidence/us4-automated.md); V006-05/06/07 | A estados por combinación/familia y comandos seleccionados, sin generalizar todas las ramas; H/L estados P |
| FR-014 | [Carreras](evidence/us4-automated.md), [paridad](evidence/parity.md); V006-07/11 | A confirmación/revisión/incertidumbre sin replay automático; humano P |
| FR-015 | [US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md), [US3](evidence/us3-checkpoint.md), [paridad](evidence/parity.md); V006-01/02/03/04/11 | A autorización y denegaciones API/UI; no se deducen permisos del relato humano |
| FR-016 | [Carreras y sesión](evidence/us4-automated.md), [regresión](evidence/automated.md); V006-05 | A retirada de datos/borradores/URLs/socket/player y respuestas tardías; H/L P |
| FR-017 | [Decisiones R03/R04](research.md), [paridad](evidence/parity.md); V006-01/03/04/11 | Revisión estática y A lecturas acotadas, sin endpoints/agregados nuevos; sin capacidad acreditada |
| FR-018 | [US2](evidence/us2-checkpoint.md), [US3](evidence/us3-checkpoint.md), [modelo](data-model.md); V006-03/04 | Revisión y A sin padrón/ocupación/asistencia/notas/finanzas nuevas; alcance excluido conservado |
| FR-019 | [Regresión completa](evidence/automated.md), [paridad](evidence/parity.md); V006-11 | A 808 E2E y 138 comparaciones; integración inicial 2 fallos con archivos corregidos verificados, no pase conjunto limpio |
| FR-020 | [Registro humano](evidence/human-acceptance.md), [lector](evidence/accessibility.md), [regresión](evidence/automated.md); V006-10/11/12 | Métodos separados; Hc/Lc parciales; T050/T051 y aceptación P, proveedores/005/007 no promovidos |

| Criterio | Evidencia propia / validación | Resultado reconciliado y límite |
| --- | --- | --- |
| SC-001 | [Inventario](route-coverage.md), [US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md), [US3](evidence/us3-checkpoint.md); V006-01/02/03/04/08 | A destinos/denegaciones; no certifica aceptación humana de todos los accesos |
| SC-002 | [US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md), [US3](evidence/us3-checkpoint.md), [recuperación](evidence/recovery-checkpoint.md); V006-01/03/04/06 | A cero/una/varias páginas y estados del conjunto autorizado; comprensión humana P |
| SC-003 | [Familias US4](evidence/us4-checkpoint.md), [inventario](route-coverage.md), [recuperación](evidence/recovery-checkpoint.md); V006-08 | A inventario completo y estados aplicables seleccionados; H/L por familia parcial, no aceptación global |
| SC-004 | [Contraste/reflujo](evidence/contrast.md), [US4](evidence/us4-checkpoint.md); V006-08/10 | A tres anchos/200% y excepciones tabulares; no dispositivo móvil físico |
| SC-005 | [Accesibilidad](evidence/accessibility.md), [contraste](evidence/contrast.md); V006-09/10 | A teclado y contraste; Lc parcial login, T051 P; criterio completo P |
| SC-006 | [US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md), [US3](evidence/us3-checkpoint.md), [US4](evidence/us4-checkpoint.md); V006-02/03/04/05/06/07/08 | A panel/destino/retorno y estados/carreras; Hc recorridos principales sin fallos, retornos/estados humanos P |
| SC-007 | [Consentimiento y relatos](evidence/human-acceptance.md); V006-12 | P: una persona cubre tres roles, pero faltan resultados/ayuda/dificultad por paso y retorno; visitante separado |
| SC-008 | [Regresión](evidence/automated.md), [paridad](evidence/parity.md), esta reconciliación; V006-05/07/11/12 | Revisión T052 completa, sin fallo de autorización/integridad introducido documentado pendiente; aceptación final T055 P |

## T052 — Los 20 escenarios

| Escenario | Evidencia técnica concreta | Evidencia humana/lector y brecha |
| --- | --- | --- |
| US1.1 | [US1](evidence/us1-checkpoint.md): polish-panels/navigation, MS01 | Hc matrícula/clases general; curso/grupo/vista parcial/materiales no desglosados |
| US1.2 | [US1](evidence/us1-checkpoint.md): student-panel, MS03, SQL reserva sin matrícula | H/L distinción de derechos P |
| US1.3 | [US1](evidence/us1-checkpoint.md): vacío, carga retenida, 503 y recuperación local | H/L vacío/error P |
| US1.4 | [US1](evidence/us1-checkpoint.md): cinco de más de cinco, sin fanout | H/L vista parcial y listado completo P |
| US1.5 | [US1](evidence/us1-checkpoint.md): CS01/CS02, preparada/LIVE/finalizada | Hc consulta/vista de clases; estados/permiso actual/fecha no detallados |
| US2.1 | [US2](evidence/us2-checkpoint.md): adaptador acotado y nueve destinos por ancho | Hc docente sin fallos, grupos/horarios/vista parcial no detallados |
| US2.2 | [US2](evidence/us2-checkpoint.md): D01 y regresiones de materiales/clases/moderación | Hc docente general; operaciones/confirmaciones concretas P |
| US2.3 | [US2](evidence/us2-checkpoint.md): D05/06/09/10/11 y reasignación real | H/L vacío/pérdida de acceso P |
| US2.4 | [US2](evidence/us2-checkpoint.md): capacidad máxima nullable, sin occupancy | H/L significado de capacidad P |
| US3.1 | [US3](evidence/us3-checkpoint.md): panel sin GET y 18 destinos por ancho | Hc administrador sin fallos, destinos concretos P |
| US3.2 | [US3](evidence/us3-checkpoint.md): total de cuentas separado del panel | H/L interpretación del total P |
| US3.3 | [US3](evidence/us3-checkpoint.md): AU01/02/03, P01/02, D12 | H/L conflicto/revisión/seguimiento P |
| US3.4 | [US3](evidence/us3-checkpoint.md): alumno/docente denegados en cuentas | H/L acceso administrativo denegado P |
| US4.1 | [US4](evidence/us4-checkpoint.md): inventario tres anchos y texto 200% | Portátil declarado; móvil físico/zoom humano P |
| US4.2 | [US4](evidence/us4-checkpoint.md): marco/menú/retorno/directas/historial | Hc recorridos generales; retorno/recarga/historial por rol P |
| US4.3 | [US4](evidence/us4-checkpoint.md): Tab/Shift+Tab/Enter/Escape y foco | Uso mixto teclado/ratón declarado; teclado exclusivo P |
| US4.4 | [Recuperación](evidence/recovery-checkpoint.md), [accesibilidad](evidence/accessibility.md), [contraste](evidence/contrast.md) | Lc correo/contraseña/botón; avisos/errores/otros controles P |
| US4.5 | [Carreras](evidence/us4-automated.md), [paridad](evidence/parity.md): consulta/manual sin replay | H/L conflicto/incertidumbre P |
| US4.6 | [Carreras](evidence/us4-automated.md): generaciones/sesión/datos/socket/player | H/L pérdida de acceso y respuestas tardías P |
| US4.7 | [US4](evidence/us4-checkpoint.md), [regresión](evidence/automated.md): aviso compartible/proveedor simulado | Sin señal YouTube/cobro real acreditados; pendientes 005/007 conservados |

## T052 — Familias y modalidades

La matriz de rutas anterior contiene los 32 patrones y roles; el
[inventario](route-coverage.md) desglosa 39 variantes. La siguiente tabla usa las
mismas 14 familias del registro T051 para no perder controles compartidos.
«H/L P» significa que falta el relato concreto de esa familia/estado; la
declaración general de un rol no lo sustituye. Ninguna familia se elimina por
carecer de observación humana.

| Familia | Audiencias | Evidencia técnica | Humana / lector / no observado |
| --- | --- | --- | --- |
| F01 Acceso/registro/verificación | Pública | [US4](evidence/us4-checkpoint.md), [recuperación](evidence/recovery-checkpoint.md), [regresión](evidence/automated.md) | Hc/Lc login A06 concreto; visitante general; registro/verificación/errores P |
| F02 Recuperación/restablecimiento | Pública | [Recuperación](evidence/recovery-checkpoint.md), [regresión](evidence/automated.md) | H/L P |
| F03 Marco/perfil | Tres roles | [US4](evidence/us4-checkpoint.md), [accesibilidad](evidence/accessibility.md) | Hc rol Alumno; perfiles/menú/foco/retorno detallados P |
| F04 Inicio alumno | Alumno | [US1](evidence/us1-checkpoint.md), [recuperación](evidence/recovery-checkpoint.md) | Hc acceso; secciones/vista parcial/estados P |
| F05 Inicio docente | Docente | [US2](evidence/us2-checkpoint.md), [recuperación](evidence/recovery-checkpoint.md) | Hc docente general; controles/estados/retorno P |
| F06 Inicio administrador | Admin | [US3](evidence/us3-checkpoint.md), [recuperación](evidence/recovery-checkpoint.md) | Hc admin general; controles/estados/retorno P |
| F07 Cuentas | Admin | [US3](evidence/us3-checkpoint.md), [regresión](evidence/automated.md) | H/L controles/lista/detalle/diálogo P |
| F08 Oferta/catálogo/grupos | Alumno/admin y grupos de docente | [US2](evidence/us2-checkpoint.md), [US3](evidence/us3-checkpoint.md), [US4](evidence/us4-checkpoint.md) | H/L controles/filtros/publicación por rol P |
| F09 Reserva | Alumno | [US1](evidence/us1-checkpoint.md), [paridad](evidence/parity.md), [regresión](evidence/automated.md) | Hc encuentra grupo/cupos con orientación; confirmación/vacío/anuncios P |
| F10 Órdenes/matrículas | Alumno | [US1](evidence/us1-checkpoint.md), [paridad](evidence/parity.md), [regresión](evidence/automated.md) | Hc consulta mencionada sin fallos; estados/plazos/detalles/anuncios P |
| F11 Precios/compromisos/incidencias | Admin | [US3](evidence/us3-checkpoint.md), [carreras](evidence/us4-automated.md), [paridad](evidence/parity.md) | H/L campos/revisión/conflicto/incertidumbre P |
| F12 Materiales | Tres roles según permiso | [US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md), [US4](evidence/us4-checkpoint.md), [regresión](evidence/automated.md) | H/L consulta/gestión/foco/confirmaciones P |
| F13 Clases | Tres roles según permiso | [US1](evidence/us1-checkpoint.md), [US2](evidence/us2-checkpoint.md), [regresión](evidence/automated.md) | Hc alumno consulta/vista; controles/estados y gestión docente/admin P |
| F14 Aula/chat/moderación/player propio | Tres roles según permiso | [US4](evidence/us4-checkpoint.md), [carreras](evidence/us4-automated.md), [regresión](evidence/automated.md) | H/L avisos/chat/moderación/player P; señal externa no acreditada |

## Resultado y siguiente bloque

T052 completa la asociación explícita de 20 FR, ocho SC, 20 escenarios,
32 patrones/39 variantes, 14 familias y V006-01–12 a evidencias con métodos y
límites. [Auditoría documental](evidence/t052-results.json): comprueba IDs,
enlaces y cobertura, además de conservar los resultados de los verificadores de
rutas, índice y evidencias. Esta auditoría no ejecuta recorridos de producto.

T050/T051 permanecen abiertas con el relato parcial registrado. No se han
comunicado móvil físico, zoom 200% humano, teclado exclusivo ni lectura concreta
de todos los controles/avisos representativos; sus resultados no se inventan.
T053 sigue disponible para sincronizar documentación con esta matriz; T054
puede redactar aceptación preliminar con brechas después de T053. T055 exige
las condiciones obligatorias completas, sin aprobar 005, 007, emisión YouTube,
pagos reales, despliegue, capacidad, costo o SLA por este trabajo de pulido.
