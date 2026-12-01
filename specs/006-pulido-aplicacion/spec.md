# Especificación: pulido de la aplicación — 006

**Feature Branch**: `feat/006-pulido-aplicacion`, rama local desde `172acc1`.

**Created**: 2026-11-23, America/Lima.

**Status**: Especificación, [planificación](plan.md) y [tareas](tasks.md) documentadas,
57/57 completadas. Referencia visual de alumno heredada de `52ed047` y extensión
en esta sesión a acceso/recuperación y destinos de los tres roles. Inventario
reconciliado; [avance, pruebas y límites](evidence/session-coverage.md).
T040 acredita [contraste renderizado y 61/61 casos](evidence/contrast.md).
T042 acredita [estructura programática y 43/43 casos](evidence/accessibility.md)
el 2026-11-24. T043–T045 acreditan [203/203 casos y checkpoint US4](evidence/us4-checkpoint.md)
el 2026-11-25. T046 acredita la integración local de CI; T047/T048 acreditan
[regresión con incidencias resueltas y paridad](evidence/automated.md): 808 E2E,
1.892 unitarias y 138 comparaciones sin discrepancias. El código 1 de integración
inicial se conserva junto a las verificaciones completas posteriores.
T049 acredita el [protocolo humano preparado](evidence/human-acceptance.md).
T050/T051 completas por [validación declarada del responsable](evidence/t050-t051-results.json):
P06-01 consintió los tres roles, comunicó recorridos sin fallos, reconocimiento
con NVDA y validación final con teclado. Guía previa y límites del relato agregado
conservados; no se inventan anuncios individuales ni observación directa del agente.
T052 reconcilia requisitos/escenarios/rutas/familias; T053 sincroniza documentos.
T054/T055 completan la [aceptación local de 006](evidence/final-acceptance.md), con sus límites. Móvil físico,
zoom humano, variantes sin relato y proveedores externos no acreditados por este ensayo.
El cierre de 006 no acepta el MVP integral, 005/007 ni operación pública.

**Input**: «entonces creesmo ese sigueinte spec», sobre 006: revisar paneles por
rol contra datos/permisos/operaciones existentes y pulir también las pantallas
anteriores, navegación, escritorio/móvil, accesibilidad y estados de interacción.
El responsable acordó aplazar el ensayo real de YouTube a la validación final.

La [revisión de paneles e inventario](evidence/panel-review.md) precede al alcance.
Clases/chat propios ya existen y sus accesos probados pueden organizarse. Las
consultas candidatas Q006-01/Q006-02 se evaluaron y quedan excluidas: los recorridos
elegidos usan listados existentes, sin nuevos contadores agregados.

El [005](../005-clases-chat/evidence/final-acceptance.md) conserva 80/86 tareas y
aceptación integral pendiente. No se marcan sus ensayos como ejecutados ni se
reabren reglas de 001–005. Cloudflare queda fuera del MVP. El despliegue,
operación externa y validación combinada corresponden al futuro 007, sin crearlo
ni contratar/publicar infraestructura en este incremento.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Encontrar mis estudios como alumno (Priority: P1)

Como alumno quiero reconocer mis cursos y grupos, consultar órdenes y matrículas
y llegar a sus materiales y clases sin confundir reserva con acceso académico.

**Why this priority**: organiza los accesos de aprendizaje y admisión existentes
sin inventar derechos ni resultados de pago.

**Independent Test**: recorrer el panel con alumnos ficticios con matrículas
vigentes, históricas y sin matrículas; comprobar destinos y denegaciones sin video real.

**Acceptance Scenarios**:

1. **Given** matrícula vigente, **When** abre el inicio, **Then** reconoce curso
   y grupo en una vista parcial identificada, accede al listado completo y puede
   ir a materiales y clases con permiso actual.
2. **Given** matrícula histórica, reserva o pago pendiente, **When** consulta el
   panel, **Then** distingue cada estado y no obtiene acceso académico por tener
   una orden o ver un curso en oferta.
