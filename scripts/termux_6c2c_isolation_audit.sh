#!/data/data/com.termux/files/usr/bin/bash
set -eu
export LC_ALL=C

OUT="/storage/emulated/0/Download/offgrid-6c2c-isolation-audit.txt"
HOME_ROOT="$HOME"
PROD="$HOME/nomad-m2b"
ISO="$HOME/offgrid-5j4a-isolated-f41bb00"

{
  echo "OFFGRID 6C.2C.1 targeted read-only isolation audit"
  date -Iseconds
  node --version 2>&1 || true
  df -k "$HOME" "$HOME/storage/shared" "$HOME/storage/external-1" 2>&1 || true
  echo "production_runtime_selector:"
  for f in "$HOME/.nomad_env" "$PROD/config/runtime.env"; do
    if [ -f "$f" ]; then
      echo "file=$f exists=yes"
      grep -E '^(NOMAD_HOME|NOMAD_STORAGE_PATH|NOMAD_CONFIG_PATH|NOMAD_LOG_PATH|DB_FILENAME|HOST|PORT|NODE_ENV|KOLIBRI_HOME|KOLIBRI_URL_PATH_PREFIX)=' "$f" 2>/dev/null || true
    fi
  done
  echo "listeners:"
  ss -ltn 2>&1 | sed -E 's/(users:\(\([^)]*\)\))/<owner-redacted>/' || true
  echo "production_health:"
  node -e 'fetch("http://127.0.0.1:8080/api/health",{signal:AbortSignal.timeout(3000)}).then(async r=>console.log(`http=${r.status} body=${(await r.text()).slice(0,100)}`)).catch(e=>console.log(`unavailable=${e.name}`))' 2>&1 || true
  echo "isolated_health:"
  node -e 'fetch("http://127.0.0.1:18080/api/health",{signal:AbortSignal.timeout(3000)}).then(async r=>console.log(`http=${r.status} body=${(await r.text()).slice(0,100)}`)).catch(e=>console.log(`unavailable=${e.name}`))' 2>&1 || true
  echo "roots:"
  for root in "$PROD" "$ISO" "$HOME"/offgrid-* "$HOME"/nomad-6c2c*; do
    [ -e "$root" ] || continue
    echo "root=$root real=$(readlink -f "$root" 2>/dev/null || true)"
  done
  echo "isolated_config_files:"
  find "$ISO/config" -maxdepth 2 -type f ! -path '*/sessions/*' -printf '%f %s bytes\n' 2>/dev/null | sort || true
  echo "isolated_storage_registry_summary:"
  node - "$ISO/config/storage-locations.json" <<'NODE'
const fs=require('node:fs');
try {
 const raw=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const rows=Array.isArray(raw)?raw:(raw.locations||raw.storageLocations||[]);
 console.log(`assignment_rows=${rows.length}`);
 for(const x of rows) console.log(`assignment=${String(x.id||x.category||x.kind||'unknown')} path_present=${Boolean(x.path||x.root||x.mountPath)}`);
} catch { console.log('registry=unavailable-or-unrecognized'); }
NODE
  echo "isolated_db_counts_no_values:"
  release=$(find "$ISO/releases" -mindepth 1 -maxdepth 1 -type d | sort | head -n 1)
  if [ -n "$release" ] && [ -f "$release/node_modules/better-sqlite3/package.json" ]; then
    (cd "$release" && node - "$ISO/data/nomad.db" <<'NODE'
const Database=require('better-sqlite3');
const db=new Database(process.argv[2],{readonly:true,fileMustExist:true});
console.log(`integrity=${db.pragma('integrity_check',{simple:true})}`);
for(const t of ['adonis_schema','native_notes','native_notes_tags','custom_service_cards','storage_locations','ai_conversations']) {
 try { console.log(`${t}_rows=${db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n}`); } catch { console.log(`${t}_rows=table-not-present`); }
}
db.close();
NODE
    ) 2>&1 || true
  fi
  echo "redis_queue_summary_no_job_ids_or_values:"
  for port in 6379 16379; do
    if redis-cli -h 127.0.0.1 -p "$port" ping >/dev/null 2>&1; then
      echo "redis_port=$port"
      for queue in downloads model-downloads service-updates embeddings; do
        for suffix in wait active delayed failed completed; do
          key="bull:${queue}:${suffix}"
          n=$(redis-cli -h 127.0.0.1 -p "$port" llen "$key" 2>/dev/null || echo unavailable)
          [ "$n" = 0 ] || echo "${queue}_${suffix}_count=$n"
        done
      done
      redis-cli -h 127.0.0.1 -p "$port" config get dir appendonly appendfilename dbfilename port 2>/dev/null | awk 'NR%2==0 {print "redis_config=" $0}'
    fi
  done
  echo "kolibri_and_optional_services:"
  for proc in /proc/[0-9]*; do
    [ -d "$proc" ] || continue
    pid=${proc##*/}; name=$(cat "$proc/comm" 2>/dev/null || true)
    case "$name" in
      python|python3)
        cwd=$(readlink -f "$proc/cwd" 2>/dev/null || true)
        case "$cwd" in *kolibri*|*copyparty*) echo "pid=$pid name=$name cwd=$cwd" ;; esac
        argv0=$(tr '\000' '\n' < "$proc/cmdline" 2>/dev/null | sed -n '1p')
        case "$argv0" in "$PROD"/kolibri/venv-*/bin/python*) "$argv0" -m pip show kolibri 2>/dev/null | grep -E '^(Name|Version):' | tr '\n' ' '; echo " pid=$pid active_python=$argv0" ;; esac
        ;;
    esac
  done
  echo "qdrant_command=$(command -v qdrant || echo absent)"
  echo "qdrant_listener=$(ss -ltn 2>/dev/null | grep -E '(:6333|:6334)( |$)' | wc -l | tr -d ' ')"
  echo "isolated_external_content_paths:"
  for path in "$ISO"/data/models "$ISO"/data/maps/pmtiles "$ISO"/data/zim "$ISO"/data/books; do
    [ -e "$path" ] && du -sk "$path" 2>/dev/null | awk -v p="$path" '{print p " size_kib=" $1}' || true
  done
  echo "end"
} > "$OUT" 2>&1
ls -l "$OUT"
wc -l "$OUT"
head -n 16 "$OUT"
