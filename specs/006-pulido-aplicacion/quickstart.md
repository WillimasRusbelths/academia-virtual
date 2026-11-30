# 006 — Guía de ejecución y validación

2026-11-26. **Implementación y regresión de todas las familias** desde
`52ed047`; 57/57 tareas acreditadas. [Resultado y límites](evidence/session-coverage.md).
T038: [82/82 casos, recuperación y alcance](evidence/recovery-checkpoint.md).
T040: [61/61 casos y contraste renderizado](evidence/contrast.md).
T042: [43/43 casos de estructura programática](evidence/accessibility.md), 2026-11-24.
T043–T045: [203/203 casos y checkpoint US4](evidence/us4-checkpoint.md), 2026-11-25.
T046 acredita la integración local de CI; T047/T048 tienen [evidencia](evidence/automated.md):
808 E2E, 1.892 unitarias y paridad de 138 casos. Integración inicial código 1 con
dos fallos; verificaciones completas posteriores 25/25 + 25/25, sin sumarlas.
T049 deja preparado el [protocolo humano](evidence/human-acceptance.md), con
consentimiento específico de P06-01 para tres roles. T050/T051 completas por
[validación declarada con teclado/NVDA](evidence/t050-t051-results.json), con guía
previa y sin observación directa del agente ni anuncios individuales inventados.
T052 reconcilia la matriz; T053 sincroniza documentos. T054/T055 completan la
[aceptación local de 006](evidence/final-acceptance.md), sin aceptar MVP integral ni operación pública. Móvil físico, zoom humano y variantes sin relato no acreditados;
005 sin aceptación integral, ensayo YouTube final aplazado, 007 separado y
Cloudflare fuera. Sin capacidad/costo/SLA demostrados.
Diseño en [plan](plan.md),
[UI](contracts/ui.md) e [integración](contracts/integration.md). Las [tareas](tasks.md)
ya están generadas; análisis documental previo realizado. No ejecutar esta guía
contra cuentas, `.env`, servicios o volúmenes manuales existentes.

## Entorno de pruebas

Docker Linux disponible, Node/lockfile del repositorio y proyecto nuevo aislado
con API/PG/Mailpit/web reales. Datos académicos/financieros sintéticos; no cobros,
señal externa o cuentas de personas. Usar el generador existente de harness de
clases, compatible con los recorridos 001–005, sin publicar puertos:

```powershell
$trial = node ops/docker/prepare-classes-harness.mjs | ConvertFrom-Json
$descriptor = Get-Content -LiteralPath $trial.descriptor -Raw | ConvertFrom-Json
$composeArgs = @($descriptor.composeArgs)
docker @composeArgs config --quiet
docker @composeArgs build api web
docker @composeArgs up -d --wait db mailpit
docker @composeArgs run --rm --no-deps api npm run probe:migrate
docker @composeArgs run --rm --no-deps api npm run probe:check
docker @composeArgs run --rm --no-deps api npm run db:migrate:deploy
docker @composeArgs up -d --wait api web
```

Comprobar red interna, proyecto/volumen exclusivos, APP_ENV=test y ausencia de
puertos publicados antes de pruebas. Configuración privada y descriptor quedan
en `.cache`; no imprimir secretos ni `docker compose config` sin `--quiet`.
En Windows usar ACL privada para el directorio del ensayo. Si hay conflicto de
subred, seleccionar una libre con la opción del generador, sin podar redes ajenas.
Más contexto en [harness](../../ops/docker/test-harness.md).

## Comandos de comprobación

Comandos existentes, a ejecutar **después de implementar** dentro del harness:

```powershell
docker @composeArgs exec -T api npm run lint
docker @composeArgs exec -T api npm run build
docker @composeArgs exec -T api npm run test:unit --workspaces -- --maxWorkers=1 --testTimeout=120000
docker @composeArgs exec -T api npm exec --workspace apps/api -- tsc -p tsconfig.enrollment.json
docker @composeArgs exec -T api npm exec --workspace apps/api -- tsc -p tsconfig.materials.json
docker @composeArgs exec -T api npm run typecheck:enrollment --workspace @academia/web
docker @composeArgs exec -T api npm run typecheck:materials --workspace @academia/web
docker @composeArgs exec -T api npm run typecheck:classes --workspace @academia/web
docker @composeArgs exec -T api npm run typecheck:polish --workspace @academia/web
docker @composeArgs exec -T api npm run typecheck:classes --workspace @academia/api
docker @composeArgs exec -T api npm run probe:generate
docker @composeArgs exec -T api npm run db:generate
docker @composeArgs exec -T api npm run test:integration --workspace @academia/api -- --maxWorkers=1 --testTimeout=120000
docker @composeArgs exec -T api npm run test:crypto-mail
docker @composeArgs --profile tests build browser-tests
```

Ejecutar los 14 grupos E2E y sus configuraciones de
[v00-linux](../../.github/workflows/v00-linux.yml); no reemplazarlos por una
invocación genérica que mezcle fixtures o excluya historias. Añadir el grupo
de pulido sin quitar ninguno de esos grupos. La configuración
`apps/web/playwright.polish.config.ts` ya existe y está incluida en tipos mediante
`tsconfig.polish.json`; los scripts y pasos de CI ya están configurados localmente.
No se ejecutó Actions remoto. El registro local de T047 conserva ejecución,
fallos originales y verificaciones de correcciones; para repetir pulido:

