# 006 — Contrato de interfaz y accesibilidad

2026-11-23. Dirección visual A aprobada por el responsable; implementación gradual.
Aplicar a los 32 patrones y variantes del [inventario](../evidence/panel-review.md).

## Dirección aprobada: A — Índigo editorial

La referencia aportada por el responsable define una barra lateral azul casi
negra, superficie clara fría, tipografía editorial de títulos contundentes,
acción índigo, listas con separadores y esquinas suaves. Índigo editorial cubre
**todas las pantallas y recorridos existentes**, incluidos inicio de sesión,
registro, verificación de correo, establecimiento de contraseña, recuperación y
restablecimiento de acceso, perfil y las vistas de alumno, docente y administrador.
Estos son todos los roles existentes. El panel de alumno y los componentes
compartidos de `52ed047` son avance y referencia reutilizable, no un límite del
alcance. El [inventario de rutas y tareas](../route-coverage.md) precisa los destinos.

Tokens en `shared/ui/tokens.css`: texto #161627, secundario #626278, fondo
#f5f5fa, superficie #ffffff, línea #dddde9, índigo #4643bd, lateral #121321,
lavanda #eeedff. La navegación activa usa #5250ce; estados semánticos llevan
texto además de color. Fuente local Segoe UI/system-ui, sin descargas externas.
El foco sobre encabezado público, lateral y barra móvil usa
`--av-focus-on-dark: #c5c3ff`; los controles del contenido conservan su foco
índigo. El salto al contenido conserva un contorno de tres píxeles dentro de su
superficie blanca (`outline-offset: -5px`); el offset de los demás controles se
mantiene. [Medición renderizada](../evidence/contrast.md).
Radios 8–14 px, espaciado en múltiplos de 8 px y títulos con interlínea compacta.

La ilustración de escalones de vidrio es SVG decorativo, sin información ni
peticiones externas. El destacado usa la primera matrícula ENROLLED de la página
consultada, enlaza a su detalle y no afirma ser la próxima clase. Los nombres
largos se muestran completos. No se ocultan estados ni acciones para parecerse
a la imagen. Órdenes conservan los estados y plazos del servidor; sus nombres
de cursos se proyectan desde los ítems existentes, sin importes nuevos.

Escritorio desde 960 px: lateral 232 px y contenido fluido con máximo 1120 px.
Por debajo: barra superior y disclosure no modal; a 360 px el destacado y sus
acciones se apilan. Las capturas de revisión usarán exclusivamente datos
sintéticos a 360, 768 y 1280 px, con carga/vacío/error controlados identificados
como tales. No equivalen a validación humana ni acreditan las otras 31 rutas.

## Marco, navegación y contenido

- Marca y navegación claras; identidad/rol actual y salida visibles en sesión
  confirmada. Navegación pública no muestra enlaces protegidos o datos de la
  sesión anterior. La política de autorización sigue en app/servidor.
- Marco sin main propio exterior; cada pantalla tiene un main único con destino
  estable para «Saltar al contenido», h1 y título acordes. Evitar doble h1/foco
  por conservar simultáneamente layout antiguo y nuevo.
- Navegación principal con nombre accesible, destino activo por ruta/segmento
  completo, no por coincidencia parcial de texto. Breadcrumbs/retornos locales
  se distinguen del menú global; enlaces a otro rol no se ofrecen.
- Menú compacto como disclosure no modal: botón con estado expandido/controlado,
  ocultos fuera del orden de foco, Escape cierra y devuelve foco al botón.
  Seleccionar destino lo cierra. En escritorio mantiene acceso sin requerir menú.
  Manejar Escape dentro del menú, sin interceptar la confirmación de otra pantalla.
- No desmontar controladores por cambios puramente visuales o consultas de fondo;
  sí retirarlos por navegación, cambio de identidad o generación suspendida.

## Contenido de paneles

| Panel | Presentación | Accesos |
| --- | --- | --- |
| Alumno | Matrículas y órdenes en secciones independientes, hasta cinco registros cada una, estado real y etiqueta de vista parcial | Matrículas/órdenes completas, oferta/reserva, materiales/clases. Matrícula histórica no ofrece nuevos recursos académicos |
| Docente | Hasta cinco grupos actuales con curso, nombre, horario/período y capacidad máxima conocida; sin ocupación | Mis grupos completo y acceso a grupo/materiales/clases existentes; detalle vuelve a revalidar |
| Admin | Grupos de accesos con descripción breve del destino; sin cifras fabricadas | Cuentas, oferta, precios, compromisos/incidencias, materiales y clases |

