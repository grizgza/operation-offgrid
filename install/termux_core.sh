#!/usr/bin/env bash
# Preliminary native ARM64 core bootstrap.
set -euo pipefail
umask 077

fail() { printf 'N.O.M.A.D.: %s\n' "$*" >&2; exit 1; }

[[ -n ${PREFIX:-} ]] && command -v termux-info >/dev/null && command -v getprop >/dev/null ||
  fail 'Open an official Termux installation on Android.'
[[ $(dpkg --print-architecture) == aarch64 && $(uname -m) == aarch64 ]] ||
  fail 'This bootstrap requires an ARM64 Termux userspace.'
[[ $(id -u) != 0 ]] || fail 'Run as the regular Termux user.'

action=${1:-status}
restart_token=${2:-}
case "$action" in
  install|rebuild|admin-setup|start|stop|restart|status|diagnostics) ;;
  *) fail 'Usage: bash install/termux_core.sh {install|rebuild|admin-setup|start|stop|restart|status|diagnostics}' ;;
esac
if [[ $action == restart ]]; then
  [[ $restart_token =~ ^[a-f0-9]{48}$ ]] || fail 'Invalid internal restart request.'
  [[ -f ${NOMAD_HOME:-$HOME/nomad}/run/core/restart.request ]] || fail 'Restart request reservation is missing.'
  [[ $(cat "${NOMAD_HOME:-$HOME/nomad}/run/core/restart.request") == "$restart_token" ]] ||
    fail 'Restart request reservation did not match.'
fi

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$repo_dir/admin"
if [[ -f ${NOMAD_ENV_FILE:-$HOME/.nomad_env} ]]; then
  source "${NOMAD_ENV_FILE:-$HOME/.nomad_env}"
fi
export NOMAD_ENV_FILE=${NOMAD_ENV_FILE:-"$HOME/.nomad_env"}

export NODE_ENV=production NOMAD_SERVICE_BACKEND=native
export NOMAD_HOME=${NOMAD_HOME:-"$HOME/nomad"}
export NOMAD_STORAGE_PATH=${NOMAD_STORAGE_PATH:-"$NOMAD_HOME/data"}
export DB_FILENAME=${DB_FILENAME:-"$NOMAD_STORAGE_PATH/nomad.db"}
export NOMAD_LOG_PATH=${NOMAD_LOG_PATH:-"$NOMAD_STORAGE_PATH/logs"}
export NOMAD_CONFIG_PATH=${NOMAD_CONFIG_PATH:-"$NOMAD_HOME/config"}
export REDIS_HOST=${REDIS_HOST:-127.0.0.1} REDIS_PORT=${REDIS_PORT:-6379}
export PORT=${PORT:-8080}
# The persisted Command Center access settings are authoritative. The server
# resolves its bind address from that profile before opening its socket. Environment
# variables provide a migration fallback only when no saved preference exists.
export HOST=${HOST:-127.0.0.1}
export NOMAD_ALLOW_LAN

run_dir="$NOMAD_HOME/run/core"
mkdir -p "$run_dir" "$NOMAD_LOG_PATH" "$NOMAD_HOME/redis"

provision_native_llama() {
  local artifact=${NOMAD_LLAMA_RUNTIME_ARCHIVE:-}
  [[ -z $artifact ]] && return 0
  [[ -f $artifact ]] || fail 'NOMAD_LLAMA_RUNTIME_ARCHIVE was set but the archive is missing.'
  bash "$repo_dir/install/install_native_llama_termux.sh" "$artifact"
}
restart_cleanup() {
  local status=$?
  if [[ $action == restart ]]; then
    rm -f -- "$run_dir/restart.request"
    if [[ $status != 0 ]]; then
      printf '[%s] Restart failed (exit %s).\n' "$(date -Iseconds)" "$status" >> "$NOMAD_LOG_PATH/restart.log"
    fi
  fi
}
[[ $action == restart ]] && trap restart_cleanup EXIT
if [[ $action == install ]]; then
  apt update || fail 'Termux package index update failed; check the configured mirror.'
  apt full-upgrade -y || fail 'Termux full upgrade failed; resolve package errors before retrying.'
  apt install -y nodejs-lts npm redis clang make python pkg-config util-linux curl ||
    fail 'Termux prerequisites failed to install; check package candidates and storage.'
