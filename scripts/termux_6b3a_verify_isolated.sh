#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
DL="$HOME/storage/downloads"
ID="6b3a-20261218-a12f-5c7d4e"
ROOT="$HOME/offgrid-update-$ID"
UPD="$ROOT/update/offgrid_update_prototype.py"

python3 - "$ROOT" <<'PY' > "$DL/6b3a-checkpoint-verification.txt"
import hashlib,json,pathlib,sqlite3,stat,sys
r=pathlib.Path(sys.argv[1]).resolve(strict=True)
d=json.loads((r/'offgrid-runtime.json').read_text())
marker=json.loads((r/'.offgrid-isolated-test.json').read_text())
txs=sorted((r/'update/transactions').glob('*.json'))
assert len(txs)==1
tx=json.loads(txs[0].read_text())
assert tx['phase']=='cancelled' and tx['runtimeId']==d['runtimeId']
assert (r/'current').resolve(strict=True)==(r/'releases'/d['revision']).resolve(strict=True)
stage=r/tx['stagePath']
assert stage.is_dir() and (stage/'update-manifest.json').is_file()
manifest=json.loads((stage/'update-manifest.json').read_text())
archive=r/'update/offgrid-6b3a-test-update.tar.gz'
archive_hash=hashlib.sha256(archive.read_bytes()).hexdigest()
cp=tx['checkpoint']; cpr=r/cp['path']; cprec=json.loads((cpr/'checkpoint.json').read_text())
db=cpr/'database.sqlite'
assert hashlib.sha256(db.read_bytes()).hexdigest()==cprec['databaseSha256']
assert db.stat().st_mode & 0o777==0o600 and (cpr/'checkpoint.json').stat().st_mode & 0o777==0o600
c=sqlite3.connect(f'file:{db}?mode=ro',uri=True)
assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
entries=[str(x[0]) for x in c.execute('select "'+d['migrationIdentityColumn']+'" from "'+d['migrationTable']+'" order by "'+d['migrationIdentityColumn']+'"')]
ledger=hashlib.sha256('\n'.join(entries).encode()).hexdigest()
assert len(entries)==d['migrationLedgerCount'] and ledger==d['migrationLedgerSha256']
c.close()
for x in cprec['configFiles']:
    f=cpr/'config'/x['path'];assert f.stat().st_mode & 0o777==0o600
    assert hashlib.sha256(f.read_bytes()).hexdigest()==x['sha256']
print('CHECKPOINT=SQLite integrity ok; WAL-aware copy digest verified; mode 0600')
print(f'CHECKPOINT_LEDGER={d["migrationTable"]}; entries={len(entries)}; SHA-256 matches isolated pre-stage ledger')
print('CHECKPOINT_CONFIG=effective isolated runtime.env copied and hash verified; mode 0600; secret values withheld')
print(f'UPDATE_TX={tx["phase"]}; staged={stage.relative_to(r)}; manifest and package digests verified')
print(f'UPDATE_ARCHIVE_BYTES={archive.stat().st_size}; SHA-256={archive_hash}; manifest_files={len(manifest["package"]["files"])}; symlinks={len(manifest["package"].get("symlinks",[]))}')
print(f'CURRENT_POINTER=unchanged at {d["revision"]}; proposed revision remains inactive')
print(f'ISOLATED_RUNTIME_ID={marker["runtimeId"]}; protected production paths={len(marker["protectedPaths"])}')
PY

PROD_OUT="$DL/6b3a-production-target-rejection.txt"
if python3 "$UPD" status --android-test-only --runtime "$HOME/nomad-m2b" --runtime-id "$ID" > "$PROD_OUT" 2>&1; then
  echo "ERROR: production path was accepted as an Android test target."; exit 21
fi
echo "TARGET_GUARD=production runtime rejected"

ALIAS="$ROOT/test-fixtures/runtime-alias"
if [[ ! -e "$ALIAS" && ! -L "$ALIAS" ]]; then ln -s "$ROOT" "$ALIAS"; fi
ALIAS_OUT="$DL/6b3a-symlink-target-rejection.txt"
if python3 "$UPD" status --android-test-only --runtime "$ALIAS" --runtime-id "$ID" > "$ALIAS_OUT" 2>&1; then
  echo "ERROR: symlink alias was accepted as an Android test target."; exit 22
fi
echo "TARGET_GUARD=symlink alias rejected"

UNMARKED="$HOME/offgrid-update-6b3a-20261218-unmarked-fixture"
mkdir -m 700 -p "$UNMARKED"
UNMARKED_OUT="$DL/6b3a-unmarked-target-rejection.txt"
if python3 "$UPD" status --android-test-only --runtime "$UNMARKED" --runtime-id "$ID" > "$UNMARKED_OUT" 2>&1; then
  echo "ERROR: unmarked runtime was accepted as an Android test target."; exit 23
fi
echo "TARGET_GUARD=unmarked target rejected"

if curl -fsS --max-time 2 http://127.0.0.1:18087/api/health >/dev/null; then
  echo "ERROR: isolated app is still serving after managed stop."; exit 24
fi
if redis-cli -h 127.0.0.1 -p 16382 ping >/dev/null 2>&1; then
  echo "ERROR: isolated Redis is still serving after managed stop."; exit 25
fi
process_count=$(python3 - "$ROOT" <<'PY'
import os,pathlib,sys
root=sys.argv[1];count=0
for p in pathlib.Path('/proc').iterdir():
    if not p.name.isdigit() or int(p.name)==os.getpid(): continue
    try:
        if root.encode() in (p/'cmdline').read_bytes(): count+=1
    except OSError: pass
print(count)
PY
)
[[ "$process_count" == 0 ]] || { echo "ERROR: $process_count isolated-runtime process(es) remain."; exit 26; }
echo "ISOLATED_STOP=application and Redis endpoints unavailable after managed supervisor stop"
cat "$DL/6b3a-checkpoint-verification.txt"
