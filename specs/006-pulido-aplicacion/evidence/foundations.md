# 006 — Base visual inicial y comprobaciones

## Continuación de `52ed047` — cierre de T005/T010/T011/T012

2026-11-23, America/Lima. [Registro actual](session-coverage.md).
Lint y build del monorepo aprobados; tipos de matrícula/materiales/clases/pulido
aprobados; último pase de unitarias web **905/905** en 61 archivos (incluidos
navegación por rol, guardia, adaptadores, estados y pago pendiente). El pase
anterior de 904 se conserva como historial y no se suma.

`polish-harness.spec.ts`: login/me/lectura positivos reales, más de cinco
matrículas y órdenes y fingerprint financiero antes/después. Configuración
360/768/1280, retries/traces/video/capturas privadas automáticas apagados; capturas
sintéticas solo opt-in. API y PG reales con schema aislado por prueba.

`protected-route.test.tsx` cubre suspensión con usuario aún presente y rechazo
por rol. `polish-session.spec.ts` comprueba el proveedor real: /me retenido,
fallo, cero GET de dominio durante suspensión, recuperación explícita y respuesta
vieja después de iniciar otra cuenta. `polish-panels.spec.ts` comprueba logout
fallido sin datos/lecturas protegidos y recuperación manual. Los 16 casos de
pulido móvil (incluidos los anteriores) aprobaron; el panel conserva además
sus 12 casos positivos/fallos/teclado originales en los tres anchos.

El método de T005 pasa de un unitario del proveedor con hooks simulados a casos
de navegador con el proveedor y API reales; mantiene todos los comportamientos
exigidos. AppFrame ya se compone en todos los destinos/roles. La base aprobada
no sustituye los checkpoints completos de US1–US4, contraste integral o humanos.

## Registro histórico de la primera referencia

2026-11-23. [Entorno](test-environment.md), [base](baseline.md) y
[referencia visual](visual-reference.md). El registro inicial no cerraba T012;
la continuación documentada abajo sí completa la base, sin aceptar historias completas.

Ejecutado en la imagen local con fuentes actuales montadas en solo lectura:

```text
npm run probe:migrate
npm run probe:check
npm run db:generate
npm run build --workspace @academia/api
npm run lint --workspace @academia/web
npm run build --workspace @academia/web
cd apps/web
npx tsc -p tsconfig.polish.json
npx vitest run src --maxWorkers=2 --reporter=json
npx playwright test --config playwright.polish.config.ts --workers=1 --retries=0
```

Todos aprobados: 900 unitarias web y 12 E2E de pulido en la última pasada.
El error inicial de fixture por historial inmutable y el overflow al 200% se
corrigieron y se repitieron los casos; no se contabilizan como aprobados.

Pruebas unitarias nuevas: navegación por segmento/rol, main único/disclosure,
protección durante sesión loading/error, cotas de página y proyecciones, estados
independientes, abortos y respuestas tardías, datos históricos y estados visuales.
E2E aporta el comportamiento de teclado y sesión real que no prueba SSR.

Regresión selectiva: identidad **21/21**, perfil **8/8**, entrada/salida de clases
**4/4** (CS01/CS06 en escritorio y móvil). Pasada adicional de Tab/salto/menú:
**3/3**, superpuesta a la suite de pulido; no se suma como cobertura nueva.
Las pruebas previas se adaptan para abrir
explícitamente el nuevo menú móvil, conservando sus assertions de autorización.
No se modifica ninguna regla o dato de negocio para satisfacer un selector.

Pendiente antes de aceptar T005/T010–T019/T012: ampliar comprobaciones de
SessionProvider y harness (incluido archivo de suite de harness previsto), cubrir
todos los destinos/estados de US1 y consolidar su checkpoint. No es regresión
completa de las 32 rutas ni cierre de todos los casos V006-01–12.

Contraste muestreado en estilos computados del panel persistente, 1280 px:

| Muestra renderizada | Ratio |
| --- | --- |
| Texto secundario y vista parcial / fondo | 5,46:1 |
| Título de sección / fondo | 16,40:1 |
| Nombre de matrícula / blanco | 17,82:1 |
| Estado de matrícula vigente | 7,57:1 |
| Texto del botón principal | 7,51:1 |
| Texto de navegación activa | 6,18:1 |
| Cerrar sesión / lateral | 11,38:1 |

Muestra normal, no totalidad de estados/gradientes/foco/controles del spec.
Este muestreo dejó T040 pendiente. El [pase posterior de contraste](contrast.md)
completa esa tarea con medición renderizada; no anuncia certificación de accesibilidad.
