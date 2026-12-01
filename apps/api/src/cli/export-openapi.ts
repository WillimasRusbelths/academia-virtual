import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDocumentationApplication } from './openapi-application.js';
import { createOpenApiDocument } from '../http/openapi.js';

const output = fileURLToPath(new URL('../../../../../docs/api/openapi.json', import.meta.url));
const app = await createDocumentationApplication();
try {
  const document = createOpenApiDocument(app, { appEnv: 'development', appOrigin: 'http://localhost:5173' });
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(document, null, 2) + '\n');
  process.stdout.write(`OpenAPI: ${Object.values(document.paths).reduce((count, item) => count + Object.keys(item ?? {}).length, 0)} operaciones exportadas a docs/api/openapi.json\n`);
} finally { await app.close(); }
