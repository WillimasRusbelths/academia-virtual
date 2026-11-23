# 006 — Guía de ejecución y validación futura

2026-11-23. **EJECUCIÓN PARCIAL: primer panel visual de alumno**; el protocolo
completo de 006 continúa pendiente. [Resultado y límites](evidence/visual-reference.md).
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
docker @composeArgs exec -T api npm run test:unit
docker @composeArgs exec -T api npm run typecheck:enrollment --workspace @academia/web
docker @composeArgs exec -T api npm run typecheck:materials --workspace @academia/web
docker @composeArgs exec -T api npm run typecheck:classes --workspace @academia/web
docker @composeArgs exec -T api npm run typecheck:classes --workspace @academia/api
docker @composeArgs exec -T api npm run probe:generate
docker @composeArgs exec -T api npm run db:generate
docker @composeArgs exec -T api npm run test:integration --workspace @academia/api -- --maxWorkers=1
docker @composeArgs exec -T api npm run test:crypto-mail
docker @composeArgs --profile tests build browser-tests
```

Ejecutar los 14 grupos E2E y sus configuraciones de
[v00-linux](../../.github/workflows/v00-linux.yml); no reemplazarlos por una
invocación genérica que mezcle fixtures o excluya historias. Añadir el grupo
de pulido sin quitar ninguno de esos grupos. La configuración
`apps/web/playwright.polish.config.ts` ya existe y está incluida en tipos mediante
`tsconfig.polish.json`; su integración completa con CI sigue pendiente:

```powershell
# Panel actual: pruebas acotadas del alumno, no la aceptación completa:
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
