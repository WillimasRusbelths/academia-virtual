# T038 — Recuperación por familia

2026-11-23, America/Lima. Continuación local de `52ed047`. T038 completa:
82/82 casos finales aprobados, sin retries/skips. [Resultados saneados y hashes](recovery-results.json).

## Método y alcance

`polish-recovery.spec.ts` y `polish-recovery.ts` añaden una matriz de lecturas
con API/PostgreSQL reales y fallos de transporte controlados en Chromium.
Cada destino exige primero HTTP 200 y contenido autorizado visible. Cada
fallo retiene otra respuesta real 200, comprueba el aviso de carga y la retirada
de registros/contexto, y entrega un sobre `{error:{code,message}}` válido.
Se recorren 503, 429 con `Retry-After: 2`, 403, 404 y 401. El diagnóstico remoto
del doble no aparece en el DOM. Carga, error y positivo comprueban reflujo.

La recuperación es una acción manual: control existente con Enter o recarga/
navegación explícita. Cada recuperación exige otro GET 200 y datos visibles.
Se cuenta una sola petición fallida antes de la acción manual; la comprobación
de dos frames y el análisis de los controladores no acreditan ausencia de
reintentos durante un intervalo indefinido. Los tests de comandos verifican
por separado que la consulta del resultado no reenvía la escritura.

El 401 simulado retira el marco y vuelve al login. El doble no revoca la cookie:
la navegación posterior confirma `/me` de nuevo. Revocación/vencimiento reales
se acreditan únicamente mediante los casos específicos de identidad/perfil.
Las lecturas por rol exigen cero POST/PUT/PATCH/DELETE de dominio y conservan
el fingerprint financiero antes/después del caso completo.

| Audiencia | Puntos de lectura de la matriz | Vacíos reales |
| --- | --- | --- |
| Alumno | Inicio/matrículas, oferta, órdenes, matrículas, materiales índice/detalle, clases índice/sesiones: 8 | Cuenta sin órdenes/matrículas/grupos de recursos; reserva sin coincidencias en el flujo prioritario. |
| Docente | Inicio/grupos, mis grupos, materiales índice/detalle, clases índice/sesiones: 6 | Docente sin grupos asignados ni recursos accesibles. |
| Admin | Cuentas, oferta administrativa, compromisos, materiales índice/detalle, clases índice/sesiones: 7 | Búsquedas de cuentas/cursos sin coincidencias; órdenes filtradas por alumno sin órdenes. El filtro no vacía las incidencias globales. |
| Público | Login: 503/429/401 INVALID_CREDENTIALS; recuperación: 503/429, positivos reales antes/después | No hay listado vacío en estos formularios. Se conserva el resultado genérico de recuperación y su espera. |

La matriz comprende 21 puntos de lectura por ancho. No confunde tres roles
con tres familias nuevas de API, ni una denegación con un positivo o vacío.
La fixture de detalle de materiales tiene contexto de grupo autorizado y cero
archivos: su marcador prueba la retirada del contexto. Los positivos de archivo,
descarga, preparación/publicación y conflictos proceden de la suite de materiales,
no de un archivo inventado en este ensayo. El panel admin no tiene lecturas de
dominio; sus estados de listado/cuota/vacío no aplican al panel de enlaces.

## Comandos y estados de escritura

- `polish-enrollment`: login → panel → reserva con cupos → órdenes → matrículas;
  búsqueda sin resultados, carga retenida y error sin crear reservas al consultar.
- `polish-panels`: secciones independientes, vacío real, logout 503 sin datos y
  reconfirmación manual de sesión; permisos reales de matrícula ajena.
- `polish-session`: sesión loading/error sin lecturas privadas y respuesta `/me`
  anterior que no restaura una cuenta después de entrar con otra.
- `MM04`, `MA04`, `MA05`: respuesta de upload/corrección perdida, recuperación
  de intención y comparación/adopción de revisión por decisión explícita.
- `CM03`, `CM04`, `CM05`, `CV03`: conflicto, respuesta perdida tras COMMIT,
  petición sin COMMIT y recuperación de video por la misma identidad de comando.
  El proveedor de reproducción sigue siendo un doble, sin emisión externa real.
- `AU01`, `AU02`, `AU03`: conflicto de precio, respuesta perdida de precio y nota
  de incidencia; consulta/reintento manual sin duplicar revisión, nota o economía.
- `password-reset`: cuota 429 y 503 real, con espera, mensaje seguro y sin
  prometer entrega ni enviar de nuevo automáticamente.
- `registration`: registro → correo → confirmación → login, enlace rechazado,
  cuota real y 503 de BD sin afirmar entrega o volver a registrar automáticamente.
- `initial-password-ui`: 429 y fallo SQL 503, retirada de credenciales, consulta
  de estado persistido y nuevo envío solo por decisión manual.
- `U04`, `U05`, `P03`: rollback de oferta por fallo real de auditoría, comparación
  de revisión y respuesta de publicación perdida tras COMMIT; reintento manual
  de la misma intención sin otra auditoría.

