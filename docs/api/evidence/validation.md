# Validación local de OpenAPI/Swagger

2026-11-27, America/Lima. Implementación local; no despliegue público.

| Comprobación | Resultado |
| --- | --- |
| Compilación TypeScript y exportación offline | Aprobadas; 88 operaciones REST |
| ESLint de API | Aprobado |
| ESLint de la configuración Vite modificada | Aprobado |
| Regresión unitaria/arquitectura/contratos de API | 49 archivos, 995/995 casos aprobados; incluye los 8 de OpenAPI |
| Verificación final de contratos OpenAPI tras ajustar documentación | 8/8 aprobados; no sumar a los 995 |
| Validador swagger-parser | OpenAPI válido, incluidas referencias, cuerpos vacíos y respuestas binarias |
| Chrome real contra aplicación local | 88 operaciones renderizadas, sin errores JavaScript |
| PostgreSQL mediante `/health/ready` | HTTP 200 y `status: ok` |
| `GET /api/v1/me` ejecutado desde Swagger, contexto nuevo | HTTP 401, AUTH_REQUIRED |
| `POST /api/v1/auth/logout` ejecutado desde Swagger, sin sesión | HTTP 204; protección CSRF enviada por Swagger |
| Escritura sin protección CSRF | HTTP 403 |
| Paridad de rutas entre JSON versionado y API en vivo | Aprobada |

Regresión reproducible:

```powershell
npm.cmd run test:unit --workspace @academia/api -- --maxWorkers=1 --testTimeout=120000
npm.cmd run docs:export --workspace @academia/api
npm.cmd run test:openapi --workspace @academia/api
npm.cmd run lint --workspace @academia/api
node ops/docker/verify-openapi.mjs
```

El primer ensayo del validador detectó `required: []` en cuerpos vacíos; se corrigió
omitiendo esa propiedad cuando no existen campos obligatorios. La primera regresión
completa tuvo 994 casos aprobados y un timeout del análisis ESLint de arquitectura
a los 15 segundos. La repetición con presupuesto explícito de 120 segundos aprobó
los 995, sin modificar los límites del producto. La comprobación inicial del proxy
de salud recibió HTML de Vite; se recargó su configuración al recrear solo la web,
y la comprobación final obtuvo JSON de PostgreSQL con HTTP 200.

Evidencia automática: [browser-verification.json](browser-verification.json).
Captura sin credenciales: [swagger-ui.png](swagger-ui.png).

El navegador usa un contexto nuevo: no se leyó una sesión existente ni se inició
sesión con cuentas privadas en este ensayo. La demostración de login exitoso,
lectura propia, denegación administrativa y logout con una cuenta ficticia está
descrita en [la guía](../README.md). No se ejecutaron nuevas pruebas de carga,
pagos reales, emisiones de video o aceptación integral del MVP. No se borraron
datos ni se aplicaron migraciones sobre la revisión.
