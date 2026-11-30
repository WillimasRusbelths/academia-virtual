# T040 — Contraste renderizado

2026-11-23, America/Lima. **T040 completada** sobre el árbol local de `52ed047`.
[Resultados reconciliados, escenas, mínimos y hashes](contrast-results.json).

## Resultado final

**61/61 casos**, sin retries, skips o fallos en el pase final: 27 de contraste
(método, público, tres roles, reserva y estados), seis de teclado/reflujo en los
formularios modificados, 16 regresiones de comandos y 12 de paneles. Son 33
casos nuevos ejecutados y 28 existentes. Los pilotos, intentos fallidos
sustituidos y la navegación general diagnóstica no se suman, ni tampoco los
82 casos históricos de T038 o los 315 de la sesión anterior.

**477 escenas, 32.426 muestras**: 31.838 aplicables aprobadas y 588 de controles
inactivos registradas como exentas. Cero muestras aplicables bajo su umbral.

| Categoría | Mínimo observado | Umbral |
| --- | ---: | ---: |
| Texto ordinario, valores y placeholder | 4,607518:1 | 4,5:1 |
| Texto grande | 5,462396:1 | 3:1 |
| Indicadores necesarios | 3,003392:1 | 3:1 |
| Foco | 3,524275:1 | 3:1 |

La tabla abrevia los cocientes para lectura; las aserciones usan los valores
completos sin redondear. El JSON conserva los mínimos de cada escena/categoría,
RGB, recuentos y hashes de logs, mediciones y fuentes revisadas. Los JSONL
locales ignorados están en los siete directorios `t040-final-*` allí enumerados.

Lint global, tipos `enrollment/materials/classes/polish` y build API/web:
**PASS**. Se repitieron lint web y tipos polish tras agregar la regresión de
layout. Build web: JS 555,61 kB, gzip 154,12 kB; advertencia >500 kB conservada.
No se ejecutó aquí el gate integral T047, CI remota o un lector real.

Comprobaciones finales: inventario 32 patrones/39 variantes y tres roles, sin
rutas ni referencias de tareas faltantes; paridad contra `52ed047` con políticas
de acceso y nueve contratos sin cambios, cero cambios backend/migraciones.
`git diff --check` PASS; trazabilidad regenerada y verificada: 43/57 tareas,
28 referencias FR/SC. Las dependencias y aceptación integral pendientes se
conservan en `tasks.md`.

## Método nuevo

`polish-accessibility.ts` expone `measureRenderedContrast`/`assertRenderedContrast`,
implementados en `polish-contrast.ts`. Dos PNG de Chromium **solo en memoria**
permiten comparar el fondo realmente pintado con muestras sólidas del color
computado en el contexto de composición original. Se retira la tinta sin
cambiar layout; se incluyen gradientes, alfa y opacidad de grupos. Canvas
decodifica los PNG y calcula luminancia relativa sRGB y el cociente por píxel
interior; se conserva el mínimo sin redondearlo para aprobar. No se evalúa una
captura a simple vista ni se usa el antialiasing del glifo como color del texto.

Se muestrean valores/placeholder de campos nativos, bordes necesarios de
inputs/selects/textarea contra interior/exterior, relleno de navegación activa
contra cuatro lados y los colores predominantes del perímetro/indicador de
checkbox. Los campos actuales tienen el mismo borde en sus cuatro lados.
Una opacidad propia distinta de uno en un campo nativo activo exige otra
implementación y provoca fallo explícito; ningún campo activo del producto
usa esa variante. La opacidad de sus ancestros conserva su composición.

Tab real, `activeElement` y `:focus-visible` obtienen el foco de un representante
por combinación de tipo/estilo/superficie en cada pantalla. Se exige outline
sólido de al menos dos píxeles y se contrastan sus segmentos. El salto y el main
conservan su foco real en mediciones específicas. Hover usa el estado real de
Chromium forzado con `CSS.forcePseudoState`, sin emitir eventos de producto.
No se vuelve a acreditar aquí el recorrido de todos los controles de T039.

Las muestras se recortan al viewport horizontal y a contenedores con overflow.
Los probes de texto conservan el nivel de apilamiento original. Las muestras
de foco usan z-index 1 dentro de su contexto de composición, por debajo de las
capas fijas del producto: así un fondo hermano no sustituye su tinta en la
comparación. Esto mide el color, sin acreditar el área visible del contorno.
El recorte geométrico resta cada intersección con superficies fijas de nivel
superior (salto sobre la marca o lateral sobre el outline del main), incluso
cuando solo cubren parte de una línea. Usa los límites rectangulares de esas
superficies; no infiere la forma de esquinas redondeadas. Los segmentos que
cruzan el borde inferior del viewport se separan antes del recorte. Evita medir tinta
que el usuario no ve, sin convertirlo en una auditoría general de oclusión.
Un diálogo abierto restringe el análisis al contenido activo. Se omite texto
visualmente oculto y se restauran probes/estilos en `finally`. El informe no
contiene texto, valores de campos, credenciales o cuerpos de API: registra
elementos, colores, cocientes y escenas con UUID sustituidos.

