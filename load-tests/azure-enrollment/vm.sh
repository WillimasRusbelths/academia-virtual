#!/usr/bin/env bash
# Solo lo invoca el workflow manual de mantenimiento. No se ejecuta al desplegar.
set -euo pipefail
umask 077
root=/opt/academiamedix-load
action=${1:-}
run=${2:-}
[[ $EUID == 0 && "$run" =~ ^load-[0-9]{1,20}-[0-9]{1,3}$ ]] || { echo 'Invocacion rechazada.' >&2; exit 1; }
source_root=$(cd "$(dirname "$0")/../.." && pwd)
# Arnés del ensayo: reservas (por defecto) o clases (load-tests/azure-classes/vm.sh fija MEDIX_HARNESS).
harness=${MEDIX_HARNESS:-enrollment}
case "$harness" in
  enrollment)
    users_pattern='^(2|50|100|250|500|1000|1500|2000|2500)$'
    marker_prefix=enrollment-load-external
    fixtures_command='npm run db:migrate:deploy --workspace apps/api && node load-tests/enrollment/prepare.mjs'
    ;;
  classes)
    users_pattern='^(10|50|100|250|500)$'
    marker_prefix=classes-load-external
    fixtures_command='npm run db:migrate:deploy --workspace apps/api && node load-tests/classes/prepare.mjs'
    ;;
  *) echo 'Invocacion rechazada.' >&2; exit 1 ;;
