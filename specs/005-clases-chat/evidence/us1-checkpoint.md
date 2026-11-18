# T027–T029 — gestión de clases verificada con API real

2026-11-18, America/Lima. Rama `feat/005-clases-chat`; código de pruebas
en el commit **local** `d6f0ad31c574a17eb43df4b582a4dca03096f88e`. [Resultados y huellas](t027-t029-results.json).
Avance: **31/86 tareas**, T001–T031. No se ha hecho push.

## Resultado de gestión

Los recorridos automatizados conectan Chromium → Vite del mismo origen → Nest
real → PostgreSQL primario. Cada caso crea un esquema t_classes_fixture aleatorio,
aplica las migraciones como owner y opera con runtime de permisos mínimos.
Se conserva la huella financiera. Cuentas, sesiones y pagos son ficticios; las
reglas de autorización, comandos, dominio, ledger, auditoría y COMMIT son reales.
No hubo que modificar código de aplicación para superar las nuevas pruebas.

| Prueba E2E | Resultado persistido y observable |
| --- | --- |
| CM01 docente y administrador | Preparar, corregir, confirmar inicio/final; cancelar confirmación no escribe; teclado devuelve foco. Cuatro revisiones/eventos/receipts/auditorías y creador original. Preparar no inicia, LIVE no acredita señal. |
| CM02 ajeno, alumno y visitante | API real deniega; interfaz retira formulario o bloquea gestión; sin clase nueva. |
| CM03 revisión obsoleta | Conserva borrador, compara servidor y adopta explícitamente; rechazo sin receipt, luego una corrección nueva. |
| CM04 respuesta perdida después de COMMIT | Se corta artificialmente la respuesta de una petición real ya confirmada. GET commands recupera la misma clase; replay devuelve 200 y no duplica efectos. |
| CM05 petición interrumpida antes de llegar | No hay efectos persistidos; consultar obtiene NOT_CONFIRMED; solo el reintento manual usa idéntico cuerpo y commandId. |
| CM06 pérdida de asignación | La siguiente escritura se deniega; recurso/borrador retirados y datos sin cambios. |
| CM07 cancelación terminal | No ofrece inicio, conserva corrección histórica; API rechaza reabrir y solo persiste CANCELLED. |
| CM08 texto inerte e identidad | HTML permanece literal, no ejecuta script ni crea imagen; grupo/creador/fecha original no cambian y grupo extra en PATCH se rechaza. |

Las nueve variantes E2E se ejecutan tanto a **1280×900** como a **360×800**.
No se usa un servidor manual, un controlador permisivo o respuestas de negocio
simuladas. CM04/CM05 introducen fallos de red de ensayo; no simulan que un servidor
falso haya confirmado. No se requiere una emisión para completar gestión.

## Carreras T028

Nueve casos con conexiones independientes y barreras explícitas. Antes de liberar
al ganador, se comprueba wait_event_type=Lock y que pg_blocking_pids identifica
al titular previsto; una espera temporal por sí sola no acredita concurrencia.

- Dos inicios, ambos órdenes: exactamente una LIVE; perdedor con conflicto, sin
  revisión/evento/receipt/auditoría adicional.
- Edición contra finalización, ambos órdenes: el segundo recibe conflicto de revisión;
  no revierte textos/estado del commit ganador.
- Revocación y reasignación, ambas prioridades: autoridad cambiada primero deniega
  sin efectos; comando confirmado primero conserva una edición y las consultas
  posteriores ya no heredan su autorización. Receipts siguen siendo del actor.
- Fallo controlado en revalidación final: revierte clase, evento, ledger, auditoría
  y la revocación de ensayo dentro de esa misma transacción.

Las operaciones de pérdida de autoridad que deben ganar se programan mediante
transacciones de ensayo con el orden de locks del propietario. La revocación
posterior usa PostgresSessionStore.revoke real. El fallo final es intratransaccional,
no una revocación externa que atraviese locks ya adquiridos. Las barreras viven
únicamente en el test; no se añaden esperas a la aplicación.

