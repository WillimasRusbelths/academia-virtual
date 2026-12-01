#!/usr/bin/env bash
# Ejecutar desde un checkout revisado, con sudo, en la VM dedicada.
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
if [[ $EUID -ne 0 ]]; then echo 'Ejecutar con sudo en la VM.' >&2; exit 1; fi
release=$(git rev-parse HEAD)
if [[ -n $(git status --porcelain) ]]; then echo 'El checkout debe estar limpio.' >&2; exit 1; fi
config=${MEDIX_CONFIG_DIR:-/etc/academiamedix}
if [[ ! -f "$config/compose.env" ]]; then echo 'Falta configuracion privada; ejecutar prepare.py.' >&2; exit 1; fi
export MEDIX_RELEASE="$release"
compose=(docker compose --env-file "$config/compose.env" -f ops/azure/compose.yml)
"${compose[@]}" config --quiet
"${compose[@]}" build api web
# Validar la configuracion real antes de crear o migrar la base.
"${compose[@]}" run --rm --no-deps migrate node --input-type=module -e \
  'import {loadEnvironment} from "./apps/api/dist/src/infrastructure/config/environment.js"; loadEnvironment(); console.log("Configuracion valida; secretos omitidos.")'
"${compose[@]}" up -d --wait db
# Un respaldo valido debe existir antes de tocar el esquema, incluso en CD.
mkdir -p "$config/backups"
snapshot=$(mktemp "$config/backups/pre-$release-XXXXXXXX.pending")
"${compose[@]}" exec -T db pg_dump -U postgres -d medix_demo -Fc > "$snapshot"
[[ -s "$snapshot" ]]
"${compose[@]}" exec -T db pg_restore --list < "$snapshot" > /dev/null
mv -- "$snapshot" "${snapshot%.pending}.dump"
"${compose[@]}" run --rm --no-deps migrate
"${compose[@]}" up -d --wait api web
"${compose[@]}" exec -T api node -e \
  'fetch("http://127.0.0.1:3000/health/ready").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'
printf '%s\n' "$release" > "$config/deployed-sha"
echo 'Servicios iniciados. Comprobar HTTPS externo y correo antes de presentar.'
# No fixtures, no bootstrap automatico, no borrado de volumenes.
