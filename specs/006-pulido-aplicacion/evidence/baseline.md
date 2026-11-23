# 006 — Base del primer panel

2026-11-23, America/Lima. Base local `5f49c31` anterior a esta implementación.
Checklist de requisitos: 16/16, sin pendientes. Dirección A aprobada por el usuario.

Versiones medidas en la imagen de ensayo: Node v22.23.1, React 19.3.0,
TypeScript 6.0.3, Vite 8.3.1 y Playwright 1.63.0. PostgreSQL 16.14-bookworm.

| Fuente en la base | SHA-256 |
| --- | --- |
| `package-lock.json` | `1c7f5dc86e82ab36d1104853ba4496d0bfa54b01859e492faed5b305440cc2e8` |
| `apps/web/src/app/App.tsx` | `f941c9fc9cac80e7d0905468b497b7c9f20ba8b3e82edf04b1adc39e936cfe57` |
| `apps/web/src/app/router.tsx` | `52739894852a0253ba746bae066779eb14d585236a78387bc79e0a0c4ecfec8c` |
| `apps/web/src/app/enrollment-routes.tsx` | `37bf777d3f5b28052dc9118433fe35ad452cdf04d53bbbc6e20ea97e695ffbed` |
| `apps/web/src/app/materials-routes.tsx` | `b27d53bfffa23fe1f92a6def45f2c274d10585373433025daac5a623b15ce175` |
| `apps/web/src/app/classes-routes.tsx` | `66310872faf2bae2de01a1baddc1ec01ab6ae6cb39fa972aff9791104cf74e83` |
| `apps/web/src/features/enrollment/api.ts` | `e58f67afc1cca96e594b75ebc95c8289ac5b1aeb29773ddcb61881a18b00fcd0` |
| `apps/api/src/modules/enrollment/infrastructure/queries.ts` | `1e2b03526fe25c79a49ecc5996a8a9a6239300aad0a96130f346b8984d97f439` |

Se conservan los 32 patrones, clientes, permisos y consultas existentes. No se
modifican migraciones, dependencias o lockfile. Solo se implementa primero el
panel de alumno y sus componentes compartidos. Docente/admin conservan su inicio.
El marco se monta inicialmente en /inicio del alumno, para evitar duplicar las
navegaciones de pantallas todavía no adaptadas.

Comprobaciones previstas: lint y fronteras, build, tipos de pulido, unitarias web,
E2E con API/PG reales para consultas/destinos/titular/recuperación, capturas
sintéticas 360/768/1280 y ampliación de texto 200%. Fallos/latencia controlados
se distinguen de las lecturas positivas reales. No se acredita toda la matriz.
Las pruebas de 005 son históricas; no cierran nuevas pruebas de 006.

005 conserva T039/T040/T081/T082/T083/T086. Sin emisión real, carga externa,
respaldo externo o validación humana nueva. No se inicia 007 ni producción.
