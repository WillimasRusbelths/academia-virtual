# 006 — Generación de tareas

2026-11-23, America/Lima. Base `105da24`, rama `feat/006-pulido-aplicacion`.
**55 TAREAS PREPARADAS, 0 IMPLEMENTADAS**. Fuente: spec, plan, modelo,
research, contratos y catálogo V006-01–12. Template de tareas resuelto por
setup-tasks desde `.specify/templates/tasks-template.md`.

| Fase | IDs | Cantidad |
| --- | --- | ---: |
| Preparación | T001–T003 | 3 |
| Base compartida | T004–T012 | 9 |
| Alumno US1 | T013–T019 | 7 |
| Docente US2 | T020–T024 | 5 |
| Administrador US3 | T025–T029 | 5 |
| Transversal US4 | T030–T045 | 16 |
| Regresión/observación/cierre | T046–T055 | 10 |

El [índice de asociación](tasks-coverage.json) registra los 20 FR y ocho SC,
tareas/dependencias y hash normalizado de tasks.md. Todas tienen formato de
checkbox/ID/ruta, referencias de requisito y dependencias explícitas; ninguna
asociación depende únicamente de la tarea final T055. Sin ciclos ni IDs ausentes.
Esto no acredita cobertura semántica, implementación o ejecución de pruebas.

Se identifican 12 marcas [P], condicionadas a dependencias y archivos disjuntos;
no son 12 trabajos que deban lanzarse a la vez. Composición/estilos compartidos
y harness se serializan según las notas de la lista.

Las pruebas de comportamiento solicitadas por el spec preceden a la implementación
correspondiente. Al generarlas no se ejecutó lint/build/unitarias/E2E de producto.
T049 prepara observación; T050 exige resultados humanos por rol y T051 lectura
con herramienta real. Falta de medios conserva esas tareas abiertas; T052–T054
pueden informar pendientes y T055 no puede cerrarlos por documentación.

Primer bloque recomendado: T001–T003. Primer incremento técnico validable:
base compartida y panel alumno, seguido por los otros roles y todas las familias.
No aceptar el pulido de las 32 rutas al terminar únicamente Inicio.

No cambian código, dependencias, permisos, consultas o migraciones; 005 conserva
80/86 y sus pendientes. 007/Cloudflare/despliegue/compra no se incorporan.
El análisis cruzado se realiza después en modo de solo lectura y se informa en
la conversación, sin publicar un informe de análisis mediante esa habilidad.
