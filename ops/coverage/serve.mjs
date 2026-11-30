import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405); response.end(); return; }
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/') {
      response.setHeader('Content-Type', types['.html']);
      response.end(request.method === 'HEAD' ? '' : await readFile(new URL('./index.html', import.meta.url)));
      return;
    }
    const match = pathname.match(/^\/(api|web)(?:\/(.*))?$/);
    if (!match) { response.writeHead(404); response.end(); return; }
    const directory = path.join(root, 'apps', match[1], 'coverage');
    let filename = path.resolve(directory, match[2] || 'index.html');
    const relative = path.relative(directory, filename);
    if (relative.startsWith('..') || path.isAbsolute(relative)) { response.writeHead(404); response.end(); return; }
    if ((await stat(filename)).isDirectory()) filename = path.join(filename, 'index.html');
    const content = await readFile(filename);
    response.setHeader('Content-Type', types[path.extname(filename)] ?? 'application/octet-stream');
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch { response.writeHead(404); response.end('Reporte no disponible. Ejecutar npm run test:coverage.'); }
});
server.on('error', error => { process.stderr.write(`No se pudo abrir el visor: ${error.code}\n`); process.exitCode = 1; });
server.listen(4174, '127.0.0.1', () => process.stdout.write('Cobertura: http://localhost:4174 (Ctrl+C para detener)\n'));