```powershell
# Pulido: rutas públicas y los tres roles, no la aceptación humana/integral:
docker @composeArgs run --rm --no-deps browser-tests npm run test:e2e --workspace @academia/web -- --config playwright.polish.config.ts --workers=1 --retries=0
```

Registrar fallos y corregir sin retirar asserts. No ejecutar reintentos automáticos
para ocultar flakiness. Después del pase necesario, repetir solo por cambios o
riesgos nuevos justificados. Esta guía no acredita ejecución de GitHub Actions.

## Catálogo de validación

| Caso | Preparación/acción | Resultado y trazabilidad |
| --- | --- | --- |
| V006-01 | Alumno con cero, una y más de cinco matrículas/órdenes; estados mixtos y dos titulares | Datos propios, vista parcial/total correcto y destinos; dos GET acotados, sin autopaginación. US1.1–4; FR-001/002/005/015/017; SC-001/002 |
| V006-02 | Alumno abre grupo/clase/materiales desde panel; preparada/LIVE/finalizada y fin de matrícula | Estados reales, sin fecha inventada o acceso vencido; el panel no emite ni conecta chat. US1.5; FR-006/015/019; SC-001/006 |
| V006-03 | Docente actual/ajeno/reasignado, cero/más de cinco grupos, capacidad conocida | Una página, datos actuales y destinos; sin ocupación/padrón/finanzas. US2.1–4; FR-003/005/018; SC-001/002/006 |
| V006-04 | Admin y negativas directas alumno/docente; acceso a listados/acción en conflicto | Cero GET de dominio desde panel admin; destinos reales, total del listado no ingresos, revisión conservada. US3.1–4; FR-004/014/015; SC-001/006 |
| V006-05 | Retener respuesta de panel, cambiar sesión/rol; refresh/logout con éxito y fallo | Retiro/aborto/generación; no datos ni borradores viejos, no GET oculto durante suspensión, recuperación explícita. US4.6; FR-016; SC-006/008 |
| V006-06 | Fallar una sección, total cero real y total mayor que página visible | Error/vacío distintos, sección independiente, reintento manual de GET solamente. US1.3–4, US4.4; FR-005/013; SC-002/006 |
| V006-07 | Navegar/recargar/atrás/adelante durante un comando incierto o conflicto | Ningún POST/PUT extra; intención/revisión/consulta y resultado originales. US4.2/5; FR-009/014/019; SC-006/008 |
| V006-08 | Los 32 patrones, roles permitidos/denegados, nombres largos, 360/768/1280 px y texto 200% | Contenido y acciones presentes; scroll solo local justificado, navegación/retorno/destino activo correctos. US4.1–2; FR-007/008/010; SC-003/004 |
| V006-09 | Teclado, menú compacto, formularios, diálogos de cada familia y avisos | Foco único/visible, sin trampas, retorno útil, labels/errores; chat no roba foco. US4.3–4; FR-011/012; SC-005 |
| V006-10 | Colores renderizados normal/error/foco y texto/controles; recorrido con lector | Contrastes del spec, estructura/anuncios comprensibles; registrar herramienta y modalidad real. FR-010–012; SC-004/005 |
| V006-11 | Regresión de identidad, oferta, matrícula/pagos, materiales, clases/chat/moderación y player simulado | Reglas/permisos/CSRF/replay/tombstones/teardown conservados; sin nuevas rutas o migraciones. US4.5–7; FR-019/020; SC-008 |
| V006-12 | Consentimiento específico y recorrido real de alumno/docente/admin, con ayuda declarada | Resultado por paso/dispositivo/modalidad, sin datos personales; móvil/teclado no observados explícitos. FR-020; SC-007/008 |

Para V006-08 crear una matriz con una fila por patrón y variantes aplicables,
ancho/texto, rol, estado, método y resultado; no aprobar las 32 por una captura
del inicio. Estados transversales de acceso/ruta desconocida también se verifican.
V006-10 y V006-12 distinguen revisión asistida, pruebas programadas y personas.

## Evidencia y cierre futuros

Registrar commit/imagen/hashes de fuentes, configuración saneada, cuentas
ficticias por rol, comandos/suites/resultados y correcciones. No conservar en
informes públicos cuerpos, cookies, fragmentos de identidad, credenciales o IDs
de video. Desactivar trazas/capturas/video para el ensayo humano salvo consentimiento
adicional específico; en automatización con datos ficticios, sanear antes de compartir.

Aceptación final de 006: revisar 20 FR, ocho SC, 20 escenarios y toda la matriz,
con ayuda/modalidades y fallos pendientes explícitos. No aprobar un requisito
por crear su test. Mantener T039/T040/T081/T082/T083/T086 de 005 y las puertas
de 007/D10/D13; video simulado no cierra reproducción real o capacidad.

Al terminar detener solo el proyecto del descriptor y conservar evidencias:

```powershell
docker @composeArgs stop --timeout 10
```

No borrar volúmenes, restaurar sobre BD existente o modificar entornos manuales
como limpieza. La observación humana requiere preparar un acceso temporal separado
cuando haya participantes/consentimiento; esta guía no lo inicia automáticamente.
