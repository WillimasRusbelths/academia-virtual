# API REST: OpenAPI y Swagger UI

La [guía de Mercado Pago](mercadopago-sandbox.md) describe el sandbox elegido el
2026-11-30, su demo local y la validación pendiente de pagos simulados. La
[guía de Izipay](izipay-sandbox.md) se conserva como antecedente.

La API NestJS sirve Swagger UI en **`/api/docs/`** y la especificación OpenAPI en
**`/api/openapi.json`**, exclusivamente en entornos `development` y `test`.
Los recursos de Swagger se sirven localmente: no requiere CDN, Postman ni un
validador remoto. La notificación de Mercado Pago usa firma HMAC y una excepción
CSRF limitada a su ruta POST cuando se configura el secreto de webhooks.

El documento versionado [openapi.json](openapi.json) es el entregable que se puede
abrir sin iniciar la base de datos. Describe las 89 operaciones REST de los
controladores actuales: salud, identidad, usuarios, oferta, reservas, órdenes,
matrículas, materiales y clases/chat HTTP. No documenta eventos Socket.IO como REST
ni documenta emisión de video. La integración de pago está restringida a sandbox. Las proyecciones que varían
por rol están identificadas en los esquemas; el permiso se revalida en el servidor.

## Abrir la revisión existente de esta laptop

Iniciar Docker Desktop y ejecutar desde la raíz:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ops/docker/start-openapi-review.ps1
```

El script construye la API con el código/dependencias actuales y reanuda el
descriptor privado de la revisión índigo. Conserva su esquema, cuentas y volúmenes.
No ejecuta migraciones, fixtures, bootstrap ni pruebas contra sus datos. La imagen
nueva tiene un nombre propio; no reemplaza las imágenes históricas del laboratorio.
La primera construcción necesita acceso a npm y a los registros Docker; se usa la
CA local de confianza ya configurada en ese descriptor, sin desactivar TLS.

Abrir **http://localhost:5173/api/docs/**. El código actual del frontend se monta
en esa revisión. Los accesos ficticios están en el archivo local privado
`.cache/classes-7d5d7fa3895f/acceso-revision-006.txt`; no se incluyen en esta guía,
en el documento OpenAPI ni en capturas de la presentación.

Si el entorno manual `academia-local` ocupa 5173, detenerlo con su configuración
documentada en [manual-us1.md](../../ops/local/manual-us1.md), conservando sus datos,
y repetir el inicio de la revisión. No borrar volúmenes para liberar un puerto.

Para reanudar sin cambios de código, añadir `-SkipBuild`. Para detener solo esta
revisión, añadir `-Stop`. Volver a ejecutar sin `-SkipBuild` tras cambios de API.

El descriptor privado no es compartible ni existe en un clon nuevo. Para un entorno
de desarrollo nuevo, seguir [Docker local](../../ops/docker/README.md): construir
la API/web con las dependencias del lockfile y aplicar las migraciones versionadas
al destino de desarrollo explícito. Swagger también se publica mediante el proxy
`/api` del frontend. No reutilizar credenciales o datos privados de esta laptop.

## Demostración al profesor

1. Abrir `/api/docs/` en el puerto **5173**, mostrar los grupos de endpoints y la
   descripción de la autenticación por cookie. No usar el puerto 3000 para probar
   escrituras en el navegador: el servidor exige el Origin configurado de la web.
2. Abrir **Identidad y sesiones → GET /api/v1/me → Try it out → Execute** sin una
   sesión: se espera **401**. Si ya hay sesión, cerrar primero con POST logout y `{}`.
3. Abrir **POST /api/v1/auth/login → Try it out** e introducir una cuenta ficticia
   autorizada. Ejecutar: se espera **200** y perfil en `data`. El navegador guarda
   la cookie HttpOnly automáticamente; no copiarla al botón Authorize ni introducir
   un Bearer token. Ocultar el cuerpo con la contraseña antes de compartir pantalla.
4. Repetir **GET /api/v1/me**: ahora devuelve **200** con el perfil. Mostrar el
   esquema `User`, el cuerpo cerrado del login y las respuestas 400/401/403/429/503.
5. Con alumno, probar **GET /api/v1/academic/courses** con `page=1`, `pageSize=5`.
   Mostrar paginación y respuesta. **GET /api/v1/admin/users** debe devolver **403**
   para ese alumno: la documentación no elimina los permisos del backend.
6. Mostrar un endpoint con `commandId`/`expectedRevision` para explicar idempotencia
   y control de concurrencia, sin ejecutarlo si no se desea modificar datos.
   Mostrar la subida `application/octet-stream` de materiales como contrato binario.
7. Ejecutar **POST /api/v1/auth/logout** con `{}`: **204**, sin cuerpo. Repetir
   `GET /api/v1/me`: **401**. Esto demuestra revocación de la sesión actual.
8. Abrir `/api/openapi.json` o el archivo entregable para mostrar que la documentación
   tiene un formato OpenAPI consumible por herramientas, además de la interfaz visual.

Swagger añade `X-CSRF-Protection: 1` en escrituras; el navegador establece Origin.
Todos los cuerpos JSON se limitan a 16 KiB y rechazan campos ajenos al contrato.
Las rutas de archivos tienen su límite separado de 20 MB. El proxy local también
dirige `/health` a la API para poder probar sus dos comprobaciones desde Swagger.

## Regenerar y verificar el entregable

Con las dependencias instaladas y el cliente Prisma generado:

```powershell
npm.cmd run docs:export --workspace @academia/api
npm.cmd run test:openapi --workspace @academia/api
npm.cmd run lint --workspace @academia/api
```

La exportación usa los controladores reales con dependencias inertes: no necesita
variables secretas, PostgreSQL, correo ni pagos y no inicia workers de producto.
La especificación en vivo usa los controladores de la aplicación real. Las pruebas
comprueban la igualdad de rutas con el catálogo, referencias, autenticación,
transferencia binaria, respuestas sin cuerpo, UI/assets/JSON HTTP y rechazo CSRF.
No sustituyen las pruebas de negocio o la validación de carga del Sprint 2.

Para repetir la comprobación visual en esta laptop con Chrome instalado y la
revisión iniciada: `node ops/docker/verify-openapi.mjs`. Abre un navegador sin
interfaz visible y sin sesiones previas, valida el documento en vivo, ejecuta
`GET /api/v1/me` desde Swagger (401) y comprueba el rechazo de una escritura sin
CSRF (403). Guarda una captura sin credenciales y un resumen en `evidence/`.

Integración basada en la [documentación oficial de NestJS](https://docs.nestjs.com/openapi/introduction)
y su [autenticación de OpenAPI](https://docs.nestjs.com/openapi/security).
