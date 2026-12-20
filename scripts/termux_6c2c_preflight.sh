#!/data/data/com.termux/files/usr/bin/bash
set -eu
export LC_ALL=C

OUT="/storage/emulated/0/Download/offgrid-6c2c-preflight.txt"

{
  echo "OFFGRID 6C.2C read-only Termux preflight"
  date -Iseconds
  echo "uid=$(id -u)"
  echo "home=$HOME"
  echo "node=$(command -v node || true)"
  node --version 2>&1 || true
  echo "termux version: $(getprop ro.build.version.release 2>/dev/null || true)"
  echo
  echo "Storage filesystems:"
  df -k "$HOME" "$HOME/storage/shared" 2>&1 || true
  for path in "$HOME/storage/external-1" "$HOME/storage/external-2" /storage/FF72-BBDE; do
    if [ -e "$path" ]; then
      echo "path=$path resolved=$(readlink -f "$path" 2>/dev/null || true)"
      df -k "$path" 2>&1 || true
    fi
  done
  echo
  echo "Production environment file names and nonsecret runtime selectors:"
  for envfile in "$HOME/.nomad_env" "$HOME/nomad-m2b/.nomad_env" "$HOME/nomad-m2b/config/runtime.env"; do
    if [ -f "$envfile" ]; then
      echo "envfile=$envfile present"
      grep -E '^(NOMAD_HOME|NOMAD_STORAGE_PATH|NOMAD_CONFIG_PATH|NOMAD_LOG_PATH|DB_FILENAME|NOMAD_SERVICE_BACKEND)=' "$envfile" 2>/dev/null || true
    fi
  done
  echo
  echo "Known OFFGRID roots and active symlink targets:"
  for root in "$HOME/nomad-m2b" "$HOME/nomad" "$HOME/.nomad" "$HOME/nomad-6c2c" "$HOME/nomad-isolated"; do
    if [ -e "$root" ]; then
      echo "root=$root resolved=$(readlink -f "$root" 2>/dev/null || true)"
      for link in "$root/current" "$root/current-release" "$root/active"; do
        if [ -L "$link" ]; then echo "link=$link target=$(readlink -f "$link" 2>/dev/null || true)"; fi
      done
      if [ -d "$root/releases" ]; then ls -1 "$root/releases" 2>/dev/null | tail -n 12; fi
    fi
  done
  echo "Top-level nomad directories:"
  find "$HOME" -maxdepth 1 -type d -name 'nomad-*' -print 2>/dev/null | sort
  echo
  echo "Termux-visible service processes (pid, executable, cwd only):"
  for proc in /proc/[0-9]*; do
    [ -d "$proc" ] || continue
    pid=${proc##*/}
    name=$(cat "$proc/comm" 2>/dev/null || true)
    case "$name" in
      node|python|python3|kolibri|redis-server|qdrant)
        cwd=$(readlink -f "$proc/cwd" 2>/dev/null || echo inaccessible)
        exe=$(readlink -f "$proc/exe" 2>/dev/null || echo inaccessible)
        echo "$pid $name exe=$exe cwd=$cwd"
        ;;
    esac
  done
  echo
  echo "Listening sockets from proc tables (state 0A means LISTEN):"
  for table in /proc/net/tcp /proc/net/tcp6; do
    if [ -r "$table" ]; then
      echo "$table"
      awk 'NR == 1 || $4 == "0A"' "$table" 2>&1 || true
    else
      echo "$table inaccessible"
    fi
  done
  echo
  echo "Production health body and status (no response headers/cookies):"
  node -e 'fetch("http://127.0.0.1:8080/api/health",{signal:AbortSignal.timeout(3000)}).then(async r=>console.log(`http=${r.status} body=${(await r.text()).slice(0,120)}`)).catch(e=>console.log(`unavailable=${e.name}`))' 2>&1 || true
  echo
  echo "Kolibri executable and package metadata (read-only):"
  for python_path in "$HOME/nomad-m2b"/kolibri/venv-*/bin/python; do
    if [ -x "$python_path" ]; then
      echo "kolibri_python=$python_path"
      "$python_path" -m pip show kolibri 2>/dev/null | grep -E '^(Name|Version):' || true
    fi
  done
  echo "kolibri_command=$(command -v kolibri || true)"
  echo "qdrant_command=$(command -v qdrant || true)"
  echo "qdrant_listener=$(ss -ltn 2>/dev/null | grep -E '(:6333|:6334)( |$)' || true)"
  echo
  echo "Redis persistence and queue counts (no key values):"
  if command -v redis-cli >/dev/null 2>&1; then
    for port in 6379 16379; do
      if redis-cli -h 127.0.0.1 -p "$port" ping >/dev/null 2>&1; then
        echo "redis_port=$port"
        redis-cli -h 127.0.0.1 -p "$port" info persistence 2>/dev/null | grep -E '^(loading|rdb_last_bgsave_status|rdb_last_save_time|aof_enabled|aof_rewrite_in_progress|aof_current_size|aof_last_write_status):' || true
        redis-cli -h 127.0.0.1 -p "$port" info keyspace 2>/dev/null | grep -E '^db[0-9]+:' | sed -E 's/keys=[0-9]+/keys=<count>/' || true
      fi
    done
  else
    echo "redis_cli=unavailable"
  fi
  echo
  echo "No database values, APP_KEY, credentials, cookies, or application logs are emitted by this helper."
} > "$OUT" 2>&1

# Android emulated shared storage does not provide normal Unix chmod semantics;
# the report is sanitized and must remain readable for ADB retrieval.
ls -l "$OUT"
wc -l "$OUT"
head -n 12 "$OUT"
