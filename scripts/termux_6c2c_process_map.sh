#!/data/data/com.termux/files/usr/bin/bash
set -eu
export LC_ALL=C

OUT="/storage/emulated/0/Download/offgrid-6c2c-process-map.txt"

{
  echo "OFFGRID 6C.2C sanitized process/config map"
  date -Iseconds
  for pid in "$@"; do
    proc="/proc/$pid"
    [ -d "$proc" ] || { echo "pid=$pid unavailable"; continue; }
    echo "pid=$pid"
    echo "uid=$(awk '/^Uid:/ {print $2}' "$proc/status" 2>/dev/null || echo inaccessible)"
    echo "comm=$(cat "$proc/comm" 2>/dev/null || echo inaccessible)"
    echo "exe=$(readlink -f "$proc/exe" 2>/dev/null || echo inaccessible)"
    echo "cwd=$(readlink -f "$proc/cwd" 2>/dev/null || echo inaccessible)"
    argv0=$(tr '\000' '\n' < "$proc/cmdline" 2>/dev/null | sed -n '1p')
    case "$argv0" in
      "$HOME"/nomad-m2b/kolibri/venv-*/bin/python*)
        echo "kolibri_argv0=$argv0"
        "$argv0" -m pip show kolibri 2>/dev/null | grep -E '^(Name|Version):' || true
        ;;
      *)
        case "$(tr '\000' ' ' < "$proc/cmdline" 2>/dev/null || true)" in
          *" -m kolibri "*|*" kolibri start "*) echo "kolibri_module_command=yes" ;;
        esac
        ;;
    esac
    echo "safe_environment:"
    tr '\000' '\n' < "$proc/environ" 2>/dev/null | grep -E '^(NOMAD_HOME|NOMAD_CONFIG_PATH|NOMAD_LOG_PATH|NOMAD_STORAGE_PATH|DB_FILENAME|NODE_ENV|PORT|HOST|KOLIBRI_HOME|KOLIBRI_URL_PATH_PREFIX|KOLIBRI_PORT)=' || true
  done
  echo
  if command -v redis-cli >/dev/null 2>&1; then
    for port in 6379 16379; do
      if redis-cli -h 127.0.0.1 -p "$port" ping >/dev/null 2>&1; then
        echo "redis_port=$port sanitized_config:"
        for key in dir appendonly appendfilename dbfilename port; do
          redis-cli -h 127.0.0.1 -p "$port" config get "$key" 2>/dev/null | sed -n '2p'
        done
      fi
    done
  fi
  echo
  echo
  echo "Production/isolation boundary checks:"
  prod="$HOME/nomad-m2b"
  iso="$HOME/offgrid-5j4a-isolated-f41bb00"
  echo "prod_root=$(readlink -f "$prod" 2>/dev/null || echo missing)"
  echo "iso_root=$(readlink -f "$iso" 2>/dev/null || echo missing)"
  [ -f "$prod/config/app-key" ] && [ -f "$iso/config/app-key" ] && {
    if cmp -s "$prod/config/app-key" "$iso/config/app-key"; then echo "app_key_equal=yes"; else echo "app_key_equal=no"; fi
  }
  [ -f "$prod/data/nomad.db" ] && [ -f "$iso/data/nomad.db" ] && {
    echo "database_files_are_distinct_paths=$( [ "$(readlink -f "$prod/data/nomad.db")" != "$(readlink -f "$iso/data/nomad.db")" ] && echo yes || echo no )"
    ls -l "$prod/data/nomad.db" "$iso/data/nomad.db" | awk '{print $5, $9}'
  }
  for root in "$iso"/releases/*; do
    [ -d "$root" ] || continue
    echo "isolated_release=$root"
    if [ -f "$root/release.json" ]; then
      node -e 'const r=require(process.argv[1]); for (const k of ["gitRevision","version","platform","architecture","nodeMajor","nativeModuleAbi"]) if (r[k]!==undefined) console.log(`${k}=${r[k]}`)' "$root/release.json" 2>&1 || true
    fi
    if [ -f "$root/node_modules/better-sqlite3/package.json" ]; then
      (cd "$root" && node - "$iso/data/nomad.db" <<'NODE'
const Database = require('better-sqlite3');
const db = new Database(process.argv[2], { readonly: true, fileMustExist: true });
console.log(`sqlite_integrity=${db.pragma('integrity_check', { simple: true })}`);
console.log(`sqlite_user_version=${db.pragma('user_version', { simple: true })}`);
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='adonis_schema'").all();
console.log(`migration_rows=${tables.length ? db.prepare('SELECT COUNT(*) AS n FROM adonis_schema').get().n : 'ledger-not-found'}`);
db.close();
NODE
      ) 2>&1 || true
      break
    fi
  done
  echo "isolated_health:"
  node -e 'fetch("http://127.0.0.1:18080/api/health",{signal:AbortSignal.timeout(3000)}).then(async r=>console.log(`http=${r.status} body=${(await r.text()).slice(0,100)}`)).catch(e=>console.log(`unavailable=${e.name}`))' 2>&1 || true
  echo "Isolated root entries (config/sessions filenames deliberately omitted):"
  find "$iso" -maxdepth 3 -path "$iso/config/sessions" -prune -o \( -type d -o -type f \) -print 2>/dev/null | sort | head -n 100
} > "$OUT" 2>&1

ls -l "$OUT"
wc -l "$OUT"
head -n 20 "$OUT"
