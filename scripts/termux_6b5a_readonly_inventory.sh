#!/data/data/com.termux/files/usr/bin/bash
# Read-only production compatibility and storage inventory for Milestone 6B.5A.
set -uo pipefail
umask 077
OUT="$HOME/storage/downloads/offgrid-6b5a-production-inventory.txt"
[[ ! -e "$OUT" ]] || { echo "Refusing to overwrite $OUT" >&2; exit 2; }
exec >"$OUT" 2>&1

echo "CAPTURED=$(date -Iseconds)"
echo "TERMUX_HOME=$HOME"
echo "NODE_VERSION=$(node --version 2>/dev/null || echo unavailable)"
echo "NODE_PATH=$(command -v node 2>/dev/null || echo unavailable)"
echo "NPM_VERSION=$(npm --version 2>/dev/null || echo unavailable)"
echo "REDIS_VERSION=$(redis-server --version 2>/dev/null | cut -d' ' -f1-2 || echo unavailable)"
echo "SPACE_BEFORE"
df -Pk "$HOME" /storage/emulated/0 /storage/FF72-BBDE 2>&1 || true

# Read simple assignments without sourcing the shell file. Never print secrets.
ENVFILE="$HOME/.nomad_env"
echo "ENV_FILE=$ENVFILE exists=$([[ -f "$ENVFILE" ]] && echo yes || echo no)"
CONFIGURED_HOME=''
if [[ -f "$ENVFILE" ]]; then
  while IFS= read -r line; do
    line=${line#export }
    case "$line" in
      NOMAD_HOME=*)
        value=${line#NOMAD_HOME=}
        value=${value%$'\r'}
        value=${value#\"}; value=${value%\"}
        value=${value#\'}; value=${value%\'}
        value=${value//\$HOME/$HOME}
        [[ "$value" == '~/'* ]] && value="$HOME/${value#~/}"
        CONFIGURED_HOME="$value"
        ;;
    esac
  done < "$ENVFILE"
fi
[[ -n "$CONFIGURED_HOME" ]] || CONFIGURED_HOME="$HOME/nomad"
PROD="$CONFIGURED_HOME"
echo "CONFIGURED_NOMAD_HOME=$PROD"
echo "PRODUCTION_ROOT_CANONICAL=$(realpath -m "$PROD" 2>/dev/null || echo unresolved)"
echo "PRODUCTION_ROOT_LINK=$(readlink "$PROD" 2>/dev/null || echo none)"
echo "ENV_ASSIGNMENT_NAMES=$(sed -nE 's/^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=.*/\2/p' "$ENVFILE" 2>/dev/null | sed -E '/(KEY|PASS|SECRET|TOKEN|CREDENTIAL)/Id' | sort -u | tr '\n' ',')"
for f in "$PROD" "$PROD/current" "$PROD/active" "$PROD/config" "$PROD/data" "$PROD/redis" "$PROD/services" "$PROD/backups" "$PROD/update"; do
  if [[ -e "$f" || -L "$f" ]]; then
    echo "PATH $(ls -ld "$f" 2>/dev/null) REAL=$(realpath "$f" 2>/dev/null || echo unresolved)"
  else echo "ABSENT=$f"; fi
done

echo "PRODUCTION_ROOT_ENTRIES"
find "$PROD" -mindepth 1 -maxdepth 2 -printf '%y %p %s bytes\n' 2>/dev/null | sort | head -500
echo "PRODUCTION_SCOPED_SIZES_KIB"
du -sk "$PROD" "$PROD/releases" "$PROD/update" "$PROD/backups" "$PROD/services" "$PROD/data" "$PROD/redis" 2>&1 || true

echo "SOURCE_CHECKOUTS"
for d in "$HOME"/nomad-src-*; do
  [[ -d "$d" ]] || continue
  rev=$(git -C "$d" rev-parse --short=12 HEAD 2>/dev/null || echo git-unavailable)
  branch=$(git -C "$d" branch --show-current 2>/dev/null || echo branch-unavailable)
  echo "SOURCE=$d REAL=$(realpath "$d") REV=$rev BRANCH=$branch"
  [[ -d "$d/admin/node_modules" ]] && echo "SOURCE_DEPS=$(realpath "$d/admin/node_modules")"
  [[ -d "$d/admin/build" ]] && du -sk "$d/admin/build" "$d/admin/node_modules" 2>/dev/null || true
  du -sk "$d" 2>/dev/null || true
done

echo "APP_KEY_SOURCE_METADATA_ONLY"
for f in "$PROD/config/app-key" "$PROD/.env" "$HOME/.env"; do
  if [[ -f "$f" ]]; then
    if [[ "$f" == */app-key ]]; then printf 'APP_KEY_FILE=%s mode=%s bytes=%s (contents and fingerprint withheld)\n' "$f" "$(stat -c %a "$f" 2>/dev/null)" "$(wc -c < "$f" | tr -d ' ')"
    else echo "CONFIG_FILE_EXISTS=$f (contents withheld)"; fi
  fi
done

echo "PROCESSES_SAFE_FIELDS"
for p in $(pgrep -f 'node|redis-server|llama-server|kiwix-serve|kolibri|copyparty|plex' 2>/dev/null || true); do
  [[ -r "/proc/$p/cmdline" ]] || continue
  exe=$(readlink "/proc/$p/exe" 2>/dev/null || echo unavailable)
  cwd=$(readlink "/proc/$p/cwd" 2>/dev/null || echo unavailable)
  comm=$(cat "/proc/$p/comm" 2>/dev/null || echo unavailable)
  echo "PID=$p COMM=$comm EXE=$exe CWD=$cwd"
done

echo "DB_READ_ONLY_CHECK"
DB="$PROD/data/nomad.db"
if [[ -f "$DB" ]]; then
  ls -l "$DB" "$DB-wal" "$DB-shm" 2>/dev/null || true
  python - "$DB" <<'PY'
import sqlite3,sys,os
p=sys.argv[1]
try:
 c=sqlite3.connect('file:'+p+'?mode=ro',uri=True,timeout=2)
 print('SQLITE_INTEGRITY='+str(c.execute('pragma integrity_check').fetchone()[0]))
 tables=[r[0] for r in c.execute("select name from sqlite_master where type='table' order by name")]
 print('SQLITE_TABLES='+','.join(tables))
 if 'adonis_schema' in tables:
  print('MIGRATION_LEDGER_ROWS='+str(c.execute('select count(*) from adonis_schema').fetchone()[0]))
 print('STORAGE_ASSIGNMENT_ROW_COUNTS='+','.join(f'{t}:{c.execute("select count(*) from "+chr(34)+t+chr(34)).fetchone()[0]}' for t in tables if any(k in t.lower() for k in ('storage','service','setting'))))
 c.close()
except Exception as e: print('SQLITE_READ_ONLY_ERROR='+type(e).__name__+': '+str(e))
PY
else echo "DATABASE_NOT_AT_EXPECTED_PATH=$DB"; fi

echo "ACTIVE_RUNTIME_PROCESS_RELEASES"
for p in $(pgrep -f 'node.*server|node.*ace' 2>/dev/null || true); do
  cwd=$(readlink "/proc/$p/cwd" 2>/dev/null || true)
  echo "APP_PROCESS=$p CWD=$cwd"
  for f in "$cwd/build/release.json" "$cwd/release.json" "$cwd/build/offgrid-build.json" "$cwd/package.json"; do
    [[ -f "$f" ]] || continue
    node - "$f" <<'JS'
const fs=require('fs');try{const x=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));for(const k of ['gitRevision','applicationVersion','version','name'])if(x[k]!==undefined)console.log('RELEASE_META_'+k+'='+x[k])}catch{}
JS
    [[ "$f" == */package.json ]] && break
  done
done
echo "HEALTH=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 4 http://127.0.0.1:8080/api/health 2>/dev/null || echo unavailable)"
echo "BACKUP_AND_CHECKPOINT_CANDIDATES"
for d in "$PROD/backups" "$PROD/update/checkpoints" "$PROD/update/transactions" "$HOME"; do
  [[ -d "$d" ]] || continue
  case "$d" in "$HOME") find "$d" -maxdepth 2 -type f \( -iname '*backup*' -o -iname '*checkpoint*' -o -iname '*snapshot*' -o -name 'offgrid-*.tar*' \) -printf '%p %s bytes %TY-%Tm-%TdT%TH:%TM\n' 2>/dev/null | head -200 ;; *) find "$d" -maxdepth 3 -type f -printf '%p %s bytes %TY-%Tm-%TdT%TH:%TM\n' 2>/dev/null | head -300 ;; esac
done
echo "STORAGE_ROOT_CANDIDATES"
for d in "$HOME"/nomad-src-* "$HOME/nomad-m2b" "$HOME"/offgrid-update-* "$HOME"/offgrid-*; do
  [[ -e "$d" ]] || continue
  case "$d" in */storage/*|*/.cache/*) continue ;; esac
  du -sk "$d" 2>/dev/null || true
done
echo "OPTIONAL_SERVICE_PATHS"
for base in "$PROD/services" "$HOME/nomad-m2b/services" "$HOME"/nomad-src-*/services; do
  [[ -d "$base" ]] || continue
  find "$base" -mindepth 1 -maxdepth 3 \( -type f -o -type l \) -printf '%y %p %s bytes link=%l\n' 2>/dev/null | grep -Ei 'kiwix|map|cyberchef|llama|emulator|translat|foliate|copyparty|plex|kolibri|zim|version|package|current' | head -300
  du -sk "$base" 2>/dev/null || true
done
echo "SPACE_AFTER"
df -Pk "$HOME" /storage/emulated/0 /storage/FF72-BBDE 2>&1 || true
echo "FINISHED=$(date -Iseconds)"