fi
command -v flock >/dev/null || fail 'Install prerequisites with pkg install util-linux, or run install.'
exec 9>"$run_dir/lock"
flock -n 9 || fail 'Another core operation is active.'

start_time() {
  local statline
  IFS= read -r statline < "/proc/$1/stat" || return 1
  statline=${statline##*) }
  awk '{print $20}' <<< "$statline"
}

running() {
  local stored_pid stored_time actual_time
  [[ -f "$run_dir/$1.pid" ]] || return 1
  read -r stored_pid stored_time < "$run_dir/$1.pid" || return 1
  [[ $stored_pid =~ ^[1-9][0-9]*$ && $stored_time =~ ^[0-9]+$ ]] || return 1
  actual_time=$(start_time "$stored_pid" 2>/dev/null) || return 1
  [[ $actual_time == "$stored_time" ]]
}

launch() {
  local role=$1 pid stamp
  shift
  running "$role" && return 0
  nohup "$@" < /dev/null >> "$NOMAD_LOG_PATH/$role.log" 2>&1 9>&- &
  pid=$!
  stamp=$(start_time "$pid" 2>/dev/null) || fail "$role failed to launch. See its log."
  printf '%s %s\n' "$pid" "$stamp" > "$run_dir/$role.pid.tmp"
  mv -f -- "$run_dir/$role.pid.tmp" "$run_dir/$role.pid"
}

stop() {
  local role=$1 pid stamp
  if running "$role"; then
    read -r pid stamp < "$run_dir/$role.pid"
    if [[ $(start_time "$pid" 2>/dev/null || true) == "$stamp" ]]; then
      if ! kill -TERM "$pid" 2>/dev/null && running "$role"; then fail "Could not stop $role."; fi
    fi
    for ((attempt=0; attempt<15; attempt++)); do
      running "$role" || break
      sleep 1
    done
    running "$role" && fail "$role is still shutting down. Check its log and retry stop."
  fi
  rm -f -- "$run_dir/$role.pid"
}

redis_ready() { [[ $(redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping 2>/dev/null) == PONG ]]; }
web_ready() {
  local endpoint
  for endpoint in "http://127.0.0.1:$PORT" "$probe_url"; do
    if curl -fsS --max-time 2 "$endpoint/api/health" >/dev/null 2>&1; then
      reachable_url=$endpoint
      return 0
    fi
  done
  return 1
}
startup_excerpt() {
  local log_file=$1 offset=$2
  python - "$log_file" "$offset" <<'PY'
import os, re, sys
log_path, offset = sys.argv[1], int(sys.argv[2])
error = re.compile(r'duplicate route|route already exists|error|exception|failed|failure|TypeError|ReferenceError|SyntaxError|EADDRINUSE|EACCES|ENOENT|MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND', re.I)
continuation = re.compile(r'^\s+(at |Caused by:|\.{3}|[A-Za-z_$][\w.$]*:)')
secret = re.compile(r'(authorization|cookie|password|passwd|token|secret|credential|api[_-]?key)(\s*[=:]\s*)([^\s,;]+)', re.I)
query = re.compile(r'(https?://[^\s?]+)\?[^\s]+', re.I)
try:
    with open(log_path, 'r', encoding='utf-8', errors='replace') as stream:
        stream.seek(min(offset, os.path.getsize(log_path)))
        lines = stream.read().splitlines()
except OSError:
    print('No filtered startup excerpt is available for this attempt.')
    raise SystemExit(0)
def clean(line):
    line = secret.sub(r'\1\2<redacted>', line)
    line = query.sub(r'\1?<redacted>', line)
    return line[:240]
matches = []
i = 0
while i < len(lines) and len(matches) < 2:
    if error.search(lines[i]):
        matches.append(clean(lines[i]))
        j = i + 1
        while j < len(lines) and j <= i + 7 and continuation.search(lines[j]):
            matches.append(clean(lines[j]))
            j += 1
        i = j
    else:
        i += 1
if matches:
    print('Filtered startup excerpt (current attempt):')
    print('\n'.join(matches[:10]))
else:
    print('No matching error lines were logged during this startup attempt.')
PY
}
case "$HOST" in
  0.0.0.0|localhost) probe_url="http://127.0.0.1:$PORT" ;;
  ::|::1) probe_url="http://[::1]:$PORT" ;;
  *:*) probe_url="http://[$HOST]:$PORT" ;;
  *) probe_url="http://$HOST:$PORT" ;;
