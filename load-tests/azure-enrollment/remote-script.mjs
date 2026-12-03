import { writeFileSync } from 'node:fs';
import { connection } from '../../ops/azure/check-public-load.mjs';
import { fixtures, externalTarget } from './contract.mjs';
const action=process.argv[2];
connection(process.env);const target=externalTarget(process.env);
const source=process.env.GITHUB_SHA;
if(!/^[a-f0-9]{40}$/.test(source??''))throw new Error('Revision invalida.');
const directory='/opt/academiamedix-load/releases/'+source;
const helper=directory+'/load-tests/azure-enrollment/vm.sh';
let script="#!/bin/sh\nexec /bin/bash <<'MEDIX_SCRIPT'\nset -euo pipefail\numask 077\n";
if(action==='prepare'){
  fixtures(process.env);
  script+=`bootstrap_failed() {
  code=$?
  trap - EXIT
  if [[ "$code" != 0 ]]; then echo '{"prepared":false,"phase":"source-bootstrap"}'; fi
  exit "$code"
}
trap bootstrap_failed EXIT
mkdir -p /opt/academiamedix-load/releases
mkdir -p '${directory}'
if [[ ! -d '${directory}/.git' ]]; then git -C '${directory}' init -q; fi
[[ -z $(git -C '${directory}' status --porcelain) ]]
if [[ $(git -C '${directory}' rev-parse --verify HEAD 2>/dev/null || true) != '${source}' ]]; then
  git -C '${directory}' fetch -q --depth 1 https://github.com/WillimasRusbelths/academia-virtual.git '${source}'
  git -C '${directory}' checkout -q --detach FETCH_HEAD
fi
[[ $(git -C '${directory}' rev-parse HEAD) == '${source}' && -z $(git -C '${directory}' status --porcelain) ]]
python3 '${directory}/load-tests/azure-enrollment/public_source.py' '${directory}'
trap - EXIT
bash '${helper}' prepare '${target.runId}' '${target.users}' '${target.origin}' '${process.env.LOAD_SEED}' '${source}'
`;
}else if(action==='collect'||action==='restore'){
  script+=`if [[ -f '${helper}' ]]; then bash '${helper}' '${action}' '${target.runId}'; else exit 1; fi\n`;
}else throw new Error('Accion no permitida.');
writeFileSync('.cache/azure-enrollment/private/'+action+'.sh',script+'MEDIX_SCRIPT\n',{mode:0o600});
