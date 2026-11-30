import { RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { OpenAPIObject, OperationObject, ParameterObject, ResponseObject } from '@nestjs/swagger';
import type { Environment } from '../infrastructure/config/environment.js';
import { ACCESS_POLICY } from '../modules/authorization/public/session.js';
import { SessionCookie } from './session-cookie.js';
import { endpointDocumentation } from './openapi-catalogue.js';
import { envelope, ref, schemas, uuid } from './openapi-schemas.js';

type DocumentationEnvironment = Pick<Environment, 'appEnv' | 'appOrigin'>;
const writing = new Set(['post', 'put', 'patch', 'delete']);
const errorDescriptions: Record<number, string> = {
  400: 'VALIDATION_ERROR: solicitud inválida o campos desconocidos.',
  401: 'AUTH_REQUIRED: sesión ausente, vencida o revocada. En login: INVALID_CREDENTIALS sin revelar si existe la cuenta.',
  403: 'FORBIDDEN o REQUEST_NOT_ALLOWED: permiso, Origin o protección CSRF no válidos.',
  404: 'NOT_FOUND: recurso inexistente, ajeno o no visible; no se revela cuál caso ocurrió.',
  409: 'Conflicto de negocio, estado, revisión o idempotencia. Revisar error.code antes de reintentar.',
  413: 'VALIDATION_ERROR: se superó el límite de JSON (16 KiB) o del archivo (20 MB).',
  415: 'UNSUPPORTED_MEDIA_TYPE: Content-Type o codificación no admitidos.',
  429: 'RATE_LIMITED o límite de autenticación/admisión. Respetar Retry-After cuando se devuelva.',
  503: 'TEMPORARILY_UNAVAILABLE: dependencia no disponible o resultado incierto. Consultar estado antes de repetir escrituras.',
};

/** Enumerate actual Nest controllers: documentation cannot invent an endpoint. */
export function documentedRoutes(app: INestApplication) {
  const routes: { key: string; operationId: string; policy: unknown; status: number }[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype;
      if (!controller) continue;
      const prefix: string = Reflect.getMetadata(PATH_METADATA, controller) ?? '';
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = controller.prototype[name];
        if (typeof handler !== 'function') continue;
        const method: RequestMethod | undefined = Reflect.getMetadata(METHOD_METADATA, handler);
        if (method === undefined) continue;
        const path: string = Reflect.getMetadata(PATH_METADATA, handler) ?? '';
        const fullPath = `/${[prefix, path].filter(Boolean).join('/')}`.replace(/\/+/g, '/').replace(/\/$/, '').replace(/:([A-Za-z0-9_]+)/g, '{$1}');
        const verb = RequestMethod[method].toLowerCase();
        routes.push({ key: `${verb} ${fullPath}`, operationId: `${controller.name}_${name}`,
          policy: Reflect.getMetadata(ACCESS_POLICY, handler) ?? Reflect.getMetadata(ACCESS_POLICY, controller),
          status: Reflect.getMetadata(HTTP_CODE_METADATA, handler) ?? (verb === 'post' ? 201 : 200) });
      }
    }
  }
  return routes;
}