## Criterios y límites

Texto ordinario ≥4,5:1; grande ≥3:1 con tamaño computado ≥24 CSS px o ≥14 × 4/3
CSS px y peso ≥700. Indicadores necesarios y foco ≥3:1. Los controles inactivos
se registran como exentos y no se cuentan como aprobados. Bordes decorativos de
tarjetas, ilustración y SVG que duplican un rótulo no son indicadores necesarios.
Un gráfico visible nuevo sin revisión explícita provoca fallo.

Referencias: [W3C, contraste de texto](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
y [contraste no textual](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
El color del foco no acredita por sí solo toda el área/visibilidad/oclusión de
[Focus Appearance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html).
No es certificación WCAG, ensayo con lector real o emisión externa. Ventanas
del selector de archivos/calendario del SO y controles internos de YouTube
quedan fuera de los controles propios medidos. T042/T043/T051 conservan su alcance.

## Cobertura del pase final

- Siete pantallas públicas (sin token, sus rechazos legítimos) y 15/9/18 destinos
  positivos de alumno/docente/admin, con API real y sin alerta en esos positivos.
  Shell abierto, navegación activa, hover,
  salto/foco de contenido; login y shell también con texto al 200%.
- Carga retenida después de un GET real 200; 503 por familia y variantes
  401/403/404/429 aplicables, gates de sesión y vacíos reales por rol. Los fallos
  HTTP controlados son dobles declarados, sin confundir error y vacío.
- Reserva con cupos, checkbox sin seleccionar/seleccionado, resumen,
  consentimiento local y búsqueda vacía. No se confirma una reserva para medir;
  la previsualización conserva su POST de lectura existente.
- Crear grupo: formulario activo, placeholder y validación local sin POST.
- Teclado y texto 200% en 360/1280 px para los layouts modificados: reserva,
  gestión de clases del docente, cuentas, detalle de cuenta y oferta admin.
  `polish-contrast-layout` comprueba todos sus controles habilitados, sin escrituras.
- MA04/MA05, CM03/CM04, AU01/AU02 y P01/P03: conflicto, incertidumbre, diálogo
  y recuperación con comandos/efectos reales. Los asserts son permanentes;
  `POLISH_CONTRAST_DIR` controla el informe, no su ejecución.

No se atribuye por asociación una medición individual a una variante no recorrida.
Las escenas y mínimos efectivos están reconciliados en el JSON; los pilotos se excluyen.

## Corrección y calibración

El foco de la marca del encabezado público falló: **2,452692826778562:1** contra
el fondo oscuro. `--av-focus-on-dark: #c5c3ff` se aplica a encabezado público,
lateral y barra móvil. El foco de controles del contenido conserva Índigo.
El salto usa un contorno interior índigo (`outline-offset: -5px`) sobre su
superficie blanca, para no atravesar la marca decorativa de la barra. Se conserva
el ancho de tres píxeles. Rutas, permisos, contratos y controladores no cambian.

La calibración incluye blanco/negro 21:1, gradiente, alfa, opacidad de grupo,
valor/placeholder y fallos conocidos gris claro/blanco y blanco/blanco 1:1,
además de limpieza del DOM. La
composición intermedia de ocho bits admite ±1 por canal **solo en calibración**;
los umbrales del producto no admiten redondeo/tolerancia. El primer ensayo
nativo recortaba su píxel exterior: se corrigió la medición para incluir el
perímetro completo, sin cambiar el checkbox. La carga espera el GET de dominio
y las consultas paralelas; no mide el gate `/me` por accidente. Para inventario
se usa una cuenta sin intención previa, conservando la prioridad legítima de
una reserva ya confirmada.

Un primer pase final diagnosticó falsos fallos al enfocar el salto: los probes
con z-index elevado exponían texto de la marca que estaba cubierto y alteraban
el fondo del propio salto. Se detuvo ese pase, se corrigió el apilamiento y
se repitieron las escenas. Después se detectó que el recorte de medio píxel
aplicado a los índices, en vez de a sus centros, omitía segmentos de dos píxeles
con coordenadas enteras. El muestreo conserva ahora los píxeles completamente
cubiertos y la prueba exige muestras de foco del main, además de su foco DOM.
La medición corregida descubrió dos fallos reales de 1:1: el foco del buscador
de reserva invadía el botón Buscar y los botones de guardar/descartar clase
quedaban demasiado próximos. El formulario de búsqueda incorpora flex con
wrap y gap de .75rem; los botones de clases reutilizan `.class-actions`.
También se separaron los selectores/botones del detalle de cuenta y los filtros
de cuentas/oferta. Una inspección DOM confirmó 16 px entre el selector de oferta
y Buscar, sin fallo cromático; el diagnóstico no se suma al total final.
No cambian eventos, payloads, estados o reglas de negocio. El pase final usa
directorios limpios `normal7-<ancho>`/`states7-<ancho>`. Se excluye el intento 4,
que no pudo arrancar sus fixtures porque PostgreSQL y Mailpit del laboratorio
estaban detenidos después de la suspensión del equipo; se restableció su salud
antes de repetir la matriz completa.
El intento 5 detectó que un fondo hermano podía ocultar la muestra de foco
y simular 1:1 con el color de la navegación activa. Se corrigió su capa local,
manteniendo el recorte de capas superiores. CM03/CM04 de escritorio pasaron
2/2 en el diagnóstico aislado; se excluyen del total final. La calibración
incluye ahora un foco claro que debe fallar y foco negro/blanco que debe dar 21:1.
Los intentos diagnósticos no se suman al resultado final. La calibración
blanco/blanco sigue fallando a 1:1 para detectar una omisión indiscriminada.
El pase 6 detectó además texto parcialmente cubierto por el salto en escritorio:
comprobar solo el centro del fragmento no bastaba. El recorte actual resta todas
las intersecciones. Otra calibración exige 21:1 en la parte visible de texto
blanco sobre negro cubierto parcialmente por una superficie blanca fija. Se
repitieron las matrices completas con esa versión, sin reutilizar positivos de
los pases fallidos ni de la repetición administrativa intermedia.

## Reproducción

Chromium/Playwright 1.63.0, Node 22.23.1, Docker local aislado, API/PG/Mailpit
reales y schemas nuevos. Sin retries/skips ni PNG privados persistidos por la
medición. En `/workspace` del servicio `browser-tests` preparado:

```sh
for width in 360 768 1280; do
  POLISH_CONTRAST_DIR=/visual-artifacts/t040-final-normal7-$width npx playwright test --config apps/web/playwright.polish.config.ts polish-contrast.spec.ts polish-contrast-reservation.spec.ts --project=$width --timeout=180000
  POLISH_CONTRAST_DIR=/visual-artifacts/t040-final-states7-$width npx playwright test --config apps/web/playwright.polish.config.ts polish-contrast-states.spec.ts --project=$width --timeout=180000
done
POLISH_CONTRAST_DIR=/visual-artifacts/t040-final-commands2 npx playwright test --config apps/web/playwright.materials.config.ts --grep 'MA04|MA05' --timeout=180000
POLISH_CONTRAST_DIR=/visual-artifacts/t040-final-commands2 npx playwright test --config apps/web/playwright.classes.config.ts classes-management.spec.ts --grep 'CM03|CM04' --timeout=180000
POLISH_CONTRAST_DIR=/visual-artifacts/t040-final-commands2 npx playwright test --config apps/web/playwright.academic-offering.config.ts academic-offering-publication-ui.spec.ts --grep 'P01|P03' --timeout=180000
POLISH_CONTRAST_DIR=/visual-artifacts/t040-final-commands2 npx playwright test --config apps/web/playwright.enrollment.config.ts enrollment-admin-ui.spec.ts --grep 'AU01|AU02' --timeout=180000
npx playwright test --config apps/web/playwright.polish.config.ts polish-panels.spec.ts --timeout=180000
npx playwright test --config apps/web/playwright.polish.config.ts polish-contrast-layout.spec.ts --project=360 --project=1280
npm run lint
npm run typecheck:enrollment --workspace @academia/web
npm run typecheck:materials --workspace @academia/web
npm run typecheck:classes --workspace @academia/web
npm run typecheck:polish --workspace @academia/web
npm run build
```

## Histórico — Subconjunto anterior

2026-11-23. `polish-accessibility.ts` mide colores computados de nodos de texto
visibles contra fondos planos opacos y exige 4,5:1, o 3:1 para texto grande según
su tamaño/peso renderizado. `polish-navigation` aprobó las rutas positivas a
tres anchos, también con el filtro de opacity vigente. Las muestras sintéticas
optativas del pase anterior están en `artifacts/spec006-indigo/session/contrast.jsonl`
(artefacto local ignorado, no sustituye los asserts del último pase).

La función omite fondos con imagen/gradiente, alfa y ancestros con opacity
inferior a uno. No mide exhaustivamente bordes/indicadores de controles, foco,
texto de valores/placeholder de inputs, composición alfa ni todas las variantes
de error. Las capturas tampoco prueban contraste por sí mismas.

Ese pase dejó T040 pendiente. El método nuevo amplía ese subconjunto y su pase
final completa T040, sin certificar cumplimiento WCAG completo.