3. **Given** ausencia de matrículas u órdenes, **When** consulta esa sección,
   **Then** ve un vacío real y un acceso válido para continuar; un fallo no se
   presenta como ausencia de estudios.
4. **Given** varias páginas de matrículas, **When** consulta el resumen, **Then**
   reconoce que es parcial y puede ver las demás; no ve conteos de vigentes/
   históricas deducidos de una sola página.
5. **Given** sesiones preparadas, en vivo o finalizadas, **When** entra desde el
   panel al listado/aula autorizado, **Then** reconoce sus estados; una preparada
   no se anuncia como una próxima clase con fecha u hora inventadas.

---

### User Story 2 - Continuar mi trabajo docente (Priority: P1)

Como docente quiero localizar mis grupos y acceder a materiales, clases y
moderación propios sin depender de accesos administrativos o información ausente.

**Why this priority**: distingue capacidad máxima de ocupación y conserva el
alcance del docente actual sin nuevos privilegios.

**Independent Test**: recorrer inicio → grupo → materiales/clases con docente
actual y ajeno/reasignado, comprobando permisos sin padrón ni emisión externa.

**Acceptance Scenarios**:

1. **Given** docente con grupos asignados, **When** abre su panel, **Then** identifica
   cursos/grupos y horarios existentes, distingue la vista parcial y accede al listado completo.
2. **Given** docente actual habilitado, **When** sigue accesos a materiales,
   clase o moderación, **Then** llega a operaciones existentes con sus confirmaciones,
   revisiones y permiso vigente.
3. **Given** ausencia de grupos o pérdida de asignación/habilitación, **When**
   consulta o intenta actuar, **Then** distingue vacío de acceso perdido y no
   opera como administrador ni consulta finanzas ajenas.
4. **Given** capacidad máxima conocida sin ocupación/padrón autorizados, **When**
   consulta el grupo, **Then** solo se muestra la capacidad con su significado;
   no se fabrican inscritos, plazas disponibles, asistencia o notas.

---

### User Story 3 - Gestionar desde accesos administrativos claros (Priority: P1)

Como administrador quiero encontrar cuentas, oferta, precios, compromisos,
incidencias, materiales y clases sin confundir seguimiento con resolución económica.

**Why this priority**: reúne operaciones probadas sin ampliar negocio financiero
mediante una tarjeta o un indicador.

**Independent Test**: recorrer accesos administrativos y denegaciones de alumno/
docente, conservando restricciones de publicación, revisión y compromisos.

**Acceptance Scenarios**:

1. **Given** administrador activo, **When** abre el panel, **Then** encuentra
   accesos diferenciados a cuentas, oferta, precios, compromisos/incidencias,
   materiales y clases con destinos operativos.
2. **Given** listado con total permitido y varias páginas, **When** se muestra
   ese total, **Then** su etiqueta identifica exactamente el conjunto consultado;
   no se anuncia como ingresos, ocupación o incidencias resueltas.
3. **Given** cambio incompatible por compromisos o revisión anterior, **When**
   intenta confirmar una operación, **Then** conserva rechazo/conflicto y puede
   consultar el estado actual sin sobrescribir decisiones.
4. **Given** alumno o docente, **When** abre una dirección administrativa
   directamente, **Then** se deniega sin datos; ocultar el enlace no es la única protección.

---

### User Story 4 - Usar toda la aplicación con claridad y accesibilidad (Priority: P1)

Como usuario quiero presentación y navegación coherentes, desde móvil o
escritorio y con teclado, entendiendo cargas, resultados y formas de recuperarme.

**Why this priority**: el panel solo resulta útil si sus destinos mantienen
continuidad, accesibilidad y seguridad durante todo el recorrido.

**Independent Test**: recorrer las familias del inventario con cada rol y como
visitante; distinguir automatización, emulación y observación humana.

**Acceptance Scenarios**:

1. **Given** pantalla inventariada, **When** cambia entre 360, 768 y 1280 píxeles,
   **Then** conserva lectura/acciones sin desplazamiento horizontal general;
   una tabla amplia puede tener un área local identificable y accesible.
