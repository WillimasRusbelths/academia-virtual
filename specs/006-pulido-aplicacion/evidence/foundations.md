# 006 — Base visual inicial y comprobaciones

2026-11-23. [Entorno](test-environment.md), [base](baseline.md) y
[referencia visual](visual-reference.md). No es todavía el cierre de T012.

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
T040 permanece pendiente; no se anuncia certificación de accesibilidad.
