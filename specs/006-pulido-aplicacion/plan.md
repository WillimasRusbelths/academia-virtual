# Plan técnico: pulido de la aplicación — 006

**Branch**: `feat/006-pulido-aplicacion` | **Date**: 2026-11-23, America/Lima.
**Spec**: [spec.md](spec.md). Base documental `e2b5840`; producto heredado de `172acc1`.

**Estado**: fases 0/1 de planificación completas y [57 tareas generadas](tasks.md),
57 completadas. Dirección A — Índigo editorial adoptada en el contrato UI.
Primera referencia de alumno y componentes compartidos implementada y probada:
[evidencia del incremento visual](evidence/visual-reference.md).
Checklist de especificación 16/16. El análisis previo se informa en su revisión.
El checkpoint visual heredado no acredita por sí solo las otras pantallas.
La [continuación de `52ed047`](evidence/session-coverage.md) extiende el marco y
las familias a todos los roles; su aceptación depende de la matriz y las pruebas.
T038 acredita [82/82 casos de estados/recuperación](evidence/recovery-checkpoint.md);
T040 acredita [contraste renderizado y 61/61 casos](evidence/contrast.md).
T042 acredita [estructura programática y 43/43 casos](evidence/accessibility.md)
el 2026-11-24. T043–T045 acreditan [carreras y checkpoint US4](evidence/us4-checkpoint.md),
203/203 casos el 2026-11-25. T046 acredita la integración local de CI;
T047/T048 acreditan [regresión y paridad](evidence/automated.md): 808 E2E,
1.892 unitarias y 138 comparaciones sin discrepancias. La integración inicial
salió con código 1; los dos archivos afectados pasaron su verificación completa
tras las correcciones documentadas. El código de salida inicial no se reescribe.
T049 prepara el [protocolo y registro por rol](evidence/human-acceptance.md);
T050/T051 completas por [validación comunicada](evidence/t050-t051-results.json)
de P06-01 con consentimiento para tres roles, guía previa, NVDA y confirmación
final con teclado; detalle individual de anuncios no recogido. Móvil físico,
zoom humano y variantes sin relato conservan sus límites. T052 reconcilia la
matriz y T053 sincroniza documentos; T054/T055 completan la [aceptación local de 006](evidence/final-acceptance.md).
005 permanece sin aceptación integral, YouTube real aplazado, 007 separado y
Cloudflare fuera; sin capacidad/costo/SLA demostrados.

## Summary

Organizar paneles por rol y pulir las 32 rutas inventariadas, con sus variantes
por rol/estado, sin cambiar reglas ni permisos de 001–005. React/CSS y clientes
existentes; composición en `app`, presentación reutilizable en `shared/ui`,
panel aislado en una feature nueva. No hay endpoints, consultas agregadas,
migraciones, dependencias ni servicios nuevos previstos.

Alumno: vista parcial de matrículas y órdenes, acciones/enlaces propios.
Docente: vista parcial de grupos asignados y acceso a materiales/clases.
Admin: accesos a cuentas, oferta, precios, compromisos/incidencias, materiales
y clases; sin solicitudes automáticas para fabricar indicadores globales.
Mantener las páginas de listado/detalle como destinos completos y autorizados.

[Investigación y decisiones](research.md), [modelo de vistas](data-model.md),
[contrato UI](contracts/ui.md), [composición y lecturas](contracts/integration.md)
y [validación](quickstart.md). La revisión previa está en
[panel-review](evidence/panel-review.md). El flujo siguiente es analizar
consistencia de las tareas antes de implementar.

## Technical Context

