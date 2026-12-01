import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import SwaggerParser from '@apidevtools/swagger-parser';

// Uses a fresh browser context and read-only product endpoints. Never loads
// account credentials, fixtures, cookies from another session or private.env.
const origin = 'http://localhost:5173';
const evidence = fileURLToPath(new URL('../../docs/api/evidence/', import.meta.url));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(`${origin}/api/docs/`, { waitUntil: 'networkidle' });
  assert.equal(response.status(), 200);
  await page.locator('.swagger-ui .opblock').first().waitFor();
  const liveDocument = await (await context.request.get(`${origin}/api/openapi.json`)).json();
  await SwaggerParser.validate(structuredClone(liveDocument));
  const exported = JSON.parse(await readFile(new URL('../../docs/api/openapi.json', import.meta.url), 'utf8'));
  const operations = document => Object.entries(document.paths).flatMap(([path, item]) => Object.keys(item).map(method => `${method} ${path}`)).sort();
  assert.deepEqual(operations(liveDocument), operations(exported));
  const count = operations(liveDocument).length;
  assert.equal(await page.locator('.opblock').count(), count);
  const ready = await context.request.get(`${origin}/health/ready`);
  assert.equal(ready.status(), 200);
  assert.equal((await ready.json()).status, 'ok');
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: `${evidence}/swagger-ui.png` });
  const profile = page.locator('.opblock').filter({ has: page.locator('.opblock-summary-path').filter({ hasText: /^\/api\/v1\/me$/ }) });
  await profile.locator('.opblock-summary').click();
  await profile.getByRole('button', { name: 'Try it out', exact: true }).click();
  const [profileResponse] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/me' && response.request().method() === 'GET'),
    profile.getByRole('button', { name: 'Execute', exact: true }).click(),
  ]);
  assert.equal(profileResponse.status(), 401);
  assert.equal((await profileResponse.json()).error.code, 'AUTH_REQUIRED');
  const logout = page.locator('.opblock').filter({ has: page.locator('.opblock-summary-path').filter({ hasText: /^\/api\/v1\/auth\/logout$/ }) });
  await logout.locator('.opblock-summary').click();
  await logout.getByRole('button', { name: 'Try it out', exact: true }).click();
  const [logoutResponse] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/auth/logout' && response.request().method() === 'POST'),
    logout.getByRole('button', { name: 'Execute', exact: true }).click(),
  ]);
  assert.equal(logoutResponse.status(), 204);
  assert.equal(await logoutResponse.request().headerValue('x-csrf-protection'), '1');
  const csrfStatus = await page.evaluate(async () => (await fetch('/api/v1/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  })).status);
  assert.equal(csrfStatus, 403);
  assert.deepEqual(errors, []);
  const result = { recordedAtUtc: new Date().toISOString(), origin, operations: count,
    openapiValid: true, exportedRouteParity: true, swaggerRendered: true, javascriptErrors: errors,
    databaseReadiness: 200, profileWithoutSession: 401, logoutWithoutSession: 204, swaggerCsrfHeader: true, writeWithoutCsrf: csrfStatus,
    scope: 'Real local API/PostgreSQL and Swagger UI in Chrome. Fresh session; idempotent logout only. No login, account mutation, payments or load test.' };
  await writeFile(`${evidence}/browser-verification.json`, JSON.stringify(result, null, 2) + '\n');
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} finally { await browser.close(); }