2. **Given** recorrido autorizado, **When** navega, recarga una dirección directa
   o usa atrás/adelante, **Then** reconoce ubicación/rol, puede volver al inicio/
   listado y no dispara escrituras por navegar.
3. **Given** teclado como única entrada, **When** recorre formularios,
   confirmaciones, paginación y acciones, **Then** alcanza controles, reconoce el
   foco, puede salir sin trampas y recupera foco útil tras errores.
4. **Given** carga, vacío, error o acceso perdido, **When** observa la sección
   con o sin ayuda de lectura, **Then** distingue estados mediante texto y
   estructura, sin depender solo del color ni ver datos ajenos.
5. **Given** resultado de escritura incierto o conflicto, **When** vuelve a
   consultar, **Then** conserva recuperación existente y no repite automáticamente
   pagos, reservas, publicaciones, mensajes o moderación.
6. **Given** cierre/cambio de sesión o pérdida de rol/matrícula, **When** llega
   una respuesta anterior o vuelve a una pantalla, **Then** no reaparecen datos,
   borradores, reproductor o conexiones de la sesión previa.
7. **Given** integración externa no validada, **When** sigue sus accesos,
   **Then** ve disponibilidad/límites reales; el diseño no presenta pagos simulados
   como cobros reales ni YouTube como contenido protegido por matrícula.

### Edge Cases

- Fallo de una sección: las demás no se sustituyen por ceros ni se muestra una
  consulta anterior como si acabara de confirmarse.
- Nombres largos, mensajes extensos y texto ampliado no ocultan botones,
  importes, etiquetas o instrucciones necesarias.
- Pérdida de permiso con el panel abierto: el enlace visible no prolonga el
  derecho y una nueva operación vuelve a autorizarse.
- Una página queda vacía tras un cambio: ofrecer volver/consultar sin inventar
  totales o repetir una acción.
- Referencias al mismo curso con distintos grupos/períodos no se fusionan
  alterando sus derechos, estados o matrículas.
- LIVE no garantiza señal; finalizar Academia no acredita detener YouTube.
- Cambiar cuenta no conserva formularios o alcance de materiales/clases anteriores.
- Un control deshabilitado explica su motivo cuando sea necesario; un error no
  revela cuerpos privados, correos ajenos o credenciales.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El inicio DEBE ofrecer panel propio de alumno, docente o administrador,
  con identidad/rol actuales y accesos a operaciones existentes. Sin roles o permisos nuevos.
- **FR-002**: El panel alumno DEBE organizar cursos/grupos desde matrículas propias,
  distinguir vigencia/histórico de orden/reserva/pago y enlazar listados, oferta/
  reserva, órdenes, materiales y clases propios según corresponda.
- **FR-003**: El panel docente DEBE presentar grupos actuales y accesos propios a
  materiales/clases/moderación, sin finanzas, padrón, ocupación o evaluación no disponibles.
- **FR-004**: El panel administrador DEBE organizar cuentas, oferta, precios,
  compromisos/incidencias, materiales y clases, conservando restricciones por
  estado/revisión/compromisos y sin anunciar resolución económica inexistente.
- **FR-005**: Toda cifra/estado resumido DEBE representar el conjunto consultado
  con significado exacto. Vistas parciales identificadas y acceso al listado completo;
  no deducir totales de una página ni anunciar datos anteriores como recién confirmados.
- **FR-006**: Clases DEBEN enlazarse con estados reales preparada/en vivo/finalizada
  y permiso actual. No calcular «próxima clase» desde horario de grupo ni ofrecer sesiones inexistentes.
- **FR-007**: Índigo editorial DEBE cubrir todas las pantallas y recorridos existentes, incluidos inicio de sesión, recuperación de acceso y las vistas de todos los roles (alumno, docente y administrador). El pulido DEBE abarcar todas las familias inventariadas: entrada pública,
  identidad/perfil/cuentas, oferta/grupos, reservas/órdenes/matrículas, gestión
  administrativa, materiales y clases/chat/moderación/video propio.
