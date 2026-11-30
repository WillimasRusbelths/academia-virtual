import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import SwaggerParser from '@apidevtools/swagger-parser';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import type { OpenAPIObject, OperationObject, ParameterObject } from '@nestjs/swagger';
import { createDocumentationApplication } from '../../src/cli/openapi-application.js';
import { configureOpenApi, createOpenApiDocument, documentedRoutes } from '../../src/http/openapi.js';
import { endpointDocumentation } from '../../src/http/openapi-catalogue.js';
import { configureTransport } from '../../src/http/transport.js';

const environment = { appEnv: 'test' as const, appOrigin: 'http://localhost:5173', trustedProxy: false as const };
let app: NestExpressApplication, document: OpenAPIObject, origin: string;
beforeAll(async () => {
  app = await createDocumentationApplication();
  configureTransport(app, environment);
  document = createOpenApiDocument(app, environment);
  configureOpenApi(app, environment);
  await app.listen(0, '127.0.0.1');
  origin = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
}, 30000);
afterAll(async () => { app?.getHttpServer().closeAllConnections(); await app?.close(); }, 30000);

function operation(path: string, method = 'get') {
  return (document.paths[path] as Record<string, OperationObject>)[method];
}
describe('OpenAPI sobre controladores reales', () => {
  test('cumple la especificación OpenAPI validada por swagger-parser', async () => {
    await expect(SwaggerParser.validate(structuredClone(document))).resolves.toBeDefined();
  });
  test('incluye exactamente todas las rutas REST, sin rutas inventadas ni catálogo obsoleto', () => {
    const actual = documentedRoutes(app).map(route => route.key).sort();
    const exported = Object.entries(document.paths).flatMap(([path, item]) => Object.keys(item ?? {}).map(method => `${method} ${path}`)).sort();
    expect(exported).toEqual(actual);
    expect(Object.keys(endpointDocumentation).sort()).toEqual(actual);
    expect(actual.length).toBeGreaterThan(80);
    const ids = actual.map(key => { const [method, path] = key.split(' '); return operation(path, method).operationId; });
    expect(new Set(ids).size).toBe(ids.length);
  });
  test('todas las referencias apuntan a esquemas definidos y cada parámetro de ruta es obligatorio', () => {
    function visit(value: unknown) {
      if (!value || typeof value !== 'object') return;
      if ('$ref' in value) {
        const reference = String(value.$ref);
        expect(reference).toMatch(/^#\/components\/schemas\//);
        expect(document.components?.schemas).toHaveProperty(reference.split('/').at(-1)!);
      }
      for (const child of Object.values(value)) visit(child);
    }
    visit(document);
    for (const [path, item] of Object.entries(document.paths)) {
      for (const entry of Object.values(item ?? {}) as OperationObject[]) {
        const parameters = entry.parameters as ParameterObject[];
        for (const match of path.matchAll(/\{([^}]+)\}/g)) expect(parameters).toContainEqual(expect.objectContaining({ name: match[1], in: 'path', required: true }));
      }
    }
  });
  test('documenta cookie real, login público, perfil protegido y errores de credenciales', () => {
    expect(document.components?.securitySchemes?.session).toMatchObject({ type: 'apiKey', in: 'cookie', name: 'av_session_dev' });
    expect(operation('/api/v1/auth/login', 'post').security).toEqual([]);
    expect(operation('/api/v1/me').security).toEqual([{ session: [] }]);
    expect(operation('/api/v1/auth/login', 'post').responses).toHaveProperty('401');
    expect(operation('/api/v1/auth/login', 'post').requestBody).toMatchObject({ content: { 'application/json': { schema: { required: ['email', 'password'], additionalProperties: false } } } });
  });
  test('mantiene respuestas vacías, replay y transferencia binaria', () => {
    expect(operation('/api/v1/auth/logout', 'post').responses['204']).not.toHaveProperty('content');
    expect(operation('/api/v1/materials/uploads/{uploadId}/content', 'put').requestBody).toMatchObject({ content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } });
    expect(operation('/api/v1/classes/groups/{groupId}/sessions', 'post').responses).toHaveProperty('200');
    expect(operation('/api/v1/classes/groups/{groupId}/sessions', 'post').responses).toHaveProperty('201');
    expect(operation('/api/v1/materials/items/{materialId}/content', 'head').responses['200']).not.toHaveProperty('content');
  });
});
describe('Swagger UI y transporte HTTP', () => {
  test('sirve UI, assets locales y JSON sin consultar PostgreSQL', async () => {
    const ui = await fetch(`${origin}/api/docs/`);
    expect(ui.status).toBe(200);
    expect(await ui.text()).toContain('swagger-ui');
    const asset = await fetch(`${origin}/api/docs/swagger-ui-bundle.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('content-type')).toContain('javascript');
    const json = await fetch(`${origin}/api/openapi.json`);
    expect(json.status).toBe(200);
    expect(json.headers.get('cache-control')).toBe('no-store');
    expect((await json.json()).paths).toHaveProperty('/api/v1/me');
    const init = await (await fetch(`${origin}/api/docs/swagger-ui-init.js`)).text();
    expect(init).toContain('X-CSRF-Protection');
    expect(init).toContain('withCredentials');
  });
  test('mantiene el rechazo CSRF y de origen en escrituras de negocio', async () => {
    const rejected = await fetch(`${origin}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    expect(rejected.status).toBe(403);
    expect((await rejected.json()).error.code).toBe('REQUEST_NOT_ALLOWED');
    const crossOrigin = await fetch(`${origin}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://otro.example', 'X-CSRF-Protection': '1' }, body: '{}' });
    expect(crossOrigin.status).toBe(403);
  });
  test('no expone documentación en producción', async () => {
    const production = await createDocumentationApplication();
    try {
      configureOpenApi(production, { appEnv: 'production', appOrigin: 'https://academia.example' });
      await production.listen(0, '127.0.0.1');
      const port = (production.getHttpServer().address() as AddressInfo).port;
      expect((await fetch(`http://127.0.0.1:${port}/api/openapi.json`)).status).toBe(404);
      expect((await fetch(`http://127.0.0.1:${port}/api/docs/`)).status).toBe(404);
    } finally { production.getHttpServer().closeAllConnections(); await production.close(); }
  });
});
