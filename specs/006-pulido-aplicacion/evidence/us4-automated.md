# US4 — Verificación automatizada

2026-11-25, America/Lima. Árbol de trabajo local de `feat/006-pulido-aplicacion`
sobre `52ed047`. T043/T044/T045 completadas con
[resultados reconciliados y hashes](us4-results.json): **203/203 casos**, cero
fallos, reintentos y skips. No se ejecutó Actions remoto, push o despliegue.

| Bloque final | Resultado |
| --- | --- |
| Pulido completo, 13 archivos, 360 px | 53/53 |
| Pulido completo, 13 archivos, 768 px | 53/53 |
| Pulido completo, 13 archivos, 1280 px | 53/53 |
| Regresiones seleccionadas de dominios, escritorio/móvil | 44/44 |
| Lint global y comprobación final web | PASS |
| Tipos enrollment/materials/classes/polish | PASS |
| Build API/web | PASS; aviso existente de chunk JS >500 kB |

Los **36 casos de T043** (12 por ancho) forman parte de los 159 de pulido;
no se suman otra vez. Las regresiones de chat se cuentan una vez, usando su
pasada final con observación del cierre del socket. Los 12 casos móviles del
ensayo previo de T043 y todas las pasadas diagnósticas se excluyen del total.
La matriz duró 49,5/48,9/51,6 minutos por proyecto; se conserva el aviso de
archivos lentos de Playwright y no se redujeron aserciones para ocultarlo.

La medición renderizada volvió a aprobar **459 escenas**, 153 por ancho,
incluyendo texto, controles y foco; cada ratio aplicable se comprobó sin
redondeo. Los mínimos, muestras y hashes están en el JSON. Se validó el manifiesto
final de 264 fuentes/tests/configuraciones; los archivos de cada suite se
mantuvieron iguales durante su ejecución correspondiente. La única ampliación
posterior al inicio de la matriz fue el test CHUI05,
ajeno al grupo de pulido; su pasada final y lint/tipos se ejecutaron después
de fijar esa fuente, sin alterar los archivos del grupo que ya estaba corriendo.

El pase de T044 ejecuta todos los archivos de `playwright.polish.config.ts`,
en sus proyectos 360/768/1280 px, con un worker por contenedor y cero reintentos.
Las fixtures inician Vite/API y PostgreSQL reales con esquemas nuevos de datos
sintéticos. Cada contenedor mantiene su propio servidor; no comparten puerto
de navegador. No se persisten capturas, vídeo o trazas de formularios; el método
de contraste analiza pintura PNG en memoria según T040.

```sh
npx playwright test --config apps/web/playwright.polish.config.ts --project=360 --workers=1 --retries=0
npx playwright test --config apps/web/playwright.polish.config.ts --project=768 --workers=1 --retries=0
npx playwright test --config apps/web/playwright.polish.config.ts --project=1280 --workers=1 --retries=0
npm run lint
npm run typecheck:enrollment --workspace @academia/web
npm run typecheck:materials --workspace @academia/web
npm run typecheck:classes --workspace @academia/web
npm run typecheck:polish --workspace @academia/web
npm run build
```

El bloque de regresiones seleccionado usa las configuraciones originales:

| Configuración / archivo | Selección | Alcance |
| --- | --- | --- |
| classes / classes-chat-ui | CHUI02/03/05 | Acuse perdido, revocación y logout fallido; borrador/conexión retirados |
| classes / classes-moderation | MR72D | Moderación tardía tras logout/cambio de cuenta |
| classes / classes-video | CV03/04 | PUT incierto, cambio de referencia, callback y player retirados |
| materials / materials-student | MS05/06 | Revocación y descarga tardía; URLs liberadas, otro titular |
| materials / materials-actions | MA04/05 | Conflicto, comparación, misma intención incierta |
| classes / classes-management | CM03/04 | Revisión y borrador; recuperación sin duplicar clase |
| academic-offering / academic-offering-publication-ui | P01/02/03 | Confirmación, Escape, revisión y replay sin duplicar auditoría |
| enrollment / enrollment-admin-ui | Archivo completo | Precio, seguimiento y foco de avisos |
| enrollment / enrollment-navigation-maintenance | NM01/02/03 | Direcciones, recarga, referencias propias/ajenas y logout |

