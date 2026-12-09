import {test} from 'node:test';
import assert from 'node:assert/strict';
import {candidate, eligibleRun, outcome, verifyRelease} from './check-release.mjs';
const sha = 'a'.repeat(40), repo = 'owner/academy';
const run = {id: 20, workflow_id: 1, head_sha: sha, head_branch: 'main', status: 'completed',
  conclusion: 'success', event: 'push', head_repository: {full_name: repo}};

test('rechaza PR, fork, rama, SHA, workflow, estado y resultado no autorizados', () => {
  assert.equal(eligibleRun(run, repo, sha, 1), true);
  for (const patch of [{event: 'pull_request'}, {head_repository: {full_name: 'fork/academy'}},
    {head_branch: 'release'}, {head_sha: 'b'.repeat(40)}, {workflow_id: 2},
    {status: 'in_progress'}, {conclusion: 'failure'}, {conclusion: 'cancelled'}]) {
    assert.equal(eligibleRun({...run, ...patch}, repo, sha, 1), false);
  }
  assert.throws(() => candidate('workflow_run', {workflow_run: {...run, event: 'pull_request'}}));
  assert.throws(() => candidate('workflow_dispatch', {}, 'main; echo bad'));
  assert.equal(candidate('workflow_run', {workflow_run: run}), sha);
});

function api({main = sha, pending = false, failedRerun = false} = {}) {
  return async route => {
    if (route.endsWith('/git/ref/heads/main')) return {object: {sha: main}};
    if (route.includes('/runs?')) return {workflow_runs: [
      ...(failedRerun ? [{...run, id: 30, conclusion: 'failure'}] : []),
      {...run, ...(pending ? {status: 'in_progress', conclusion: null} : {})},
    ]};
    return {id: 1, path: '.github/workflows/' + route.split('/').at(-1)};
  };
}
test('exige ambas validaciones y rechaza un commit que main ya reemplazo', async () => {
  assert.equal((await verifyRelease(repo, sha, api())).ready, true);
  assert.equal((await verifyRelease(repo, sha, api({pending: true}))).ready, false);
  assert.deepEqual(await verifyRelease(repo, sha, api({main: 'b'.repeat(40)})), {ready: false, sha, superseded: true});
});
test('un commit reemplazado se omite en el disparo automatico y falla en el manual', async () => {
  const superseded = await verifyRelease(repo, sha, api({main: 'b'.repeat(40)}));
  assert.match(outcome(superseded, 'workflow_run'), /omitido/);
  assert.throws(() => outcome(superseded, 'workflow_dispatch'), /actual de main/);
  const pending = await verifyRelease(repo, sha, api({pending: true}));
  assert.match(outcome(pending, 'workflow_run'), /pendiente/);
  assert.throws(() => outcome(pending, 'workflow_dispatch'), /Faltan ambas/);
  assert.match(outcome(await verifyRelease(repo, sha, api()), 'workflow_run'), /verificada/);
});
test('un intento fallido posterior no reutiliza un verde anterior', async () => {
  assert.equal((await verifyRelease(repo, sha, api({failedRerun: true}))).ready, false);
});
test('una segunda validacion pendiente impide desplegar aunque CI ya paso', async () => {
  const get = api();
  const result = await verifyRelease(repo, sha, async route => route.includes('azure-package.yml')
    ? {id: 2, path: '.github/workflows/azure-package.yml'}
    : route.includes('/workflows/2/runs?') ? {workflow_runs: []} : get(route));
  assert.equal(result.ready, false);
});