esac

case "$action" in
  install|rebuild)
    node -e 'if (process.platform !== "android" || process.arch !== "arm64" || process.versions.node.split(".")[0] !== "24") process.exit(1)' ||
      fail 'Install ARM64 Node 24 with pkg install nodejs-lts npm. Check node -v first.'
    if running web || running worker; then fail 'Stop the core before rebuilding.'; fi
    if [[ $action == install ]]; then
      for tool in npm redis-server redis-cli clang make python pkg-config curl; do
        command -v "$tool" >/dev/null || fail "Required Termux executable missing: $tool."
      done
      [[ -r "$PREFIX/include/node/node.h" ]] ||
        fail 'Termux Node headers are missing; reinstall nodejs-lts before building better-sqlite3.'
      export npm_config_nodedir="$PREFIX"
      npm ci --include=dev --no-audit --no-fund ||
        fail 'Dependency installation failed; check the npm output for the first native build error.'
    else
      [[ -f node_modules/typescript/package.json ]] ||
        fail 'The existing build dependencies are missing; run install.'
    fi
    npm run check:compiler ||
      fail 'The TypeScript loader failed to emit AdonisJS decorator metadata; inspect the output above.'
    node --input-type=module -e 'import Database from "better-sqlite3"; const db = new Database(":memory:"); db.close()' ||
      fail 'The required better-sqlite3 addon could not load; inspect the native compiler and linker output.'
    npm run build || fail 'Production build failed; inspect the first error above.'
    node build/ace.js migration:run --force
    node build/ace.js db:seed
    provision_native_llama
    printf 'Core built and initialized. Run start, then open the Command Center.\n'
    ;;
  admin-setup)
    node build/ace.js admin:setup
    ;;
  start)
    [[ -f build/bin/server.js ]] || fail 'Run install first.'
    if ! redis_ready; then
      [[ $REDIS_HOST == 127.0.0.1 ]] || fail 'The configured Redis server did not respond.'
      launch redis redis-server --bind 127.0.0.1 --port "$REDIS_PORT" --dir "$NOMAD_HOME/redis" --appendonly yes
      for ((attempt=0; attempt<12; attempt++)); do
        redis_ready && break
        sleep 1
      done
      redis_ready || fail "Redis did not return PONG. Check $NOMAD_LOG_PATH/redis.log."
    fi
    if ! running web; then
      for endpoint in "http://127.0.0.1:$PORT" "$probe_url"; do
        if curl -sS --max-time 2 "$endpoint/api/health" >/dev/null 2>&1; then
          fail 'The configured HTTP port already serves requests outside this bootstrap.'
        fi
      done
    fi
    web_log="$NOMAD_LOG_PATH/web.log"
    touch "$web_log"
    web_offset=$(wc -c < "$web_log")
    launch web node build/bin/server.js
    for ((attempt=0; attempt<12; attempt++)); do
      if ! running web; then
        startup_excerpt "$web_log" "$web_offset"
        fail 'Web process exited during startup.'
      fi
      web_ready && break
      sleep 1
    done
    if ! web_ready; then
      startup_excerpt "$web_log" "$web_offset"
      fail 'Web startup did not return a healthy HTTP response.'
    fi
    if [[ ${NOMAD_START_WORKER:-true} == true ]] && ! running worker; then
      worker_log="$NOMAD_LOG_PATH/worker.log"
      touch "$worker_log"
      worker_offset=$(( $(wc -c < "$worker_log") + 1 ))
      launch worker node build/ace.js queue:work --queue=downloads
      worker_ready=false
      for ((attempt=0; attempt<20; attempt++)); do
        running worker || fail "Download worker failed. Check $worker_log."
        if tail -c "+$worker_offset" "$worker_log" | grep -F 'Workers ready: downloads' >/dev/null; then
          worker_ready=true
          break
        fi
        sleep 1
      done
      [[ $worker_ready == true ]] || fail "Download worker never reported readiness. Check $worker_log."
    fi
    printf 'Core healthy at %s\n' "$reachable_url"
    ;;
  stop)
    stop worker
    stop web
    stop redis
    ;;
  restart)
    restart_log="$NOMAD_LOG_PATH/restart.log"
    exec >>"$restart_log" 2>&1
    [[ $(cat "$run_dir/restart.request" 2>/dev/null || true) == "$restart_token" ]] || fail 'Restart request reservation changed.'
    sleep 2
    printf '[%s] Restart requested.\n' "$(date -Iseconds)"
    running web || fail 'The web server is not a managed process; refusing to stop or start an untracked service.'
    had_redis=false; had_web=false; had_worker=false
    running redis && had_redis=true
    running web && had_web=true
    running worker && had_worker=true
    stop worker
    stop web
    stop redis
    if [[ $had_redis == true ]]; then
      launch redis redis-server --bind 127.0.0.1 --port "$REDIS_PORT" --dir "$NOMAD_HOME/redis" --appendonly yes
      for ((attempt=0; attempt<12; attempt++)); do redis_ready && break; sleep 1; done
      redis_ready || fail 'Redis did not return PONG after restart.'
    fi
    if [[ $had_web == true ]]; then
      web_log="$NOMAD_LOG_PATH/web.log"
      touch "$web_log"
      web_offset=$(wc -c < "$web_log")
      launch web node build/bin/server.js
      for ((attempt=0; attempt<30; attempt++)); do
        if ! running web; then
          startup_excerpt "$web_log" "$web_offset"
          fail 'Web process exited during restart.'
        fi
        web_ready && break
        sleep 1
      done
      if ! web_ready; then
        startup_excerpt "$web_log" "$web_offset"
        fail 'Web health check failed after restart.'
      fi
    fi
    if [[ $had_worker == true ]]; then
      worker_log="$NOMAD_LOG_PATH/worker.log"
      touch "$worker_log"
      worker_offset=$(( $(wc -c < "$worker_log") + 1 ))
      launch worker node build/ace.js queue:work --queue=downloads
      worker_ready=false
      for ((attempt=0; attempt<20; attempt++)); do
        running worker || fail 'Download worker failed after restart; see worker.log.'
        if tail -c "+$worker_offset" "$worker_log" | grep -F 'Workers ready: downloads' >/dev/null; then worker_ready=true; break; fi
        sleep 1
      done
      [[ $worker_ready == true ]] || fail 'Download worker did not become ready after restart.'
    fi
    printf '[%s] Restart completed successfully.\n' "$(date -Iseconds)"
    ;;
  status)
    for role in redis web worker; do
      if running "$role"; then printf '%s: running (managed)\n' "$role"; else printf '%s: no managed process\n' "$role"; fi
    done
    if web_ready; then printf 'HTTP health: ok\n'; else printf 'HTTP health: unavailable\n'; exit 1; fi
    ;;
  diagnostics)
    printf 'Android %s (API %s), %s\n' "$(getprop ro.build.version.release)" "$(getprop ro.build.version.sdk)" "$(uname -m)"
    node --version
    npm --version
    redis-server --version
    df -h "$NOMAD_HOME"
    printf 'Log directory: %s\n' "$NOMAD_LOG_PATH"
    ;;
esac
