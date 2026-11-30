import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const metrics = ['statements', 'branches', 'functions', 'lines'];
const normalize = value => value.replaceAll('\\', '/');
const empty = () => Object.fromEntries(metrics.map(name => [name, { total: 0, covered: 0 }]));
function add(target, source) {
  for (const name of metrics) { target[name].total += source[name].total; target[name].covered += source[name].covered; }
}
function percentages(value) {
  return Object.fromEntries(metrics.map(name => [name, { ...value[name], pct: value[name].total
    ? Math.floor(value[name].covered * 10000 / value[name].total) / 100 : 100 }]));
}
function groupFor(workspace, relative) {
  if (workspace === 'api') return relative.match(/^src\/modules\/[^/]+\/([^/]+)\//)?.[1] ?? relative.split('/')[1];
  return relative.startsWith('src/features/') ? relative.split('/').slice(1, 3).join('/') : relative.split('/')[1];
}
const workspaces = {}, combined = empty();
for (const workspace of ['api', 'web']) {
  const directory = path.join(root, 'apps', workspace);
  const summary = JSON.parse(await readFile(path.join(directory, 'coverage/coverage-summary.json'), 'utf8'));
  const tests = JSON.parse(await readFile(path.join(directory, 'coverage/test-results.json'), 'utf8'));
  assert.equal(tests.success, true, `${workspace}: las pruebas no aprobaron; no publicar cobertura como válida.`);
  assert.equal(tests.numFailedTests, 0);
  const groups = {}, files = [], sourceHash = createHash('sha256'), computed = empty();
  for (const [filename, coverage] of Object.entries(summary).filter(([name]) => name !== 'total').sort(([a], [b]) => a.localeCompare(b))) {
    const relative = normalize(path.relative(directory, filename));
    assert(relative.startsWith('src/') && !/\.(?:test|spec)\.[^.]+$|\.d\.ts$/.test(relative), `Archivo fuera del alcance: ${relative}`);
    sourceHash.update(relative).update('\0').update(await readFile(filename)).update('\0');
    const group = groupFor(workspace, relative);
    groups[group] ??= empty(); add(groups[group], coverage); add(computed, coverage);
    files.push({ path: relative, ...percentages(coverage) });
  }
  for (const name of metrics) {
    assert.equal(computed[name].total, summary.total[name].total, `${workspace}: denominador inconsistente (${name}).`);
    assert.equal(computed[name].covered, summary.total[name].covered, `${workspace}: numerador inconsistente (${name}).`);
  }
  add(combined, computed);
  workspaces[workspace] = {
    scope: workspace === 'api' ? 'Unitarias, arquitectura y contratos. No incluye las suites de integración con PostgreSQL ni E2E.'
      : 'Suites Vitest en src. No incluye Playwright ni cobertura del navegador.',
    sourceTreeSha256: sourceHash.digest('hex'), sourceFiles: files.length,
    tests: { total: tests.numTotalTests, passed: tests.numPassedTests, failed: tests.numFailedTests, pending: tests.numPendingTests },
    totals: percentages(computed), groups: Object.fromEntries(Object.entries(groups).map(([name, value]) => [name, percentages(value)])),
    lowestLineCoverage: files.filter(file => file.lines.total > 0).sort((a, b) => a.lines.pct - b.lines.pct
      || (b.lines.total - b.lines.covered) - (a.lines.total - a.lines.covered)).slice(0, 10),
  };
}
let revision = null, dirty = null;
try {
  revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  dirty = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().length > 0;
} catch { /* A CI image may not contain .git; source hashes still identify measured sources. */ }
const result = { generatedAtUtc: new Date().toISOString(), provider: 'vitest-v8', revision, dirty,
  policy: 'Todos los TS/TSX de src, incluidos archivos no ejecutados. Solo se excluyen pruebas y declaraciones de tipos. Sin umbral académico inventado.',
  combined: percentages(combined), workspaces };
const destination = path.join(root, 'docs/testing/coverage-results.json');
await mkdir(path.dirname(destination), { recursive: true });
await writeFile(destination, JSON.stringify(result, null, 2) + '\n');
for (const [workspace, data] of Object.entries(workspaces)) process.stdout.write(`${workspace}: ${data.tests.passed}/${data.tests.total} pruebas; líneas ${data.totals.lines.pct}%, ramas ${data.totals.branches.pct}%, funciones ${data.totals.functions.pct}%\n`);
process.stdout.write('Resumen: docs/testing/coverage-results.json. HTML: apps/api/coverage/index.html y apps/web/coverage/index.html\n');
