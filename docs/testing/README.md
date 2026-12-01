# Cobertura de pruebas — Sprint 2

Medición local del 2026-11-30, America/Lima. **Vitest 5.0.2 + V8 5.0.2**.
Se usa la herramienta ya adoptada por el proyecto; no se requiere Jest.

## Resultado medido

| Componente | Pruebas aprobadas | Archivos fuente | Sentencias | Ramas | Funciones | Líneas |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Backend/API | 1011/1011 | 245 | 23,09 % | 24,73 % | 20,10 % | 24,86 % |
| Frontend/web | 908/908 | 87 | 60,04 % | 64,71 % | 51,79 % | 68,38 % |

Son **1919 pruebas aprobadas**, sin casos fallidos o pendientes en esta ejecución.
Los numeradores, denominadores,
resultados por área, archivos menos cubiertos y huellas SHA-256 están en
[coverage-results.json](coverage-results.json). Los porcentajes globales se calculan
sumando contadores; no promediando los porcentajes de ambos componentes.

## Alcance y lectura del resultado

Se incluyen **todos los archivos TypeScript/TSX de `src`**, también los no ejecutados.
Solo se excluyen pruebas y declaraciones `.d.ts`. Los estilos CSS, archivos
generados de Prisma y dependencias están fuera de ese alcance. No se ocultan
controladores, infraestructura, CLI o puntos de arranque para elevar el porcentaje.

- API: suites unitarias de los módulos, arquitectura y contratos; **no** las suites
  de integración con PostgreSQL, recuperación o compatibilidad que se ejecutan aparte.
- Web: suites Vitest en `src`; **no** Playwright ni instrumentación de cobertura
  durante recorridos del navegador.

Por ello **24,86 % no representa toda la cobertura de las pruebas existentes del
backend**: es el resultado de estas suites sobre todo su código. En particular,
las reglas del dominio alcanzan **89,84 % de líneas**; aplicación **24,21 %**,
entradas HTTP **17,04 %** e infraestructura común **10,42 %**.
Una ruta con 0 % en este reporte puede tener pruebas de integración ejecutadas
por otra suite; este reporte no contabiliza su ejecución.

En frontend, reservas/matrícula tienen **92,13 %** de líneas y clases **78,79 %**.
Autenticación tiene **3,05 %**, administración de usuarios **15,78 %** y oferta
académica **35,87 %** en estas suites. Son prioridades para revisar junto con sus
E2E existentes, no una afirmación de que las funcionalidades estén ausentes.

No hay un mínimo de cobertura acordado en la consigna proporcionada. El reporte
acredita medición y permite identificar brechas; no garantiza ausencia de defectos,
aceptación integral del MVP ni capacidad concurrente.

## Generar y abrir

Desde la raíz, con las dependencias y los clientes Prisma ya generados:

```powershell
npm.cmd run test:coverage
npm.cmd run coverage:serve
```

El primer comando ejecuta ambas suites y solo genera el resumen consolidado si
ambas aprueban. No conecta con las bases de datos manuales, no ejecuta migraciones,
no inicia trabajadores de producto y no cambia cuentas o pagos.

Abrir **http://localhost:4174**. El visor escucha solo en la laptop y ofrece:

- [Backend](http://localhost:4174/api/index.html).
- [Frontend](http://localhost:4174/web/index.html).

Dejar esa terminal abierta mientras se usa el visor; `Ctrl+C` lo detiene. Los HTML
también se pueden abrir directamente desde `apps/api/coverage/index.html` y
`apps/web/coverage/index.html`. Cada carpeta es autocontenida y se puede compartir
completa. Los archivos generados permanecen ignorados por Git; este resumen y la
configuración sí se versionan. Cada ejecución reemplaza el reporte local anterior.

Formatos generados en cada carpeta `coverage/`: HTML, `lcov.info`,
`coverage-summary.json` y `test-results.json`. `npm.cmd run coverage:summary`
recalcula el resumen desde los resultados existentes sin volver a ejecutar pruebas.
La revisión Git puede faltar en una imagen sin `.git`; las huellas del código
fuente medido se conservan igualmente.

## Mostrar al profesor

1. Abrir el visor y explicar qué suites se ejecutaron y qué código se contó.
2. Abrir el backend: señalar líneas, ramas y funciones. Mostrar el total de 1011
   pruebas en el resumen y aclarar que las integraciones se miden por separado.
3. En la tabla buscar `src/modules/enrollment/domain` o cualquier carpeta de
   dominio. Abrir un archivo para mostrar las líneas ejecutadas y las pendientes.
4. Mostrar un archivo de infraestructura sin cobertura en estas suites y explicar
   la limitación, conservándolo en el denominador.
5. Abrir frontend y mostrar sus métricas. Ordenar la tabla por cobertura y abrir
   un archivo para identificar qué condiciones o funciones faltan por ejecutar.
6. Entregar las carpetas HTML junto con el resumen; conservar también LCOV si se
   desea procesar la cobertura con otra herramienta.

## CI configurado

El workflow [Validación automática](../../.github/workflows/v00-linux.yml)
se ejecuta en pushes y PR a `main`, y también de forma manual. Muestra estos
resultados por separado:

- **Calidad del código:** lint, compilación y contratos de tipos de API/web.
- **Pruebas unitarias:** suites de API/web, arquitectura y contratos, con cobertura.
- **Pruebas de integración:** API/PostgreSQL, Argon2 y SMTP.
- **E2E:** los 17 trabajos existentes, que cubren 15 familias funcionales.

Los tres primeros son trabajos independientes, no una matriz de categorias. Cada
uno prepara su propio runner, claves, PostgreSQL y correo temporal; no comparten datos.
Un fallo no cancela los otros grupos y todos cuentan para el resultado del workflow.
El despliegue Azure sigue exigiendo el éxito del workflow completo.

El trabajo de unitarias copia ambos reportes desde el contenedor y los guarda como
artefacto `cobertura-vitest-<run>-<intento>` por siete días. Para mostrarlos, abrir
la ejecución en Actions, seleccionar ese trabajo y descargar el artefacto.

Los workflows manuales **Mercado Pago sandbox** y **Carga con k6** tienen sus propios
resultados. No se ejecutan con cada cambio. La [guía de Actions](github-actions.md)
explica su jerarquía, ejecución, configuración y límites. La medición de capacidad
contra Azure sigue requiriendo un entorno dedicado y un generador externo.

Siguiente ampliación recomendada: instrumentar las suites de integración en su
entorno aislado y combinar sus contadores con las unitarias antes de decidir
qué pruebas adicionales escribir. No usar la base manual para esa ampliación.

Referencias de configuración: [cobertura en Vitest](https://vitest.dev/guide/coverage.html)
y [artefactos de GitHub Actions](https://github.com/actions/upload-artifact).