esac
harness_dir="$source_root/load-tests/azure-$harness"
private="$root/runs/$run"
export LOAD_ENV_FILE="$private/private.env"
dc=(docker compose --project-name "$run" --env-file "$LOAD_ENV_FILE" -f "$harness_dir/compose.yml")
mkdir -p "$root/runs"
exec 9>"$root/operation.lock"
if [[ "$action" != watch ]]; then flock -w 30 9; fi
active() { [[ -f "$root/active" && $(cat "$root/active") == "$run" ]]; }
record_vm_stop() {
  printf '{"reason":"%s"}\n' "$1" > "$private/vm-stop.json"
  chown 1000:1000 "$private/vm-stop.json"
}
restore() {
  active || return 0
  systemctl stop "medix-load-monitor-$run.service" >/dev/null 2>&1 || true
  # Nunca borrar volumenes ni datos; solo el proyecto y contenedores registrados.
  "${dc[@]}" down --timeout 20 > "$private/cleanup.log" 2>&1 || return 1
  if [[ -s "$private/demo-containers" ]]; then
    while IFS= read -r id; do
      [[ "$id" =~ ^[a-f0-9]{64}$ ]] || return 1
      [[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$id") == academiamedix-demo ]] || return 1
      docker start "$id" >> "$private/restore.log" 2>&1 || return 1
      ready=0
      for attempt in $(seq 1 45); do
        status=$(docker inspect -f '{{.State.Running}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id") || return 1
        if [[ "$status" == 'true healthy' || "$status" == 'true none' ]]; then ready=1; break; fi
        sleep 2
      done
      [[ "$ready" == 1 ]] || return 1
    done < "$private/demo-containers"
  fi
  systemctl stop "medix-load-expiry-$run.timer" >/dev/null 2>&1 || true
  rm -- "$root/active"
}
phase=preflight
recover=0
# Diagnostico agregado del host al fallar la preparacion: sin rutas, nombres, logs ni secretos.
# Se toma antes de restaurar porque "down" elimina el contenedor de base de datos.
host_diagnostics() {
  local docker_root='' avail='' used='' db_id='' db_state=absent db_health=none volumes=''
  docker_root=$(docker info --format '{{.DockerRootDir}}' 2>/dev/null) || docker_root=/var/lib/docker
  read -r avail used < <(df -P -m "$docker_root" 2>/dev/null | awk 'NR==2 {gsub("%","",$5); print $4, $5}') || true
  [[ "$avail" =~ ^[0-9]+$ ]] || avail=-1
  [[ "$used" =~ ^[0-9]+$ ]] || used=-1
  db_id=$("${dc[@]}" ps -a -q db 2>/dev/null | head -n1) || db_id=''
  if [[ "$db_id" =~ ^[a-f0-9]{12,64}$ ]]; then
    db_state=$(docker inspect -f '{{.State.Status}}' "$db_id" 2>/dev/null) || db_state=unknown
    db_health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$db_id" 2>/dev/null) || db_health=unknown
  fi
  [[ "$db_state" =~ ^(absent|created|running|restarting|exited|dead|paused|removing|unknown)$ ]] || db_state=unknown
  [[ "$db_health" =~ ^(none|starting|healthy|unhealthy|unknown)$ ]] || db_health=unknown
  volumes=$(docker volume ls -q --filter label=com.docker.compose.volume=database 2>/dev/null | wc -l) || volumes=-1
  printf '{"diskFreeMb":%s,"diskUsedPct":%s,"dbState":"%s","dbHealth":"%s","loadVolumes":%s}' "$avail" "$used" "$db_state" "$db_health" "$volumes"
}
failed() {
  code=$?
  trap - EXIT
  if [[ "$code" != 0 && "$action" == prepare ]]; then
    host=$(host_diagnostics 2>/dev/null) || host='null'
    [[ -n "$host" ]] || host='null'
    recovery=not_required
    if [[ "$recover" == 1 ]]; then
      recovery=failed
      if restore; then recovery=succeeded; fi
    fi
    printf '{"prepared":false,"phase":"%s","recovery":"%s","host":%s}\n' "$phase" "$recovery" "$host"
  elif [[ "$code" != 0 && "$action" == restore ]]; then
    echo '{"restored":false,"phase":"restore"}'
  fi
  exit "$code"
}
trap failed EXIT
case "$action" in
  restore)
    restore
    echo '{"restored":true}'
    ;;
  watch)
    active || exit 1
    while active; do
      reason=''
      available=$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)
      [[ "$available" =~ ^[0-9]+$ && "$available" -ge 262144 ]] || reason=HOST_HEADROOM_UNDER_256M
      for service in api db web; do
        id=$("${dc[@]}" ps -a -q "$service") || reason=MONITOR_UNAVAILABLE
        if [[ -z "$id" ]]; then reason=MONITOR_UNAVAILABLE; break; fi
        status=$(docker inspect -f '{{.State.Running}} {{.State.OOMKilled}}' "$id") || reason=MONITOR_UNAVAILABLE
        [[ "$status" == 'true false' ]] || reason=SERVICE_STOPPED_OR_OOM
        docker stats --no-stream --format '{"service":"'"$service"'","cpu":"{{.CPUPerc}}","memory":"{{.MemUsage}}"}' "$id" >> "$private/resources.jsonl" || reason=MONITOR_UNAVAILABLE
      done
      if [[ -n "$reason" ]]; then
        record_vm_stop "$reason"
        "${dc[@]}" stop --timeout 10 api >/dev/null 2>&1 || true
        exit 1
      fi
      sleep 2
    done
    ;;
  collect)
    active || { echo 'Ensayo activo no coincide.' >&2; exit 1; }
    if ! systemctl is-active --quiet "medix-load-monitor-$run.service" && [[ ! -f "$private/vm-stop.json" ]]; then
      record_vm_stop MONITOR_UNAVAILABLE
    fi
    systemctl stop "medix-load-monitor-$run.service" >/dev/null 2>&1 || true
    "${dc[@]}" stop --timeout 20 api > "$private/stop.log" 2>&1
    if [[ "$harness" == classes ]]; then
      # Clases no reserva plazas ni toca pagos: el resumen agregado es el resultado.
      "${dc[@]}" run -T --rm --no-deps runner -c 'node load-tests/azure-classes/collect.mjs' 2> "$private/collect.log"
      exit 0
    fi
    set +e
    "${dc[@]}" run -T --rm --no-deps runner -c 'node load-tests/enrollment/verify.mjs' > "$private/verify.log" 2>&1
    verify_exit=$?
    set -e
    "${dc[@]}" run -T --rm --no-deps runner -c 'node load-tests/azure-enrollment/collect.mjs' 2> "$private/collect.log"
    # Un fallo de invariantes sigue incluido en JSON, no se convierte en exito.
    [[ "$verify_exit" == 0 ]] || exit 2
    ;;
  prepare)
    [[ $# == 6 ]] || exit 1
    users=$3 origin=$4 seed=$5 sha=$6
    [[ "$users" =~ $users_pattern && "$origin" =~ ^https://[a-z0-9.-]+$ && "$seed" =~ ^[a-f0-9]{64}$ && "$sha" =~ ^[a-f0-9]{40}$ ]] || exit 1
    [[ ! -e "$root/active" && ! -e "$private" ]] || { echo 'Hay un ensayo activo o ya usado; no sobrescribir.' >&2; exit 1; }
    [[ -f /etc/academiamedix/compose.env ]] || exit 1
    docker volume inspect academiamedix-demo_caddy_data >/dev/null
    command -v systemd-run >/dev/null
    [[ $(docker info --format '{{.NCPU}}') -ge 4 && $(docker info --format '{{.MemTotal}}') -ge 12884901888 ]] || { echo 'Se exige VM de 4 vCPU y al menos 12 GiB.' >&2; exit 1; }
    # Construir antes de interrumpir la presentacion. No cambiar su checkout.
    phase=build
    mkdir -p "$private"
    docker build -f "$source_root/apps/api/Dockerfile" -t "academiamedix-load:$sha" "$source_root" > "$private/build.log" 2>&1
    phase=subnet
    mapfile -t network_ids < <(docker network ls -q)
    if [[ ${#network_ids[@]} -gt 0 ]]; then docker network inspect "${network_ids[@]}" > "$private/networks.json"; else echo '[]' > "$private/networks.json"; fi
    cp /proc/net/route "$private/routes.txt"
    subnet=$(docker run --rm --network none --user root -v "$source_root:/workspace:ro" -v "$private:/load-private:ro" "academiamedix-load:$sha" node load-tests/azure-enrollment/subnet.mjs)
    phase=configuration
    docker run --rm --network none --user root -v "$source_root:/workspace:ro" -v "$root:$root" -v /etc/academiamedix/compose.env:/etc/academiamedix/compose.env:ro "academiamedix-load:$sha" \
      node "load-tests/azure-$harness/vm-config.mjs" "$private" "$run" "$users" "$origin" "$seed" "$sha" "$subnet"
    chown -R 1000:1000 "$private"
    # El monitor corre como root; el recolector de Node debe poder leer sus datos.
    touch "$private/resources.jsonl"
    chown 1000:1000 "$private/resources.jsonl"
    phase=compose
    "${dc[@]}" config --quiet
    printf '%s\n' "$run" > "$root/active"
    recover=1
    phase=timer
    # Restauracion de emergencia aun si GitHub cancela o pierde conexion.
    systemd-run --quiet --unit "medix-load-expiry-$run" --on-active=65m /bin/bash "$harness_dir/vm.sh" restore "$run"
    : > "$private/demo-containers"
    phase=snapshot
    for service in db api web; do
      id=$(docker ps --no-trunc -q --filter label=com.docker.compose.project=academiamedix-demo --filter "label=com.docker.compose.service=$service")
      if [[ -n "$id" ]]; then
        [[ "$id" =~ ^[a-f0-9]{64}$ ]] || exit 1
        printf '%s\n' "$id" >> "$private/demo-containers"
      fi
    done
    # La lista ya contiene todos los contenedores para recuperarse de un fallo intermedio.
    phase=maintenance
    while IFS= read -r id; do docker stop --time 20 "$id" >> "$private/maintenance.log" 2>&1; done < "$private/demo-containers"
    # Reservar primero la IP fija de la pasarela, antes de asignaciones dinamicas.
    phase=gateway
    "${dc[@]}" up -d web > "$private/web.log" 2>&1
    phase=database
    "${dc[@]}" up -d --wait db mailpit > "$private/start.log" 2>&1
    "${dc[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "COMMENT ON DATABASE academia_v00_test IS '$marker_prefix:$run'" > "$private/marker.log" 2>&1
    phase=fixtures
    "${dc[@]}" run -T --rm --no-deps runner -c "$fixtures_command" > "$private/prepare.log" 2>&1
    phase=api
    "${dc[@]}" up -d --wait api > "$private/api.log" 2>&1
    phase=monitor
    systemd-run --quiet --unit "medix-load-monitor-$run" /bin/bash "$harness_dir/vm.sh" watch "$run"
    trap - EXIT
    echo '{"prepared":true}'
    ;;
  *) echo 'Accion no permitida.' >&2; exit 1 ;;
esac
