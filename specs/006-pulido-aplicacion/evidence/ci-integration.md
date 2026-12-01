# T046 — Integración local del gate

2026-11-26, America/Lima. Base `52ed047`, rama `feat/006-pulido-aplicacion`.

`node ops/specs/check-006-ci.mjs` pasa: compara nombres y comandos completos
del workflow con el commit heredado, conserva exactamente los 14 grupos E2E y
añade el decimoquinto de pulido. No se ejecutaron push ni Actions remotos.

- `playwright.polish.config.ts`: Chromium, 360/768/1280, un worker, cero
  reintentos; incluye todas las suites `polish-*.spec.ts` y hereda `forbidOnly`.
- `tsconfig.polish.json`: configuración, suites y soportes `polish*.ts`, con
  sus imports transitivos. `typecheck:polish` invoca ese proyecto y tiene un
  paso propio en `.github/workflows/v00-linux.yml`.
- Lint web incluye `src`, `tests` y `playwright*.config.ts`; la regla de
  arquitectura sigue activa en fuentes y pruebas. El grupo de unitarias API
  mantiene `tests/architecture`, `tests/contracts` y los módulos de dominio.
- Se conservan lint/build, las comprobaciones de tipos anteriores, integración
  completa API/PG/HTTP/Socket.IO, Argon2/SMTP y los 14 grupos originales.
- Presupuesto del caso funcional completo: 180 segundos, incluidos los grupos
  que heredaban 15 segundos y los que fijaban 30/45. Los casos que declaran un
  presupuesto mayor lo conservan. Unitarias/arquitectura e integración: un worker y 120 segundos
  por caso; workflow: máximo 360 minutos para incorporar la matriz de pulido.
  Son presupuestos de la herramienta. La medición de acceso conserva 20 muestras,
  exige al menos 19 por debajo de 3000 ms y mantiene sus 300 segundos de presupuesto
  total. No se cambian las aserciones funcionales, relojes de dominio o deadlines.

La comprobación estructural no acredita ejecución de esas suites. Los resultados
del gate completo se registran por separado en [automated.md](automated.md), T047.
Los artefactos privados, dependencias y resultados del navegador siguen excluidos
por `.gitignore` y `.dockerignore`; no se publica configuración del laboratorio.