- **FR-008**: Navegación, títulos, etiquetas, tipografía, espaciado, controles y
  avisos DEBEN ser coherentes entre familias. Cada recorrido reconoce ubicación
  y ofrece retorno permitido sin perder el rol actual.
- **FR-009**: Direcciones directas, recarga y atrás/adelante DEBEN conservar acceso
  autorizado y estados comprensibles; navegar NO repite escrituras.
- **FR-010**: Pantallas DEBEN adaptarse a 360, 768 y 1280 píxeles y texto al 200%,
  sin perder contenido/acciones. Desplazamiento horizontal imprescindible en
  tablas será local, identificable y accesible.
- **FR-011**: Todas las acciones DEBEN funcionar solo con teclado: orden/foco
  comprensibles y visibles, sin trampas y con recuperación tras confirmaciones,
  errores, apertura/cierre de paneles y cambios de pantalla.
- **FR-012**: Formularios/contenido DEBEN tener etiquetas, encabezados, instrucciones
  y estados comprensibles mediante lectura asistida. Ningún resultado depende solo
  de color, icono o posición visual.
- **FR-013**: Cada sección DEBE distinguir carga, vacío válido, error, acceso perdido,
  confirmación, conflicto e incertidumbre aplicables, con recuperación segura y sin datos ficticios.
- **FR-014**: El pulido DEBE conservar confirmación explícita de acciones sensibles,
  consulta de resultado incierto, revisiones y repetición segura. No reenvía
  automáticamente borradores, mensajes, reservas o pagos.
- **FR-015**: Permisos/pertenencia/matrícula/responsabilidad vigentes DEBEN verificarse
  en cada acceso protegido; ocultar enlaces o retener datos no sustituye autorización
  ni amplía fechas originales o cupos.
- **FR-016**: Cierre/cambio de sesión y pérdida de acceso DEBEN retirar datos,
  borradores, reproductor, conexiones y respuestas tardías del alcance anterior,
  conservando las protecciones de los recorridos existentes.
- **FR-017**: No se incluyen nuevas consultas de resumen. Si una necesidad requiere
  datos no disponibles, se DEBE registrar brecha y spec dueño; no completar paneles
  con cifras o acciones inventadas.
- **FR-018**: Padrón/ocupación docente, asistencia/notas y finanzas nuevas DEBEN
  quedar fuera de 006 sin bloquear pulido independiente. Una ampliación requiere
  actualizar alcance y pruebas antes de implementarse.
- **FR-019**: Recorridos y denegaciones existentes de 001–005 DEBEN conservarse y
  verificarse junto con el pulido. No alterar reglas de matrícula/cupos/precios/
  pagos/materiales/clases/moderación por mejorar su presentación.
- **FR-020**: La aceptación DEBE separar diseño, construcción, automatización,
  interacción humana y modalidades no observadas. Conservar límites de integraciones
  simuladas, enlace YouTube y pendientes de 005/007; no acreditar capacidad,
  despliegue o aceptación integral mediante el pulido.

### Key Entities *(include if feature involves data)*

- **Panel por rol**: entrada organizada de datos autorizados y accesos a operaciones
  existentes; no crea derecho académico.
- **Vista resumida**: subconjunto identificable con estado, alcance y acceso al
  listado; no es un agregado financiero o académico nuevo.
- **Recorrido**: pantallas/acciones con resultado y forma de volver/recuperarse;
  su permiso puede cambiar mientras está abierto.
- **Estado de interacción**: carga, vacío, fallo, confirmación, conflicto,
  incertidumbre o acceso perdido que explica cómo continuar.
- **Brecha de alcance**: necesidad sin datos/reglas/permisos suficientes, con
  destino recomendado e impacto aislado sobre las pantallas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En los tres roles, el 100% de los accesos incluidos conduce a una
  operación/listado existente permitido; ninguno anuncia una función ausente
  o concede acceso por mostrarse.
- **SC-002**: En todos los casos revisados de cero, una y varias páginas, estados,
  cifras y alcance parcial coinciden con el conjunto autorizado, sin convertir
  errores en ceros ni reservas/históricos en derecho vigente.
