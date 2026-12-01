import { spawnSync } from 'node:child_process';
import { loadEnvironment, repositoryRoot } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
import { assertTarget } from './prepare.mjs';
import path from 'node:path';

// Guardar el destino de carga antes de usar los schemas efímeros de las suites.
const environment = loadEnvironment(), database = createDatabase(environment);
try { await assertTarget(environment, database.pool); } finally { await database.close(); }
const built = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build', '--workspace', '@academia/api'],
  { cwd: repositoryRoot(), stdio: 'inherit', env: process.env });
if (built.status !== 0) process.exit(built.status ?? 1);
const mode = process.argv[2] ?? 'reservations';
if (!['reservations', 'queries', 'foundation', 'diagnostics', 'pool', 'http'].includes(mode)) throw new Error('Suite no permitida.');
const filters = mode === 'http' ? ['tests/integration/enrollment-http.spec.ts'] : mode === 'pool' ? ['apps/api/tests/integration/reservations-',
  ...['enrollment-queries','enrollment-read-persistence','enrollment-http','enrollment-foundation',
    'enrollment-boundaries','enrollment-temporal-reads','enrollment-temporal-checkpoint'].map(name=>'apps/api/tests/integration/'+name+'.spec.ts'),
  'load-tests/identity/diagnostics.spec.ts','load-tests/enrollment/diagnostics.spec.ts']
  : mode === 'queries' ? ['tests/integration/enrollment-queries.spec.ts',
  'tests/integration/enrollment-read-persistence.spec.ts', 'tests/integration/enrollment-http.spec.ts']
  : mode === 'foundation' ? ['tests/integration/enrollment-foundation.spec.ts', 'tests/integration/enrollment-boundaries.spec.ts',
    'tests/integration/enrollment-temporal-reads.spec.ts', 'tests/integration/enrollment-temporal-checkpoint.spec.ts']
    : mode === 'diagnostics' ? ['load-tests/identity/diagnostics.spec.ts', 'load-tests/enrollment/diagnostics.spec.ts'] : ['tests/integration/reservations-'];
const output = '/load-private/optimization-' + (mode === 'reservations' ? 'integration' : mode) + '.json';
const result = spawnSync(process.execPath, [path.join(repositoryRoot(), 'node_modules/vitest/vitest.mjs'),
  'run', ...filters, ...(['diagnostics','pool'].includes(mode) ? ['--config', 'apps/api/vitest.config.ts', '--exclude', '**/.cache/**'] : []), '--maxWorkers=1', '--testTimeout=120000',
  '--reporter=default', '--reporter=json', '--outputFile=' + output], {
  cwd: ['diagnostics','pool'].includes(mode) ? repositoryRoot() : path.join(repositoryRoot(), 'apps/api'), stdio: 'inherit',
  env: { ...process.env, TEST_DATABASE_URL: process.env.PROBE_DATABASE_URL,
    TEST_MIGRATION_DATABASE_URL: process.env.PROBE_MIGRATION_URL },
});
process.exitCode = result.status ?? 1;