## Comprobaciones ejecutadas

- Imagen Chromium construida con el lockfile vigente; sin puertos publicados.
- Lint/build de API y web, tipos completos de clases/soportes/configuración: aprobados.
- **887/887 unitarias API** y **664/664 unitarias web**.
- **9/9 carreras** y **308/308 integraciones seleccionadas**; las nueve carreras
  están incluidas en la selección, no son nueve casos distintos adicionales.
- **6/6 pruebas de privacidad** después de clases en el mismo contenedor.
- Primera pasada E2E: **16/16**. Al añadir CM08, pasada ampliada: **18/18**.
  Cero retries, skips o casos flaky; no se suman ambas pasadas como casos únicos.

Fixture con SecurityEvents real en directorio temporal propio, cierre de API/Vite/
pools y limpieza únicamente del esquema creado. Capturas, video y trazas automáticas
deshabilitados. Informes completos en el directorio privado del harness, excluido
de Git; el resumen versionado contiene conteos, hashes y fuentes del commit local.
Se preparan pasos de tipos y E2E en el workflow; **no se ejecutó GitHub Actions**.

En el [harness aislado](implementation-environment.md), tras generar/compilar API:

```sh
npm run lint --workspace @academia/api
npm run lint --workspace @academia/web
npm run build --workspace @academia/api
npm run build --workspace @academia/web
npm exec --workspace apps/api -- tsc -p tsconfig.classes.json
npm run typecheck:classes --workspace @academia/web
npm run test:unit --workspace @academia/api -- --maxWorkers=2
npm run test:unit --workspace @academia/web -- --maxWorkers=2
npm exec --workspace @academia/api -- vitest run tests/integration/classes-management-races.spec.ts --maxWorkers=2
npm exec --workspace @academia/api -- vitest run tests/integration/classes- tests/integration/materials-authority.spec.ts tests/integration/materials-queries.spec.ts tests/integration/materials-student-queries.spec.ts tests/integration/session-store.spec.ts tests/integration/session-lifecycle.spec.ts tests/compatibility/runtime.spec.ts tests/compatibility/postgres.spec.ts --maxWorkers=2
npm exec --workspace @academia/api -- vitest run tests/integration/secret-redaction.spec.ts --maxWorkers=2
# En la imagen de navegador, mismo origen y datos exclusivos del ensayo:
npm exec --workspace @academia/web -- playwright test --config playwright.classes.config.ts --workers=1 --retries=0 --reporter=json
```

Se ejecutó el equivalente del script test:e2e:classes por fases, para registrar
por separado build y JSON de Playwright. La selección de integración incluye
clases completas y regresión de consultas de materiales, sesión y compatibilidad;
no equivale a toda la integración del repositorio.

## Aceptación y límites

Se acreditan **US1.1, US1.2, US1.3, US1.5 y US1.6**, además de **FR-001–FR-003
y SC-001**, con los casos y fuente anteriores. US1.4 conserva PENDIENTE: el estado
terminal está probado, pero el criterio también exige detener nuevas entregas de
chat/reproducción y esas capacidades todavía no están completas. US1 global
permanece parcial; el resto de FR/SC conserva sus pendientes específicos.

No se acredita YouTube real, moderación, Socket.IO, recuperación, capacidad o costo.
**SC-007 permanece PENDIENTE**: teclado automatizado y emulación móvil son pruebas
técnicas, no observación con consentimiento de docente/alumno reales ni móvil
físico. No se acredita señal, exclusividad externa, corte del enlace o grabación.
Cloudflare sigue fuera del MVP. No cambia 001–004 ni se implementa 006/007.

El trabajo queda en commits locales hasta terminar 005, según la instrucción del
responsable. Siguiente bloque: **T032–T033**, aula mínima del alumno y video
deshabilitado; no requiere contratar infraestructura o emitir video real.