export function createOpenApiDocument(app: INestApplication, environment: DocumentationEnvironment): OpenAPIObject {
  const config = new DocumentBuilder().setTitle('AcademiaMedix · API REST').setVersion('1.0.0')
    .setDescription('Primera versión funcional local. Para probar desde el navegador, abrir /api/docs en el mismo origen que la web. '
      + 'Iniciar sesión mediante POST /api/v1/auth/login; el navegador conserva la cookie HttpOnly. '
      + 'Las escrituras requieren Origin exacto y X-CSRF-Protection: 1. JSON cerrado de hasta 16 KiB. '
      + 'Los permisos se revalidan en el servidor; conocer un identificador no concede acceso. '
      + 'Pagos y video externos conservan sus limitaciones de integración. Socket.IO no es una API REST.')
    .addServer('/', 'Mismo origen que Swagger UI; recomendado: abrir desde la web')
    .addCookieAuth(new SessionCookie(environment).name, { type: 'apiKey', in: 'cookie' }, 'session')
    .build();
  const document = SwaggerModule.createDocument(app, config, { autoTagControllers: false });
  document.components = { ...document.components, schemas: { ...document.components?.schemas, ...schemas } };
  for (const route of documentedRoutes(app)) {
    const details = endpointDocumentation[route.key];
    if (!details) throw new Error(`Falta documentar la ruta ${route.key}`);
    const [method, path] = route.key.split(' ');
    const publicRoute = route.policy === 'public';
    const isWriting = writing.has(method);
    const providerNotification=path==='/api/v1/enrollment/mercadopago/webhook'&&method==='post';
    const parameters: ParameterObject[] = [...path.matchAll(/\{([^}]+)\}/g)].map(match =>
      ({ name: match[1], in: 'path', required: true, schema: uuid }));
    parameters.push(...details.query ?? []);
    if (isWriting&&!providerNotification) parameters.push({ name: 'X-CSRF-Protection', in: 'header', required: true, schema: { type: 'string', enum: ['1'], default: '1' },
      description: 'Obligatorio junto con Origin del frontend. Swagger lo añade en escrituras. El navegador establece Origin automáticamente.' });
    const responses: Record<string, ResponseObject> = {};
    for (const status of details.statuses ?? [route.status]) {
      const empty = status === 204 || details.binary === 'head';
      responses[status] = { description: status === 204 ? 'Operación completada, sin cuerpo.' : status === 201 ? 'Creación confirmada; replay devuelve 200 cuando se indica.' : 'Resultado autorizado actual.',
        ...(!empty ? { content: details.binary === 'download'
          ? { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } }
          : { 'application/json': { schema: path.startsWith('/health/') ? details.response : envelope(details.response) } } } : {}) };
      if (details.binary === 'download' || details.binary === 'head') responses[status].headers = {
        'Content-Length': { schema: { type: 'integer' }, description: 'Tamaño completo del archivo.' },
        'Content-Disposition': { schema: { type: 'string' }, description: 'attachment con nombre seguro y filename* UTF-8.' },
        'Content-Type': { schema: { type: 'string' }, description: 'MIME real validado del archivo.' },
      };
      if (path.endsWith('/auth/login') || path.endsWith('/auth/logout') || path.endsWith('/password/reset')) responses[status].headers = {
        'Set-Cookie': { schema: { type: 'string' }, description: 'Cookie HttpOnly de sesión; nunca un Bearer token. Logout/reset la eliminan.' },
      };
    }
    const errorStatuses = path.startsWith('/health/') ? (path.endsWith('/ready') ? [503] : [])
      : [400, ...(!publicRoute || path.endsWith('/auth/login') || providerNotification ? [401] : []), 403, ...(parameters.some(p => p.in === 'path') ? [404] : []),
        ...(isWriting ? [409, 413, 415] : []), 429, 503];
    for (const status of errorStatuses) responses[status] = { description: errorDescriptions[status], content: { 'application/json': { schema: ref('Error') } } };
    const operation: OperationObject & { 'x-access-policy': unknown } = {
      operationId: route.operationId, summary: details.summary, tags: [details.tag],
      description: [details.description, providerNotification?'Autenticación técnica mediante firma HMAC; sin cookie de alumno.':publicRoute ? 'Acceso público; las escrituras siguen exigiendo procedencia y CSRF.'
        : `Requiere sesión y permiso vigente: ${JSON.stringify(route.policy)}. Autorización adicional por recurso.`,
      details.binary ? '' : 'No enviar parámetros de consulta o campos JSON que no estén documentados.'].filter(Boolean).join('\n\n'),
      security: publicRoute ? [] : [{ session: [] }], parameters, responses, 'x-access-policy': route.policy,
      ...(details.body ? { requestBody: { required: true, content: { [details.binary === 'upload' ? 'application/octet-stream' : 'application/json']: { schema: details.body } } } } : {}),
    };
    document.paths[path] ??= {};
    Object.assign(document.paths[path], { [method]: operation });
  }
  document.tags = [...new Set(Object.values(endpointDocumentation).map(item => item.tag))].map(name => ({ name }));
  return document;
}

/** Docs are local tooling; no CORS, authentication or CSRF exceptions are added. */
export function configureOpenApi(app: NestExpressApplication, environment: DocumentationEnvironment): void {
  if (environment.appEnv !== 'development' && environment.appEnv !== 'test') return;
  const document = createOpenApiDocument(app, environment);
  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: '/api/openapi.json', raw: ['json'], customSiteTitle: 'AcademiaMedix · Swagger UI',
    swaggerOptions: { validatorUrl: null, persistAuthorization: false, withCredentials: true, displayRequestDuration: true,
      requestInterceptor: (request: { method: string; headers: Record<string, string> }) => {
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method.toUpperCase())) request.headers['X-CSRF-Protection'] = '1';
        return request;
      } },
  });
}