Los comandos exactos, conteos, hashes y resultados finales constan en el
informe reconciliado. Ningún skip o diagnóstico se cuenta como aprobado. El
primer piloto de T043 se excluye: corrigió título docente, instante único para
la restricción SQL de vencimiento y retención de una sola petición antigua.

## T043 — Sesión, generaciones y navegación

`polish-navigation.spec.ts` añade transiciones alumno→docente, docente→admin y
admin→alumno durante GET reales retenidos de panel/cuentas. El logout real
retira el alcance; una respuesta anterior no devuelve identidad, filas o permisos.
`polish-recovery.spec.ts` añade cambio de rol real mediante API administrativa,
revocación y login que confirma el nuevo rol, vencimiento real y lecturas tardías
de órdenes, materiales, clases y oferta administrativa ante otra cuenta.
El soporte `polish-races.ts` retiene solo la primera respuesta autorizada;
las lecturas de la cuenta nueva continúan contra el servidor.

CHUI05 amplía su observación directa de Socket.IO: conexión real abierta antes
de salir, evento de cierre al navegar dentro de la aplicación, cero conexiones
y cero tickets adicionales durante el logout fallido/revalidación fuera del aula,
y una nueva conexión/ticket al volver, sin borrador ni POST de mensaje.
El primer diagnóstico contaba objetos Playwright de documentos distintos tras
un enlace que recargaba la página; se cambió ese paso a navegación SPA para
observar el cierre de la misma conexión. La pasada de diagnóstico se excluye.

`polish-race-commands.spec.ts` provoca conflicto real de revisión o pérdida de
respuesta tras PUT aplicado de precio. Atrás/adelante/recarga consultan el valor
guardado sin emitir otro PUT ni alterar revisión/importe. La intención local no
se persiste al desmontar: no se afirma recuperar un borrador después de recarga;
la comparación y repetición manual existentes tienen sus regresiones propias.

## V006-05–11 y límites

| Validación | Evidencia automatizada y límite |
| --- | --- |
| V006-05 | Sesión loading/error sin lecturas de dominio, logout con éxito/fallo, otro titular/rol, revocación/vencimiento y respuestas tardías; dominios especializados comprueban borrador/player/URL/conexión |
| V006-06 | Paneles con secciones independientes, más de cinco registros, vacíos reales y errores recuperables; no inferir cero de un fallo |
| V006-07 | Navegación/historial/recarga durante conflicto/incertidumbre sin escrituras extra; recuperación explícita de comandos en regresiones |
| V006-08 | Inventario público y tres roles; 360/768/1280, texto 200%, controles/destinos, retornos y permisos |
| V006-09 | Tab/Shift+Tab/Enter/Escape, disclosure/diálogos, foco; DOM/AX verifican nombres, relaciones y avisos |
| V006-10 | Medición de pintura/contraste y estructura programática. Lector real T051 pendiente |
| V006-11 | Regresión selectiva de dominios de este bloque, más todas las suites de pulido. Los 14 grupos completos y el gate PG/HTTP/Socket integral corresponden a T047 |

Las respuestas 503/429 y cortes de transporte son controlados y se identifican
en los tests. El player usa proveedor simulado para comprobar controles propios,
teardown y callbacks: no acredita reproducción real de YouTube. Reservas/pagos
usan fixtures/proveedor de ensayo, sin cobros reales. DOM/AX/viewport emulado no
son lector real, teléfono físico, consentimiento u observación humana.
T050/T051, la aceptación integral y las puertas de 005/007 siguen pendientes.
