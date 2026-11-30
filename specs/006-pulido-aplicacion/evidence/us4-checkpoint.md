# US4 — Checkpoint de familias y aceptación

2026-11-25, America/Lima. **T043/T044/T045 completadas**. El
[pase reconciliado](us4-results.json) aprueba **203/203 casos**: 159 de pulido
y 44 regresiones seleccionadas, sin fallos, skips ni reintentos. Lint global,
cuatro configuraciones de tipos y build API/web PASS; aviso de chunk JS >500 kB
conservado. Spec 006 queda en **47/57 tareas**. Este checkpoint no acredita
aceptación integral de 006 ni cierra ensayos humanos/lector real.

## Cobertura por familia y audiencia

| Familia | Audiencias y recorrido | Evidencia técnica |
| --- | --- | --- |
| Entrada e identidad | Público: entrada, login, registro, verificación, contraseña inicial, recuperación/restablecimiento; perfil de los tres roles | Navegación/labels/200%, login real y errores/cuota; ramas de enlace local explícitamente sintéticas en T042 |
| Paneles | Alumno con matrículas/órdenes independientes; docente con grupos; admin con destinos sin GET de dominio | Listados acotados, cero/más de cinco, reintentos locales, política/rol y generación |
| Oferta | Alumno/admin: catálogo/listado/detalle; docente: grupos asignados; admin: edición/publicación | Carga/vacío/error, teclado/foco y comparaciones; revisión y comando incierto en regresiones |
| Reserva, órdenes, matrículas | Alumno: cupos, búsqueda vacía, previsualización/consentimiento, reserva real de ensayo, órdenes/matrículas propias; admin: precios/compromisos/incidencias | Prioridad completa en `polish-enrollment`; historial, 404 ajeno, precio en conflicto/incertidumbre, sin replay por navegar |
| Materiales | Alumno: grupos/publicados/descarga; docente/admin: gestión | Revisiones/borradores, confirmaciones, revocación, binario tardío descartado y URLs liberadas |
| Clases/chat/video | Tres roles: grupos/clases/aula; responsables: gestión/moderación | Estados, revisiones, comandos, draft, Socket.IO y teardown; player con proveedor simulado |

El inventario mantiene 32 patrones, 39 variantes documentadas y 49 visitas por
ancho: siete públicas, 15 de alumno, nueve de docente y 18 de admin. Son todos
los roles existentes. Índigo editorial cubre todas estas pantallas, incluido
acceso/recuperación. No se limita al panel heredado de `52ed047`.

## US4.1–7

| Escenario | Qué comprueba la automatización | Qué no acredita |
| --- | --- | --- |
| US4.1 | Cada destino del inventario en 360/768/1280, texto 200%, contenido largo y controles operables; overflow general rechazado | Dispositivo físico o comprensión humana |
| US4.2 | Marco y navegación por rol, menú/disclosure, retorno a inicio/listado, direcciones/recarga e historial sin escrituras nuevas | Recorrido observado de una persona |
| US4.3 | Tab/Shift+Tab/Enter/Escape, foco visible, contención/retorno en confirmaciones y ausencia de controles inaccesibles | Toda tecnología de asistencia disponible |
| US4.4 | Carga/vacío/error/acceso/confirmación con texto/estructura; etiquetas/relaciones/árbol y contraste de pintura | Anuncios o lectura efectiva de NVDA/JAWS/VoiceOver |
| US4.5 | Conflicto/incertidumbre conservan consulta y repetición manual; comparación explícita, sin replay por navegar | Persistencia de una intención local después de recarga o certeza desde una respuesta perdida |
| US4.6 | Generaciones retiradas tras logout/cambio de cuenta/rol, sesión loading/error/revocada/vencida; respuestas tardías no devuelven datos/borradores/player/conexiones | Auditoría exhaustiva de toda carrera de red imaginable |
| US4.7 | Aviso de YouTube compartible y límites de proveedor; comandos de negocio/estado reales en API/PG de ensayo | YouTube real, cobros reales, operación, capacidad o despliegue |

El detalle de ejecución se consolida en [US4 automatizado](us4-automated.md).
Las 36 carreras nuevas forman parte del total de pulido. Se revisaron de nuevo
459 escenas de contraste y 264 hashes de fuentes/tests/configuraciones.
La paridad local mantiene políticas de ruta y nueve contratos comprobados,
cero cambios de backend y migraciones respecto de `52ed047`; esta comprobación
no sustituye la reconciliación final de T048 tras el gate completo.
[T038](recovery-checkpoint.md), [T040](contrast.md) y
[T042](accessibility.md) conservan sus checkpoints históricos propios. No sumar
sus conteos como casos únicos acumulados ni acreditar variantes no ejecutadas
por asociación con otra página.

## Puertas que conservan pendientes

T046 revisa integración local CI; T047 exige el gate completo (14 grupos E2E,
unitarias/arquitectura/PG/HTTP/Socket.IO además de pulido); T048 reconcilia su
paridad final. Las pruebas selectivas de este checkpoint no sustituyen ese gate.
T049–T055 conservan reconciliación, preparación/consentimiento y aceptación.
T050 no tiene observación consentida de personas; T051 no tiene recorrido con
lector real. Ninguna fila de lector/humano se promueve por inspección DOM/AX.

Se mantienen los pendientes de reproducción real y aceptación de 005 y las
puertas de 007/D10/D13. No se ejecutaron push, publicación, contratación o
Actions remoto. Los esquemas/actores de las fixtures son sintéticos y aislados.