- **SC-003**: El 100% de las familias inventariadas tiene revisión y resultado de
  navegación, presentación y estados aplicables; cambiar solo el inicio no basta.
- **SC-004**: A 360, 768 y 1280 píxeles y texto al 200%, los recorridos incluidos
  conservan contenido/acciones sin desplazamiento horizontal general; excepciones
  tabulares locales se justifican y comprueban.
- **SC-005**: Todos los controles de los recorridos incluidos funcionan solo con
  teclado, sin trampas; avisos/errores se identifican mediante lectura asistida.
  Contraste mínimo 4,5:1 en texto ordinario y 3:1 en texto grande e indicadores/
  límites de controles necesarios para operarlos, indicando el método de medición.
  Se considera grande el texto de al menos 18 puntos, o 14 puntos en negrita.
- **SC-006**: Cada rol completa al menos un recorrido de panel a acción/destino y
  vuelta, más vacío/error/acceso perdido aplicables; cero duplicados o datos de
  sesión anterior por navegar o recuperar.
- **SC-007**: Con consentimiento específico se registra al menos un recorrido
  humano de alumno, docente y administrador, con resultado/ayuda/dificultad/
  dispositivo/modalidad. Una persona puede cubrir roles si se declara; modalidades
  sin observar quedan identificadas y no cuentan como éxito.
- **SC-008**: La revisión final cubre todos los requisitos, escenarios, familias
  y regresiones aplicables, con cero fallos de autorización/integridad introducidos
  por 006 sin resolver y sin promover pendientes de video, operación o capacidad.

### Trazabilidad de aceptación prevista

| Requisitos | Escenarios principales | Resultados exigidos |
| --- | --- | --- |
| FR-001–006 | US1.1–5, US2.1–4, US3.1–4 | SC-001, SC-002, SC-006 |
| FR-007–010 | US4.1–2 | SC-003, SC-004, SC-006 |
| FR-011–012 | US4.3–4 | SC-005, SC-007 |
| FR-013–014 | US4.4–5 | SC-002, SC-006 |
| FR-015–016 | US1.2, US2.3, US3.4, US4.6 | SC-001, SC-006, SC-008 |
| FR-017–018 | US1.4–5, US2.4, US3.2 | SC-001, SC-002, SC-008 |
| FR-019–020 | US4.5–7 y recorridos de los tres roles | SC-007, SC-008 |

## Assumptions

- Alcance definido para planificar: pulir funciones propias construidas; detalles
  visuales se concretan después sin añadir negocio. No hay aclaraciones bloqueantes:
  roles, familias, exclusiones y secuencia provienen de las instrucciones y revisión.
- Q006-01/Q006-02 excluidas: conteos globales por estado no son necesarios para
  estos recorridos; reconsiderarlas exige alcance, tarea explícita y prueba previos.
- Sin panel agregado de todas las clases en vivo ni sesión futura fechada:
  enlazar listados existentes y consultar el grupo elegido, sin inventar programación.
- Conservar marca existente; no encargar identidad de marca, ventas o informes nuevos.
- Desarrollo/verificación aislados con datos ficticios; consentimiento de T080
  u otra funcionalidad no se reutiliza para observación de 006.
- YouTube real se validará al finalizar integración/pulido conforme a 005 y la
  futura validación 007; no se eliminan T039/T040/T081/T086 ni puertas obligatorias.
- 15.000 cuentas, 2.500 concurrentes y presupuesto S/300 siguen como metas/
  condiciones de 007/D10; no se acreditan mediante estos recorridos.
- D13 sigue siendo condición antes de demo persistente/publicación. La rama 006
  no implica despliegue, contratación o cierre de specs anteriores.

Fuentes: [revisión por rol actual](evidence/panel-review.md),
[revisión inicial histórica](../../docs/planificacion/revision-paneles-006.md),
[hoja de ruta](../../docs/planificacion/hoja-ruta-005-007.md),
[constitución 2.0.0](../../.specify/memory/constitution.md) y
[aceptación preliminar 005](../005-clases-chat/evidence/final-acceptance.md).