**Language/Version**: TypeScript 6.0.3, Node 22.23.1 y npm 10.9.8 existentes.
**Primary Dependencies**: React 19.3.0, Vite 8.3.1, Socket.IO client 4.8.4;
versiones del lockfile actual. CSS existente y elementos HTML semánticos.
Sin librería de componentes, router, estado o iconos nueva.
**Storage**: sin esquema nuevo; datos de PostgreSQL 16 mediante contratos
existentes. Estado de panel/navegación únicamente en memoria del alcance actual,
sin localStorage, persistencia de borradores o caché entre cuentas.
**Testing**: Vitest 5.0.2, lint de fronteras, Playwright 1.63.0 con API/PG reales
y fixtures aisladas; revisión de contraste/teclado/lectura asistida y observación
humana específicas. Dobles solo para fallos/respuestas tardías controladas y video.
**Target Platform**: navegador escritorio y móvil; 360/768/1280 px, texto 200%.
Desarrollo Windows y pruebas Linux/Compose. Emulación no acredita móvil físico.
**Project Type**: web/API existentes en monorepo modular; cambio principalmente web.
**Performance Goals**: lecturas acotadas: dos páginas para panel alumno, una para
docente, cero consultas de dominio en panel admin. Sin recorrer páginas/grupos,
polling de panel, sockets o iframe desde el inicio. No se fija un SLO de carga nuevo.
**Constraints**: sin consultas nuevas Q006-01/Q006-02, permisos, cambios de negocio
o migraciones; conservar generación/cancelación de sesión, CSRF, idempotencia y
desmontaje de chat/player. S/300 total; sin compra, push o producción en esta fase.
**Scale/Scope**: cuatro historias, 20 escenarios, 20 FR, ocho SC y 32 patrones de
ruta. 15.000 cuentas/2.500 concurrentes siguen sin demostrar; 007/D10 los validará.

## Constitution Check

Evaluación antes de investigar y repetida después de los contratos:

| Principio | Decisión de diseño | Pre / post |
| --- | --- | --- |
| I. Incrementos | Spec revisado → plan → tareas/análisis → implementación/pruebas | Compatible / compatible; no saltar etapas |
| II. Autorización | Sin permisos/rutas de negocio nuevas; reutilizar decisiones de servidor y probar negativas directas | Compatible / compatible |
| III–VI. Finanzas/cupos/pagos | Panel no calcula precios, confirma pagos, modifica vigencias ni reintenta escrituras; reglas existentes intactas | Compatible / compatible |
| VII. Pruebas de pagos | Fixtures/pasarela simuladas para regresión; sin cobros ni aceptación externa implícita | Compatible / compatible |
| VIII. Video | Preservar aviso YouTube, CSP y teardown; ensayo real 005 aplazado y pendiente, Cloudflare fuera del MVP | Compatible con pulido / puerta externa sin resolver |
| IX. Entornos | Harness nuevo aislado, datos sintéticos y secretos privados; consentimiento propio de 006 | Compatible / ejecución futura |
| X. Recuperación | No migraciones nuevas; regresión de pérdida de sesión y flujos; D13 antes de apertura persistente/pública | Compatible con alcance local / D13 pendiente |
| XI. Capacidad | Presupuesto de lecturas del panel, sin extrapolar a concurrencia/costo | Compatible / D10 pendiente |
| Arquitectura | `app` compone, feature solo importa su código/shared; sin imports laterales ni nuevas infraestructuras | Compatible / compatible |

No se identifican violaciones que necesiten excepción. Compatibilidad del diseño
no equivale a evidencia de cumplimiento del producto; video/D10/D13 y revisión
académica si afecta criterios mantienen sus puertas y responsables.

## Project Structure

### Documentation (this feature)

```text
specs/006-pulido-aplicacion/
  spec.md
  plan.md
  research.md
  data-model.md
  contracts/{ui,integration}.md
  quickstart.md
  checklists/requirements.md
  evidence/{panel-review.md,specification-review.json,planning-review.md}
```

`tasks.md` ya organiza el trabajo; su generación no acredita implementación.

### Source Code (repository root)

Rutas propuestas de implementación, todavía sin crear:

```text
apps/web/src/app/
  app-frame.tsx                # composición de navegación/sesión
  navigation.ts                # destinos y coincidencia exacta por segmento
  dashboard-sources.ts         # adaptadores de lectura a vistas del panel
apps/web/src/features/dashboard/
  dashboard.tsx                # panel por rol, sin importar otras features
  dashboard-state.ts           # estados/alcance/generación
  types.ts                     # proyecciones y puertos de solo lectura
  student-panel.tsx
  teacher-panel.tsx
  admin-panel.tsx
apps/web/src/shared/ui/
  app-layout.tsx               # presentación del marco, sin sesión ni negocio
  page.tsx                     # main/título/región de contenido reutilizable
  tokens.css                   # colores/espacios/tipografía/foco
apps/web/tests/e2e/
  polish-panels.spec.ts
  polish-navigation.spec.ts
  polish-accessibility.spec.ts
  polish-harness.spec.ts
  polish-recovery.spec.ts
apps/web/tests/support/
  polish-fixture.ts
  polish-pages.ts
  polish-accessibility.ts
apps/web/playwright.polish.config.ts
apps/web/tsconfig.polish.json
```