Los códigos se aplican según contrato: 401 INVALID_CREDENTIALS es local al login;
401 AUTH_REQUIRED de una lectura protegida retira la sesión. No se inventan
403/404 de login/solicitud de correo, conflictos de listados, ni un vacío del
perfil confirmado. Entrada pública y panel admin no tienen listados que puedan
fallar o quedar vacíos. `/me` conserva 401/503 aplicables, no se fuerza una cuota
que esa consulta no implementa. Perfil, alta/edición de cuentas, oferta y aula/chat
conservan además las regresiones específicas del [pase anterior](session-coverage.md)
cuando no se repiten aquí.
Las carreras globales de sesión/borradores/player/conexiones siguen en T043.

## Resultados

| Pase | Resultado observado |
| --- | --- |
| Pulido: recuperación, sesión, panel y prioridad alumno, 360/768/1280 px | 45/45, 15 por ancho. |
| Materiales MM04/MA04/MA05, móvil/escritorio | 6/6 |
| Clases CM03/CM04/CM05/CV03, móvil/escritorio | 8/8 |
| Administración AU01/AU02/AU03, móvil/escritorio | 6/6 |
| Recuperación de contraseña 429/503 reales, móvil/escritorio | 4/4 |
| Registro, confirmación/login móvil/escritorio y rechazos/cuota/503 | 5/5 |
| Contraseña inicial 429/503 reales | 2/2 |
| Oferta U04/U05/P03, móvil/escritorio | 6/6 |
| Lint raíz, API y web | PASS |
| Tipos enrollment/materials/classes/polish | PASS, cuatro comandos |
| Build raíz, API y web | PASS; bundle web 555,46 kB, gzip 154,10 kB; aviso >500 kB conservado. |

Los pilotos no se suman al total final ni se usan para ocultar fallos. Registro
tiene positivos explícitos a 360/1366 px; los tres rechazos adicionales y los
dos casos de contraseña inicial usan el viewport de escritorio del config de
identidad. La matriz pública de login/recuperación prueba los avisos compartidos
a 360/768/1280 px. No se atribuyen tamaños adicionales a esos cinco casos.

## Reproducción

En `/workspace` del servicio local aislado `browser-tests` ya preparado,
workers=1 y retries=0. Sin trace/video/capturas automáticas de fallos. Las
fixtures crean un schema nuevo por caso; no usar una base de datos de producción.

```sh
npx playwright test --config apps/web/playwright.polish.config.ts polish-recovery.spec.ts polish-session.spec.ts polish-panels.spec.ts polish-enrollment.spec.ts --timeout=180000
npx playwright test --config apps/web/playwright.materials.config.ts --grep 'MM04|MA04|MA05' --timeout=60000
npx playwright test --config apps/web/playwright.classes.config.ts --grep 'CM03|CM04|CM05|CV03' --timeout=60000
npx playwright test --config apps/web/playwright.enrollment.config.ts enrollment-admin-ui.spec.ts --grep 'AU01|AU02|AU03' --timeout=60000
npx playwright test --config apps/web/playwright.password-reset.config.ts password-reset.spec.ts --grep 'cuota 429|503 real' --timeout=60000
npx playwright test --config apps/web/playwright.registration.config.ts --grep 'registro → correo|registro limitado|503 real de BD|enlace inválido muestra' --timeout=60000
npx playwright test --config apps/web/playwright.first-admin.config.ts initial-password-ui.spec.ts --grep '429 inicial|fallo SQL inicial' --timeout=60000
npx playwright test --config apps/web/playwright.academic-offering.config.ts academic-offering-ui.spec.ts academic-offering-publication-ui.spec.ts --grep 'U04|U05|P03' --timeout=60000
npm run lint
npm run typecheck:enrollment --workspace @academia/web
npm run typecheck:materials --workspace @academia/web
npm run typecheck:classes --workspace @academia/web
npm run typecheck:polish --workspace @academia/web
npm run build
```

Paridad estática vigente con `52ed047`: 32 patrones/39 variantes/tres roles,
cero rutas o referencias de tarea faltantes; guardas/política de permisos y
nueve contratos/base sin cambios; cero backend/migraciones. Los comandos
`node ops/specs/check-006-routes.mjs`, `node ops/specs/check-006-parity.mjs` y
`git diff --check` pasan. La paridad estática complementa las pruebas y no
sustituye los fingerprints financieros.

**Total del bloque: 82/82 casos**, 12 casos nuevos de matriz/acceso y 70 casos
existentes. Los 315 del pase histórico y los pilotos no se suman a este total.
Las 315 respuestas fallidas de la matriz corresponden a 21 lecturas × cinco
códigos × tres anchos; se añaden 15 fallos públicos controlados. No equivalen
a 330 tests separados. Se corrigieron también los dobles 503 anteriores para
usar el sobre de error real, y se repitieron los casos afectados.

En este checkpoint 006 quedó en **42/57**; el estado posterior de T040 y sus
61/61 casos está en [contraste](contrast.md). T042/T043 y el
gate integral siguen pendientes, al igual que lector real y observación humana.
No se modifica producto, contratos API, permisos, backend o migraciones en este
bloque. No se repiten unitarias sin cambios de producto: el pase anterior
conserva 905/905 web; lint/tipos/build se ejecutaron de nuevo para este árbol.
