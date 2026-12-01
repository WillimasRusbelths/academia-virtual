#!/usr/bin/env bash
# Diagnostico reproducible aislado, no ensayo contra Azure ni acreditacion de capacidad.
set -euo pipefail
users=${LOAD_USERS:-2}
if [[ ! "$users" =~ ^(2|50|100)$ ]]; then
  echo 'Solo se permiten diagnosticos de 2, 50 o 100 VU.' >&2
  exit 1
fi
root=$(git rev-parse --show-toplevel)
cd "$root"
mkdir -p "$root/.cache"
private=$(mktemp -d "$root/.cache/k6-actions-XXXXXXXX")
chmod 700 "$private"
results="$private/public"
mkdir -p "$results"
project="medix-k6-ci-$(basename "$private" | tr '[:upper:]' '[:lower:]')"
export LOAD_USERS="$users"
export PRIVATE_ENV_FILE="$private/private.env"
LOAD_SUBNET=$(node load-tests/enrollment/select-subnet.mjs)
export LOAD_SUBNET
node --input-type=module <<'JS'
import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const names=['POSTGRES_PASSWORD','PROBE_OWNER_PASSWORD','PROBE_RUNTIME_PASSWORD','TEST_MAIL_PAYLOAD_KEY','TEST_RATE_HMAC_KEY'];
const text=names.map(name=>name+'='+randomBytes(32).toString(name.endsWith('KEY')?'base64':'base64url')).join('\n');
writeFileSync(process.env.PRIVATE_ENV_FILE,text+'\nLOAD_USERS='+process.env.LOAD_USERS+'\nLOAD_SUBNET='+process.env.LOAD_SUBNET+'\n',{mode:0o600,flag:'wx'});
JS
dc=(docker compose -p "$project" --env-file "$PRIVATE_ENV_FILE" -f load-tests/enrollment/compose.yml -f ops/ci/compose.k6.yml)
prepared=0
k6_exit=1
verify_exit=1
finish() {
  local original_exit=$1 api_id
  trap - EXIT
  set +e
  "${dc[@]}" stop --timeout 15 api > "$private/stop.log" 2>&1
  if [[ "$prepared" == 1 ]]; then
    "${dc[@]}" run --rm --no-deps runner -c 'node load-tests/enrollment/verify.mjs' > "$private/verify.log" 2>&1
    verify_exit=$?
  fi
  api_id=$("${dc[@]}" ps -a -q api)
  if [[ -n "$api_id" ]]; then
    # Lista cerrada: nunca exportar fixtures.json, cookies, env o logs privados.
    for file in k6-summary.json invariants.json settings.json; do
      docker cp "$api_id:/load-private/$file" "$results/$file" 2> /dev/null
    done
  fi
  LOAD_RESULT_DIR="$results" K6_EXIT="$k6_exit" VERIFY_EXIT="$verify_exit" ORIGINAL_EXIT="$original_exit" node --input-type=module <<'JS'
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const report={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),users:Number(process.env.LOAD_USERS),
  k6Exit:Number(process.env.K6_EXIT),invariantsExit:Number(process.env.VERIFY_EXIT),preparationOrRunExit:Number(process.env.ORIGINAL_EXIT),
  sharedRunner:true,scope:'Diagnostico de reserva sin pagos. No acredita 2500 usuarios de matricula ni 500 en clases.'};
writeFileSync(process.env.LOAD_RESULT_DIR+'/run.json',JSON.stringify(report,null,2));
JS
  local report_exit=$?
  "${dc[@]}" down > "$private/cleanup.log" 2>&1
  local cleanup_exit=$?
  if [[ -n "${GITHUB_OUTPUT:-}" ]]; then echo "results=$results" >> "$GITHUB_OUTPUT"; fi
  echo "Resultados agregados: $results"
  if [[ "$original_exit" != 0 || "$k6_exit" != 0 || "$verify_exit" != 0 || "$report_exit" != 0 || "$cleanup_exit" != 0 \
        || ! -s "$results/k6-summary.json" || ! -s "$results/invariants.json" || ! -s "$results/settings.json" ]]; then
    echo 'Diagnostico fallido: consultar los resultados agregados. No acredita capacidad.' >&2
    exit 1
  fi
  echo 'Diagnostico y verificacion de invariantes aprobados.'
}
trap 'finish "$?"' EXIT
"${dc[@]}" config --quiet
docker build -f apps/api/Dockerfile -t academiamedix-k6-ci:check . > "$private/build.log" 2>&1
"${dc[@]}" up -d --wait db mailpit > "$private/start.log" 2>&1
"${dc[@]}" run --rm --no-deps --user root runner -c 'mkdir -p /load-private && chown node:node /load-private && chmod 700 /load-private' > "$private/permissions.log" 2>&1
"${dc[@]}" run --rm --no-deps runner -c 'npm run build --workspace apps/api && npm run db:migrate:deploy --workspace apps/api && node load-tests/enrollment/prepare.mjs' > "$private/prepare.log" 2>&1
prepared=1
"${dc[@]}" up -d --wait api > "$private/api.log" 2>&1
"${dc[@]}" run --rm --no-deps generator version
set +e
"${dc[@]}" run --rm --no-deps generator run /scripts/scenario.js > "$private/k6.log" 2>&1
k6_exit=$?
set -e
exit "$k6_exit"
