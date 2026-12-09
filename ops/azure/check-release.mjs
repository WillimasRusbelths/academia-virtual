import {appendFileSync, readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const requiredWorkflows = ['v00-linux.yml', 'azure-package.yml'];

export function eligibleRun(run, repository, sha, workflowId) {
  return run.status === 'completed' && run.conclusion === 'success'
    && ['push', 'workflow_dispatch'].includes(run.event)
    && run.head_branch === 'main' && run.head_sha === sha
    && run.head_repository?.full_name?.toLowerCase() === repository.toLowerCase()
    && run.workflow_id === workflowId;
}

/** Un evento workflow_run de un PR nunca autoriza acceso a Azure. */
export function candidate(eventName, event, requestedSha) {
  const sha = eventName === 'workflow_dispatch' ? requestedSha : event.workflow_run?.head_sha;
  if (!/^[a-f0-9]{40}$/.test(sha ?? '')) throw new Error('Commit invalido.');
  if (eventName !== 'workflow_dispatch'
      && (eventName !== 'workflow_run' || event.workflow_run?.conclusion !== 'success'
        || event.workflow_run?.head_branch !== 'main'
        || !['push', 'workflow_dispatch'].includes(event.workflow_run?.event))) {
    throw new Error('El evento no autoriza un despliegue.');
  }
  return sha;
}

export async function verifyRelease(repository, sha, get) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !/^[a-f0-9]{40}$/.test(sha)) {
    throw new Error('Repositorio o commit invalido.');
  }
  const base = `/repos/${repository}`;
  const main = await get(`${base}/git/ref/heads/main`);
  // Un commit que main ya reemplazo no se despliega; la version nueva tendra su propio disparo.
  if (main.object?.sha !== sha) return {ready: false, sha, superseded: true};
  const runs = [];
  for (const filename of requiredWorkflows) {
    const workflow = await get(`${base}/actions/workflows/${filename}`);
    if (workflow.path !== `.github/workflows/${filename}`) throw new Error('Workflow inesperado.');
    const result = await get(`${base}/actions/workflows/${workflow.id}/runs?head_sha=${sha}&per_page=100`);
    // El intento mas reciente prevalece sobre un resultado verde antiguo.
    const latest = result.workflow_runs.filter(run => run.head_sha === sha
      && run.head_branch === 'main' && ['push', 'workflow_dispatch'].includes(run.event))
      .sort((a, b) => b.id - a.id)[0];
    if (!latest || !eligibleRun(latest, repository, sha, workflow.id)) return {ready: false, sha};
    runs.push(latest.id);
  }
  return {ready: true, sha, runs};
}

/** Disparo automatico: no listo se omite. Manual o recomprobacion previa a Azure: no listo es error. */
export function outcome(result, mode) {
  if (result.ready) return 'Version actual de main verificada para despliegue.';
  if (mode === 'workflow_dispatch') {
    throw new Error(result.superseded ? 'El commit ya no es la version actual de main.'
      : 'Faltan ambas validaciones satisfactorias del commit en main.');
  }
  return result.superseded
    ? 'Despliegue omitido: main ya avanzo a otra version, que se desplegara en su propio disparo.'
    : 'Despliegue pendiente: falta completar satisfactoriamente ambas validaciones.';
}

async function main() {
  const mode = process.argv.includes('--recheck') ? 'workflow_dispatch' : process.env.GITHUB_EVENT_NAME;
  const sha = candidate(mode,
    JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), process.env.DEPLOY_SHA);
  const get = async route => {
    const response = await fetch(`https://api.github.com${route}`, {
      headers: {Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'}, redirect: 'error', signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`Consulta de validacion: HTTP ${response.status}.`);
    return response.json();
  };
  const result = await verifyRelease(process.env.GITHUB_REPOSITORY, sha, get);
  const message = outcome(result, mode);
  appendFileSync(process.env.GITHUB_OUTPUT, `ready=${result.ready}\nsha=${sha}\n`);
  console.log(message);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {console.error(error.message); process.exitCode = 1;});
}
