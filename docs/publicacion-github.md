# Publicación de AcademiaMedix en GitHub

Preparación del 2026-11-30, America/Lima. Esta versión reúne el trabajo local de
interfaz por rol, arquitectura, Swagger, pruebas y Mercado Pago sandbox. La rama
de entrega es `release/academiamedix-sprint2`, basada en `52ed047`; incluye los
75 commits de desarrollo posteriores a `origin/main` y los cambios locales
revisados para esta entrega. La publicación se revisa mediante una solicitud de
cambios; no implica fusionar a `main` ni desplegar en Azure.

## Qué se publica

- Código de API/web y marca AcademiaMedix.
- Especificaciones, contratos, migraciones y documentación de Sprint 2.
- OpenAPI de 89 operaciones y Swagger UI para desarrollo/test.
- Adaptador Mercado Pago Checkout Pro / Orders API limitado a sandbox.
- Pruebas, herramientas de carga y evidencia con sus alcances y resultados.
- Workflow de validación y control de secretos antes de construir.

El pago aprobado del sandbox y la matrícula posterior están verificados. Siguen
pendientes el escenario rechazado, notificaciones externas en staging, la emisión
audiovisual y los objetivos de 2500 concurrentes en matrícula y 500 en clases.
Las pruebas locales de carga no acreditaron esos objetivos. No se habilitan cobros
reales ni se declara terminado el MVP por publicar el repositorio.

## Qué permanece privado

Git ignora entornos reales, claves, `.cache`, accesos locales, configuraciones de
Azure/AWS, bases de datos, respaldos y artefactos generados. Los ejemplos `.env`
contienen campos vacíos o valores ficticios. Las migraciones y fixtures sintéticos
sí forman parte del código; la base de datos de la laptop no se copia a GitHub.

Antes de publicar:

```powershell
node --test ops/release/check-publication.test.mjs
node ops/release/check-publication.mjs --history --report
```

El control revisa archivos nuevos y versionados, compara contra claves privadas
locales cuando están disponibles y analiza los blobs de los commits posteriores
a `origin/main`. Solo informa ubicación/tipo, nunca el valor de la coincidencia.
La revisión automática reduce el riesgo; no constituye una garantía de detectar
cualquier secreto posible. El JSON local del control se guarda en `.cache`.

## Validación y GitHub Actions

La ejecución local del 2026-11-30 aprobó 1011 pruebas de API y 908 de web, sin
fallos ni pendientes. El [informe de cobertura](testing/README.md) separa ese
alcance de las pruebas de integración PostgreSQL y Playwright. La cobertura de
líneas fue 24,86 % API y 68,38 % web; no se inventa un umbral académico.

El workflow `.github/workflows/v00-linux.yml` se activa manualmente y mediante
pull requests a `main`. Conserva compilación, lint, contratos de tipos, pruebas
unitarias/arquitectura, PostgreSQL y 15 grupos E2E. El control de publicación se
ejecuta antes de generar credenciales efímeras. El reporte de cobertura queda
como artefacto de Actions durante siete días.

La ejecución local no se presenta como una ejecución remota aprobada: consultar
el estado y los logs del workflow en la pestaña Actions o en el pull request.
Las pruebas de carga grandes se ejecutan aparte, con datos ficticios y pagos
simulados, contra un ambiente dedicado; no se lanzan por cada cambio.

## Después de publicar

Preparar la configuración para Azure y el dominio, revisar costo/cuotas de la
suscripción estudiantil y validar el despliegue. La versión pública de demostración
puede comenzar con una base nueva y un administrador creado por el procedimiento
privado. La carga utilizará una base separada de la presentación.
GitHub Actions todavía valida el proyecto; el despliegue Azure no está implementado.
