import { spawnSync } from 'node:child_process';
if (process.env.MP_SANDBOX_DEMO !== '1' || process.env.APP_ENV !== 'development') throw new Error('Entorno no permitido.');
const env={...process.env,APP_ENV:'test'};
for(const key of Object.keys(env))if(key.startsWith('MP_'))delete env[key];
const focused=process.argv[2]==='--recovery-reference';
const filters=focused?['tests/integration/enrollment-payment-attempts.spec.ts','-t','PA22b PV22']
  :['tests/integration/enrollment-payment','tests/integration/enrollment-student-payments.spec.ts'];
const result=spawnSync(process.execPath,['/workspace/node_modules/vitest/vitest.mjs','run',...filters,'--maxWorkers=1','--testTimeout=120000',
  '--reporter=default','--reporter=json','--outputFile=/mp-private/postgres-'+(focused?'recovery-reference':'regression')+'.json'],
{cwd:'/workspace/apps/api',env,stdio:'inherit'});
process.exitCode=result.status??1;
