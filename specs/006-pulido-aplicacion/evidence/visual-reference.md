# 006 — Primera referencia visual: alumno, índigo editorial

2026-11-23, America/Lima. Base `5f49c31`. Dirección A aprobada por el responsable
y registrada en [UI](../contracts/ui.md). Implementación local; sin push o despliegue.

## Resultado revisable

- Aplicación real: <http://localhost:5173/inicio>.
- Galería local de las doce capturas: <http://localhost:5174/>.
- Acceso privado de dos alumnos ficticios:
  `.cache/classes-7d5d7fa3895f/acceso-revision-006.txt`.

El alumno con datos tiene siete matrículas y ocho órdenes. Se muestran cinco de
cada conjunto, en el orden del servidor, con total autorizado y «Vista parcial».
Los cursos tienen nombres largos, completos y sin ellipsis. El destacado enlaza
a una matrícula vigente observada, sin fecha de próxima sesión o progreso ficticio.
Los otros roles y destinos conservan su presentación anterior en este incremento.

Tokens, iconos SVG locales, Page y AppLayout son compartidos. El marco se monta
por ahora solo en /inicio del alumno para no duplicar navegación en destinos
todavía pendientes de pulido. No hay main anidados ni endpoint/ruta nuevos.
El cierre fallido retira contenido y permite reintentar logout o confirmar /me
explícitamente; no restaura datos desde memoria ni inicia lecturas ocultas.

| Ancho | Con datos | Carga | Vacío | Error parcial |
| --- | --- | --- | --- | --- |
| 360 | [PNG](../../../artifacts/spec006-indigo/listo-360.png) | [PNG](../../../artifacts/spec006-indigo/carga-360.png) | [PNG](../../../artifacts/spec006-indigo/vacio-360.png) | [PNG](../../../artifacts/spec006-indigo/error-360.png) |
| 768 | [PNG](../../../artifacts/spec006-indigo/listo-768.png) | [PNG](../../../artifacts/spec006-indigo/carga-768.png) | [PNG](../../../artifacts/spec006-indigo/vacio-768.png) | [PNG](../../../artifacts/spec006-indigo/error-768.png) |
| 1280 | [PNG](../../../artifacts/spec006-indigo/listo-1280.png) | [PNG](../../../artifacts/spec006-indigo/carga-1280.png) | [PNG](../../../artifacts/spec006-indigo/vacio-1280.png) | [PNG](../../../artifacts/spec006-indigo/error-1280.png) |

PNG completos y galería están en `artifacts/`, ignorado por Git. Para regenerar
la galería: `node ops/preview/polish-gallery.mjs`. Las capturas se generan al
ejecutar la suite con `POLISH_VISUAL_DIR` apuntando al directorio de artefactos;
son opt-in, distintas de las capturas privadas automáticas, que están apagadas.
Dimensiones/hashes de las doce capturas y fuentes verificadas:
[manifiesto](visual-manifest.json).

## Qué se verificó

- Lint web, incluidas fronteras entre capas: aprobado.
- Build web y tipos `tsconfig.polish.json`: aprobados.
- Unitarias web: **900/900**, cero fallos. No sumar las 899 de la pasada anterior.
- Playwright de pulido: **12/12**, cuatro recorridos por ancho, sin retries/skips.
  API, PostgreSQL, validadores de cliente y permisos reales en las lecturas
  positivas. Fingerprint financiero de cada schema igual antes/después.
- Dos GET iniciales exactos, página 1 y tamaño 5, sin fanout, polling, player,
  sockets, comandos financieros o descargas desde inicio.
- Navegación a detalle de matrícula y listado de clases; menú móvil con teclado,
  Escape/retorno al disparador, salto al main, un h1/main y texto real al 200%.
- Vacío de otra cuenta real de prueba; matrícula ajena 404 tras control positivo
  del titular, ruta administrativa denegada; no basta ocultar un enlace.
- Cierre fallido 503 retira ambas secciones sin GET de dominio; recuperación
  explícita de sesión vuelve a consultar exactamente las dos lecturas.
- Smoke adicional contra la versión persistente real: login, cinco filas por
  sección y ausencia de overflow; HTTP 200 en aplicación y galería desde Windows.

Carga: respuestas retenidas deliberadamente después de una lectura positiva.
Error: 503 inyectado solo en órdenes después de una lectura positiva; matrículas
siguen disponibles y reintento manual solo del GET de órdenes. Son pruebas
controladas de transporte; no incidentes reales de producción. Vacío y con datos
sí provienen de cuentas y consultas reales del laboratorio.

La revisión visual del agente inspeccionó capturas de escritorio/tablet/móvil y
estados; corrigió el encabezado al 200%, sin esconder contenido para pasar.
La fixture respetó el historial inmutable: las etiquetas largas se insertan al
crear los hechos, sin desactivar triggers o modificar snapshots ya confirmados.

## Límites y continuación

La regresión selectiva heredada se registra en [foundations](foundations.md).
La advertencia de Vite por bundle mayor de 500 kB sigue visible; no se desactiva.
Este bloque no demuestra rendimiento, capacidad, costo, respaldo o emisión externa.

No se cierran T005/T010–T019 por presentar capturas: quedan comprobaciones
ampliadas de sesión/harness, todos los estados y destinos US1 y sus dependencias.
Se conserva 8/55 como tareas completas de preparación/base, con código inicial
adicional en tareas aún abiertas. No son ocho historias aceptadas ni porcentaje
de producto terminado. La [matriz](../verification.md) mantiene otros roles/rutas
y modalidades pendientes. Próximo trabajo: completar esas puertas y extender
esta referencia al docente/admin y después a sus destinos.

Sin consentimiento/ensayo humano 006, sin lector real ni móvil físico observado.
Los recorridos automatizados y viewport emulado no sustituyen T050/T051.
005 conserva T039/T040/T081/T082/T083/T086; 007 separado, Cloudflare fuera del MVP,
sin infraestructura contratada o publicación de producción.