Etiquetas «Ver todas» identifican el conjunto. Total es el total del listado
autorizado, no total de cursos únicos/ingresos/vigentes si eso no se consultó.
No anunciar «próxima clase» fechada: no existe programación de sesión.
Mantener el enlace de orden histórica sin anunciar derecho académico actual.

## Estilos y adaptación

Centralizar color/fondo/texto, espaciado, escala tipográfica, bordes y foco en
tokens CSS; usarlos gradualmente desde los CSS existentes, sin selectores globales
que anulen indiscriminadamente estados, diálogos o estilos de dominio.
Conservar marca y vocabulario actual, un color de acción principal y mensajes
semánticos acompañados por texto; no se incorpora dependencia de iconos o imágenes.

Revisar 360/768/1280 px y texto al 200%; grids flexibles, nombres largos y controles
que no se cortan. Tablas amplias pueden tener scroll local con nombre y acceso
por teclado; no ocultar columnas/acciones esenciales solo para evitar overflow.
Contraste renderizado ≥4,5:1 ordinario, ≥3:1 grande (18 pt o 14 pt negrita) y
controles/indicadores necesarios; medir combinaciones normal/error/foco y estados
aplicables, no solo tokens aislados. No se declara certificación por este diseño.

## Estados y propiedad del foco

| Situación | Comportamiento obligatorio |
| --- | --- |
| Carga | Texto de estado y región ocupada; retirar datos anteriores de la sección; no spinner sin etiqueta |
| Vacío | Explicación de cero confirmado y destino permitido, no alerta de fallo |
| Error/indisponibilidad | Mensaje seguro local y reintento manual específico; no ceros ficticios |
| Confirmado | Aviso de resultado aplicado o consultado según dominio, sin confundir envío con commit |
| Conflicto | Conservar comparación/adopción de revisión existente; no sobrescribir con otro comando |
| Incierto | Consultar resultado de misma intención; no reenvío automático por botón genérico de reintento |
| Acceso perdido | Retirar datos/acciones del alcance, explicar y ofrecer recuperación permitida |
| Diálogo/confirmación | Conservar foco inicial/contención/Escape y retorno al disparador; envío pendiente conserva reglas actuales |

Cambio de pantalla: la página enfoca su título o aviso de acceso inicial. Marco
no lanza otro efecto que robe foco. Consulta de sección conserva el control útil
o mueve a su aviso solo cuando sea necesario. Chat entrante no desplaza el foco;
no anunciar repetidamente todo el historial. Errores de formulario mantienen
labels, relación de campo/instrucción/error y la entrada corregible permitida.

[T042](../evidence/accessibility.md) verifica estructura, labels, avisos y orden
programáticos en DOM/árbol calculado de Chromium: 43/43 casos y 432 inspecciones,
2026-11-24. Esta evidencia no equivale al recorrido con lector real de T051.

## Regresión funcional obligatoria

Conservar estados/confirmaciones de identidad, cupos/órdenes/pagos, publicación,
preparación de materiales y revisiones, cierre de clases, silencio/rehabilitación,
historial/tombstones y teardown de video. No exponer credenciales ni añadirlas a
URL, DOM auxiliar, capturas públicas o almacenamiento persistente del marco.

El player sigue mostrando que YouTube es ensayo de enlace compartible. Las
pruebas del player usan doble para verificar controles propios; la aceptación
real de 005 continúa pendiente. Ningún elemento «en vivo» equivale a señal comprobada.

## Observación humana

Consentimiento específico de 006 y roles anónimos A06/D06/R06. Registrar dispositivo,
navegador/SO, ratón/teclado/táctil/lector, resultado por paso, ayuda y dificultad.
Una persona puede cubrir roles si se declara. Sin consentimiento no observar;
guardar preparación como pendiente. Sin grabación/captura privada por defecto.

Al menos un recorrido de cada rol desde panel a destino y vuelta, más teclado/
lectura asistida disponibles. Móvil emulado, pruebas automáticas y personas reales
son evidencias separadas. Modalidades no observadas no cuentan como éxito.
