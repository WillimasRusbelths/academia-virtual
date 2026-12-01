#!/bin/sh
# Azure Run Command entrega solo un SHA validado; ninguna credencial de negocio.
set -eu
umask 077
sha=${MEDIX_RELEASE_SHA:-}
case "$sha" in ''|*[!0-9a-f]*) echo 'Commit invalido.' >&2; exit 1;; esac
[ "${#sha}" -eq 40 ] || exit 1
[ "$(id -u)" -eq 0 ] || { echo 'Se requiere root en la VM.' >&2; exit 1; }
[ -f /etc/academiamedix/compose.env ] || { echo 'Falta preparar la VM.' >&2; exit 1; }
exec 9>/var/lock/academiamedix-deploy.lock
flock -n 9 || { echo 'Otro despliegue sigue en curso.' >&2; exit 1; }
mkdir -p /var/log/academiamedix
log=/var/log/academiamedix/deploy-$sha.log
# Run Command limita la salida. El detalle queda privado en la VM.
if bash -s -- "$sha" >>"$log" 2>&1 <<'MEDIX_RELEASE'
set -euo pipefail
sha=$1
root=/opt/academiamedix-deploy
url=https://github.com/WillimasRusbelths/academia-virtual.git
mkdir -p "$root/releases"
# Las fuentes son publicas; Docker debe poder copiarlas legibles por node/Caddy.
# El directorio padre y los logs siguen privados; deploy.sh usa umask 077.
umask 022
repo=$root/repository
if [[ ! -d "$repo/.git" ]]; then git clone --no-checkout --single-branch --branch main "$url" "$repo"; fi
[[ $(git -C "$repo" remote get-url origin) == "$url" ]]
git -C "$repo" fetch --no-tags origin main
[[ $(git -C "$repo" rev-parse FETCH_HEAD) == "$sha" ]]
release=$root/releases/$sha
if [[ ! -d "$release" ]]; then git -C "$repo" worktree add --detach "$release" "$sha"; fi
[[ $(git -C "$release" rev-parse HEAD) == "$sha" ]]
bash "$release/ops/azure/deploy.sh"
MEDIX_RELEASE
then
  printf 'MEDIX_DEPLOY_OK:%s\n' "$sha"
else
  echo 'Despliegue fallido. Revisar el log privado en /var/log/academiamedix.' >&2
  exit 1
fi
