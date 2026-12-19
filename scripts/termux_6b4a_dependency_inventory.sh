#!/data/data/com.termux/files/usr/bin/bash
# Read-only dependency and recovery relationship inventory for 6B.4A.
set -euo pipefail
umask 077
OUT="$HOME/storage/downloads/offgrid-6b4a-dependency-inventory.txt"
[[ ! -e "$OUT" ]] || { echo "Refusing to overwrite existing inventory: $OUT" >&2; exit 2; }
exec >"$OUT" 2>&1
echo "DEPENDENCY_INVENTORY_START=$(date -Iseconds)"
echo "STORAGE_ALIASES"
for path in "$HOME/storage/shared" "$HOME/storage/external-1" "$HOME/storage/dcim" "$HOME/storage/downloads" /storage/emulated/0 /storage/FF72-BBDE; do
  [[ -e "$path" || -L "$path" ]] || { echo "ABSENT=$path"; continue; }
  echo "PATH=$path RESOLVED=$(readlink -f "$path" 2>/dev/null || true)"
  df -h "$path" 2>&1 | tail -n 1
done
echo "PRODUCTION_SOURCE_REFERENCES"
for path in "$HOME"/nomad-src-*; do
  [[ -L "$path" ]] || continue
  echo "SYMLINK=$path TARGET=$(readlink -f "$path" 2>/dev/null || true)"
done
for proc in /proc/[0-9]*; do
  pid=${proc##*/}; cwd=$(readlink -f "$proc/cwd" 2>/dev/null || true)
  case "$cwd" in "$HOME"/nomad-src-*/*) echo "SOURCE_PROCESS_PID=$pid CWD=$cwd" ;; esac
done
echo "SOURCE_DEPENDENCY_SUBTREES"
for path in "$HOME"/nomad-src-m2b/admin/node_modules "$HOME"/nomad-src-m2b-0401f53/admin/node_modules "$HOME"/nomad-src-m2b-8738e9e/admin/node_modules "$HOME"/nomad-src-rb6-9fdab0d/admin/node_modules "$HOME"/nomad-src-ai-a35452f/admin/node_modules "$HOME"/nomad-src-ai-a35452f/admin/build "$HOME"/nomad-src-ai-a35452f/admin/public/assets; do
  [[ -e "$path" || -L "$path" ]] || continue
  if [[ -L "$path" ]]; then echo "DEPENDENCY_LINK=$path TARGET=$(readlink -f "$path" 2>/dev/null || true)"; fi
  du -sk "$path" 2>&1 || true
done
echo "ISOLATED_RUNTIME_IDENTITIES_AND_JOURNALS"
for root in "$HOME"/offgrid-update-6b3a-*; do
  [[ -d "$root" && ! -L "$root" ]] || continue
  echo "RUNTIME=$root"
  for rel in offgrid-runtime.json .offgrid-isolated-test.json; do
    file="$root/$rel"
    [[ -f "$file" && ! -L "$file" ]] || { echo "MARKER=$rel absent"; continue; }
    python3 - "$file" "$rel" <<'PY'
import json,pathlib,sys
p=pathlib.Path(sys.argv[1]);name=sys.argv[2];d=json.loads(p.read_text())
keys=('format','runtimeId','canonicalRoot','mode','productionTargetingDisabled','isolatedAndroidTestOnly','fixtureOnly','installType','revision','activePointer','databasePath','configPath')
print('MARKER='+name+' '+json.dumps({k:d[k] for k in keys if k in d},sort_keys=True))
PY
  done
  for rel in current source/active; do
    path="$root/$rel"
    [[ -L "$path" ]] && echo "ACTIVE_POINTER=$path TARGET=$(readlink -f "$path" 2>/dev/null || true)"
  done
  for rel in releases update update/transactions shared test-fixtures; do
    path="$root/$rel"
    [[ -e "$path" ]] && du -sk "$path" 2>&1 || true
  done
  if [[ -d "$root/update/transactions" ]]; then
    for tx in "$root"/update/transactions/*.json; do
      [[ -f "$tx" && ! -L "$tx" ]] || continue
      python3 - "$tx" <<'PY'
import json,pathlib,sys
d=json.loads(pathlib.Path(sys.argv[1]).read_text())
keys=('updateId','phase','installType','previousRevision','proposedRevision','schemaBefore','schemaAfter','migrationStarted','createdAt','updatedAt','completedAt','finalCheckpoint')
out={k:d[k] for k in keys if k in d}
if isinstance(out.get('finalCheckpoint'),dict):
 c=out['finalCheckpoint'];out['finalCheckpoint']={k:c[k] for k in ('path','databaseBytes','schemaVersion') if k in c}
print('TRANSACTION='+json.dumps(out,sort_keys=True))
PY
    done
  fi
done
echo "PROTECTED_PRODUCTION_PATHS"
for path in "$HOME/nomad-m2b" "$HOME/nomad-m2b/data/nomad.db" "$HOME/nomad-m2b/backups" "$HOME/nomad-m2b/config" "$HOME/nomad-m2b/kolibri"; do
  [[ -e "$path" ]] && du -sk "$path" 2>&1 || true
done
echo "DEPENDENCY_INVENTORY_END=$(date -Iseconds)"
df -Pk "$HOME" | tail -n 1
