#!/usr/bin/env bash
# Solo dentro de un contenedor desechable: nunca ejecutar en la VM real.
set -euo pipefail
[[ ${MEDIX_DISPOSABLE_TEST_CONTAINER:-} == true && $EUID -eq 0 ]]
[[ ! -e /etc/academiamedix && ! -e /opt/academiamedix-deploy ]]
umask 077
mkdir -p /etc/academiamedix /tmp/medix-mock-bin
touch /etc/academiamedix/compose.env
export MEDIX_RELEASE_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export MOCK_MAIN_SHA=$MEDIX_RELEASE_SHA
export PATH=/tmp/medix-mock-bin:$PATH
cat > /tmp/medix-mock-bin/git <<'MOCK'
#!/bin/bash
set -eu
if [[ $1 == clone ]]; then mkdir -p "${@: -1}/.git"; exit; fi
if [[ $1 == -C ]]; then shift 2; fi
case "$*" in
  'remote get-url origin') echo https://github.com/WillimasRusbelths/academia-virtual.git;;
  'fetch --no-tags origin main') :;;
  'rev-parse FETCH_HEAD') echo "$MOCK_MAIN_SHA";;
  'rev-parse HEAD') echo "$MEDIX_RELEASE_SHA";;
  'status --porcelain') :;;
  'worktree add --detach '*)
    mkdir -p "$4/ops/azure"
    cp /checks/deploy.sh "$4/ops/azure/deploy.sh"
    printf '{}' > "$4/package.json";;
  *) exit 90;;
esac
MOCK
cat > /tmp/medix-mock-bin/docker <<'MOCK'
#!/bin/bash
set -eu
printf '%s\n' "$*" >> /tmp/medix-docker-trace
case "$*" in
  *'pg_dump '*) [[ ${MOCK_FAIL:-} != backup ]]; echo synthetic-backup;;
  *'pg_restore '*) cat >/dev/null;;
  *'run --rm --no-deps migrate') [[ ${MOCK_FAIL:-} != migration ]];;
  *'exec -T api node '*) [[ ${MOCK_FAIL:-} != health ]];;
esac
MOCK
chmod 700 /tmp/medix-mock-bin/git /tmp/medix-mock-bin/docker

# No marcador de exito para SHA invalido, main desactualizado o fallo real.
if MEDIX_RELEASE_SHA=invalid sh /checks/release.sh >/tmp/medix-result 2>&1; then exit 1; fi
if MOCK_MAIN_SHA=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb sh /checks/release.sh >/tmp/medix-result 2>&1; then exit 1; fi
for failure in backup migration health; do
  if MOCK_FAIL=$failure sh /checks/release.sh >/tmp/medix-result 2>&1; then exit 1; fi
  if grep -q 'MEDIX_DEPLOY_OK:' /tmp/medix-result; then exit 1; fi
  [[ ! -f /etc/academiamedix/deployed-sha ]]
done
sh /checks/release.sh >/tmp/medix-result 2>&1
grep -qx "MEDIX_DEPLOY_OK:$MEDIX_RELEASE_SHA" /tmp/medix-result
[[ $(cat /etc/academiamedix/deployed-sha) == "$MEDIX_RELEASE_SHA" ]]
[[ $(stat -c %a "/opt/academiamedix-deploy/releases/$MEDIX_RELEASE_SHA/package.json") == 644 ]]
[[ $(stat -c %a "/var/log/academiamedix/deploy-$MEDIX_RELEASE_SHA.log") == 600 ]]
compgen -G '/etc/academiamedix/backups/*.dump' >/dev/null
# Un segundo proceso no debe poder entrar durante un despliegue activo.
(
  exec 9>/var/lock/academiamedix-deploy.lock
  flock -n 9
  if sh /checks/release.sh >/tmp/medix-result 2>&1; then exit 1; fi
  if grep -q 'MEDIX_DEPLOY_OK:' /tmp/medix-result; then exit 1; fi
)
echo 'Release: rechazos, respaldo, migracion, salud, SHA y bloqueo verificados.'
