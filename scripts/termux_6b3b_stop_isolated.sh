#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
DL="$HOME/storage/downloads"
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
PORT=18087
exec > "$DL/offgrid-6b3b-stop.txt" 2>&1
[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]]
[[ -d "$ROOT" && ! -L "$ROOT" && -f "$ROOT/.offgrid-isolated-test.json" ]]
source "$ROOT/config/runtime.env"
[[ "$(readlink -f "$ROOT/current")" == "$ROOT/releases/6b3b-test-a9c10d2" ]]
bash "$ROOT/supervisor/nomad_termux.sh" status
bash "$ROOT/supervisor/nomad_termux.sh" stop
for attempt in {1..8}; do
  if ! curl -fsS --max-time 1 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then break; fi
  sleep 1
done
if curl -fsS --max-time 1 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
  echo "ERROR: isolated application still responds after managed stop."
  exit 20
fi
if redis-cli -h 127.0.0.1 -p 16382 ping >/dev/null 2>&1; then
  echo "ERROR: isolated Redis still responds after managed stop."
  exit 21
fi
for role in web worker redis; do
  [[ ! -f "$ROOT/run/core/$role.pid" ]] || { echo "ERROR: managed $role pid record remains."; exit 22; }
done
python3 - <<'PY'
import json,os,pathlib,sqlite3
r=pathlib.Path(os.environ['NOMAD_HOME']).resolve(strict=True)
d=json.loads((r/'offgrid-runtime.json').read_text()); assert d['revision']=='6b3b-test-a9c10d2'
tx=json.loads((r/'update/transactions/26a0ef2f-dd82-4ac8-944d-88ed58f57213.json').read_text()); assert tx['phase']=='complete'
assert (r/'releases/85f4c82d27f029b8990f8556a549f9def9fd72f2').is_dir()
assert pathlib.Path(tx['finalCheckpoint']['path']).is_absolute() is False
cp=r/tx['finalCheckpoint']['path']/'database.sqlite'; c=sqlite3.connect(f'file:{cp}?mode=ro',uri=True)
assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok'; c.close()
db=(r/d['databasePath']).resolve(strict=True); c=sqlite3.connect(f'file:{db}?mode=ro',uri=True)
assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok'; c.close()
print('RETAINED=updated runtime, active pointer, prior release, complete transaction, paired checkpoint, database and synthetic fixtures')
PY
echo "ISOLATED_SERVICES=stopped by managed supervisor; web HTTP health and Redis unavailable; no app PID records remain"