Archivos existentes a adaptar: `App.tsx`, `router.tsx`, `home-page.tsx`, layouts
de oferta/matrícula, materiales y clases, CSS por feature y pantallas de identidad/
administración. Los 32 patrones y estados transversales de
[panel-review](evidence/panel-review.md) son la lista de cobertura; no limitarse
a inicio. `shared/ui/layout.css` seguirá como entrada que consume los tokens.

La composición protegida deberá suspender contenido durante `session.loading`
o un error de sesión sin resolver aunque `user` siga presente. No basta con el
comportamiento actual de `ProtectedRoute` que solo comprueba presencia/rol:
integrar esa suspensión en `app`/protección y verificarla antes de montar paneles.
Las páginas públicas de identidad conservan su flujo independiente.

**Structure Decision**: sesión, clientes de dominio y política de navegación
quedan en `app`; la nueva feature recibe proyecciones/puertos mínimos. El marco
no contiene otro `main` alrededor de los ya existentes. Migrar cada layout a
una única región principal y un título de página con foco controlado. No mover
negocio a `shared` para eludir las fronteras de importación.

## Phase 0 — Decisiones resueltas

[research.md](research.md) registra fuentes locales, alternativas y justificación.
Se mantienen la pila y dependencias del lockfile: no hay selección externa nueva
que necesite investigación de proveedores. Revisión directa de sesión, rutas,
clientes, CSS, controles y harness; no hay incógnitas bloqueantes.

## Phase 1 — Diseño y entrega incremental prevista

1. Preparar tokens, marco/página y contrato de navegación/foco; pruebas de sus
   comportamientos y fronteras. Mantener el router y los destinos existentes.
2. Componer lecturas autorizadas y panel alumno. Leer una página de matrículas
   y otra de órdenes; proyectar a datos mínimos sin inventar estado/fecha/cifras.
3. Panel docente con una página de grupos; panel admin con accesos operativos.
   Pruebas de cada rol, vacío/error y acceso perdido que corresponda.
4. Aplicar el marco y los estilos por familias: identidad/cuentas, oferta/grupos,
   matrícula/administración, materiales, clases/chat/moderación/player. Preservar
   controladores/intenciones. Cada adaptación incluye sus recorridos y estados.
5. Verificar matriz completa de rutas/roles/tamaños/teclado/texto, respuestas
   tardías, errores y recuperación; regresión 001–005 y configuración CI futura
   sin eliminar grupos de pruebas. Preparar/ejecutar observación consentida de 006.
6. Registrar aceptación de 006 por requisito/escenario/familia, con modalidades
   no observadas y pendientes externos. No cerrar 005/007 por esta entrega.

Estos pasos son diseño de secuencia, no tareas completadas o IDs ejecutables.
Las dependencias por archivo y las pruebas concretas figuran en [tasks.md](tasks.md).

## Estrategia de verificación

Priorizar pruebas de comportamiento: render por rol, número/alcance de lecturas,
cancelación y descarte de generaciones antiguas, recuperación de estados y
denegación. Reutilizar fixtures de dominio, sin un servidor paralelo permisivo.
No convertir una captura o snapshot del marcado en prueba de autorización.

La matriz de validación y los comandos están en [quickstart](quickstart.md).
El registro futuro debe identificar commit, harness/configuración saneada,
suite/muestras aprobadas/fallidas/omitidas, modalidades y comparación de reglas.
No repetir suites de producto en esta fase puramente documental.

## Complexity Tracking

Sin excepción constitucional ni complejidad adicional aprobada. Consultas
agregadas, agenda futura, padrón/ocupación docente y nuevas finanzas siguen fuera.
