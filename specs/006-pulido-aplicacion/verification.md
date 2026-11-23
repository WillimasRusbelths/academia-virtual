# 006 — Matriz de verificación incremental

2026-11-23. Cada celda debe enlazar evidencia propia. P = pendiente; no se
aprueban familias por asociación con el panel. Métodos: A automatizado, H humano,
L lector real. En este incremento solo /inicio del alumno recibe pulido.

| Ruta | Roles | Estados a verificar | 360 / 768 / 1280 | Texto 200% | Teclado | Lector real |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/login` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/registro` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/verificar-correo` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/establecer-contrasena` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/recuperar` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/restablecer` | Público | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/inicio` | Alumno / docente / admin | Carga, vacío, error local, listo, suspensión de sesión | A alumno / A alumno / A alumno; otros roles P | A alumno | A alumno, disclosure/salto | P |
| `/perfil` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/admin/cuentas` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/admin/cuentas/:id` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/admin/oferta` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/admin/oferta/cursos/:id` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/admin/oferta/grupos/:id` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/oferta` | Alumno / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/oferta/cursos/:id` | Alumno / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/oferta/cursos/:courseId/grupos/:id` | Alumno / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/mis-grupos` | Docente | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/mis-grupos/:id` | Docente | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/reservar` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/mis-ordenes` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/mis-ordenes/:id` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/mis-matriculas` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/mis-matriculas/:id` | Alumno | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/admin/precios` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/admin/compromisos` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/admin/incidencias/:id` | Admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/materiales` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/materiales/grupos/:groupId` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/clases` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/clases/grupos/:groupId` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |
| `/clases/sesiones/:classId` | Alumno / docente / admin | Carga/vacío/error/acceso; conflicto, incertidumbre y confirmación cuando aplique al dominio | P / P / P | P | P | P |

Acceso denegado y ruta desconocida son filas transversales adicionales pendientes
de la revisión global. La política servidor sigue siendo la autoridad.

La trazabilidad completa de 20 FR y ocho SC está en
[evidence/tasks-coverage.json](evidence/tasks-coverage.json), con asociaciones,
no certificación. Las 20 situaciones de aceptación son US1.1–5, US2.1–4,
US3.1–4 y US4.1–7, pendientes de reconciliación individual al cierre.

| Validación | Alcance / referencia | Estado |
| --- | --- | --- |
| V006-01 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-02 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-03 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-04 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-05 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-06 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-07 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-08 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-09 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-10 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-11 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |
| V006-12 | [Guion y FR/SC](quickstart.md#catálogo-de-validación) | P |

Carga/vacío/error son obligatorios para las lecturas de cada familia; conflicto,
incertidumbre y confirmación se verifican en las operaciones ya existentes.
No aplicarlos artificialmente a un enlace estático. La observación humana de
tres roles y lector real requiere sus propios medios; no se sustituye por DOM.

## Checkpoint visual del alumno

[Evidencia](evidence/visual-reference.md): 12 E2E, cuatro casos por ancho,
con lecturas positivas reales, capturas sintéticas y fallos de transporte
controlados diferenciados. V006-01/02/05/06/08/09 tienen cobertura parcial del
panel; ningún V006 global se acepta por estos casos. US1.1–5 conservan su
checkpoint abierto para estados/destinos adicionales y dependencia T012.
Otros roles/pantallas, lector real y observación humana siguen pendientes.
