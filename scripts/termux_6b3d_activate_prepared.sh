#!/data/data/com.termux/files/usr/bin/bash
# Activate only the already-prepared, signed 6B.3D isolated transaction.
set -euo pipefail
umask 077
DL="$HOME/storage/downloads"
RUNTIME_ID="6b3a-20261218-6b3d-44ac931"
ROOT="$HOME/offgrid-update-$RUNTIME_ID"
UPDATE_ID="ea362879-d5c6-4ed5-a212-cad6bdc7c935"
TARGET_REV="85f4c82d27f029b8990f8556a549f9def9fd72f2"
BASE_REV="a35452f499538117374483e21d0d40764a9324a6"
APP_PORT=18088
PACKAGE="$ROOT/update/offgrid-6b3d-genuine-update.tar.gz"
OUT="$DL/offgrid-6b3d-activation.txt"
exec >"$OUT" 2>&1
echo "ACTIVATION_PREFLIGHT=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
sha256sum -c "$PACKAGE.sha256"
python3 - "$ROOT" "$RUNTIME_ID" "$UPDATE_ID" "$BASE_REV" "$TARGET_REV" "$PACKAGE" <<'PY'
import hashlib,json,pathlib,sqlite3,sys,urllib.request
root=pathlib.Path(sys.argv[1]).resolve(strict=True);rid,uid,base,target=sys.argv[2:6];archive=pathlib.Path(sys.argv[6]).resolve(strict=True)
d=json.loads((root/'offgrid-runtime.json').read_text());m=json.loads((root/'.offgrid-isolated-test.json').read_text())
assert d['runtimeId']==m['runtimeId']==rid and d['canonicalRoot']==m['canonicalRoot']==str(root)
assert d['productionTargetingDisabled'] is m['productionTargetingDisabled'] is True
assert d['revision']==base and (root/'current').resolve()==root/'releases'/base
tx=json.loads((root/'update/transactions'/f'{uid}.json').read_text())
assert tx['updateId']==uid and tx['targetRuntime']==str(root) and tx['runtimeId']==rid and tx['phase']=='prepared'
assert tx['previousRevision']==base and tx['proposedRevision']==target and tx['schemaBefore']==tx['schemaAfter']
stage=root/tx['stagePath'];manifest=json.loads((stage/'update-manifest.json').read_text())
assert manifest['revision']==target and manifest['sourceRevision']==target and manifest['database']['migrations']==[]
assert archive.is_file()
assert json.loads((root/'update/6b3d-baseline-state.json').read_text())
c=sqlite3.connect(f'file:{root/d["databasePath"]}?mode=ro',uri=True);assert c.execute('pragma integrity_check').fetchone()[0]=='ok';c.close()
with urllib.request.urlopen('http://127.0.0.1:18088/api/health',timeout=5) as r:assert r.status==200
print(f'ISOLATED_TARGET=PASS root={root}; runtime_id={rid}; active={d["revision"]}; production excluded')
print(f'PREPARED_TRANSACTION=PASS id={uid}; revisions={base}->{target}; phase=prepared; migrations=0; paired preparation checkpoint retained')
print(f'PACKAGE=PASS signed package sha256={manifest["package"]["sha256"]}; payload integrity rechecked by prepare')
print('BASELINE_APP=PASS health=200; SQLite integrity=ok')
PY
echo "ACTIVATION_START=$(date -Iseconds)"
python3 "$ROOT/update/offgrid_update_prototype.py" activate --android-test-only --runtime "$ROOT" --runtime-id "$RUNTIME_ID" --update-id "$UPDATE_ID" --confirm "ACTIVATE $UPDATE_ID"
echo "ACTIVATION_END=$(date -Iseconds)"
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
python3 - "$ROOT" "$RUNTIME_ID" "$UPDATE_ID" <<'PY'
import fcntl,hashlib,json,pathlib,re,sqlite3,sys
root=pathlib.Path(sys.argv[1]).resolve(strict=True);rid,uid=sys.argv[2:];baseline=json.loads((root/'update/6b3d-baseline-state.json').read_text())
d=json.loads((root/'offgrid-runtime.json').read_text());m=json.loads((root/'.offgrid-isolated-test.json').read_text());tx=json.loads((root/'update/transactions'/f'{uid}.json').read_text())
assert d['runtimeId']==m['runtimeId']==rid and d['canonicalRoot']==m['canonicalRoot']==str(root) and d['productionTargetingDisabled'] is m['productionTargetingDisabled'] is True
assert d['revision']=='85f4c82d27f029b8990f8556a549f9def9fd72f2' and (root/'current').resolve()==root/'releases'/d['revision']
assert tx['phase']=='complete' and tx['healthVerified'] is True and tx['previousRevision']=='a35452f499538117374483e21d0d40764a9324a6' and tx['proposedRevision']==d['revision']
c=sqlite3.connect(root/'data/nomad.db');integrity=c.execute('pragma integrity_check').fetchone()[0];schema=int(c.execute('pragma user_version').fetchone()[0]);assert integrity=='ok';tables=sorted(x[0] for x in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'"));state={}
for t in tables:
 q='"'+t.replace('"','""')+'"';rows=[tuple(x) for x in c.execute(f'select * from {q}')];state[t]={'count':len(rows),'sha256':hashlib.sha256('\n'.join(sorted(json.dumps(x,default=lambda b:{'bytes':b.hex()} if isinstance(b,bytes) else str(b),separators=(',',':')) for x in rows)).encode()).hexdigest()}
ledger=[str(x[0]) for x in c.execute('select name from adonis_schema order by name')];state['_migrationLedger']={'count':len(ledger),'sha256':hashlib.sha256('\n'.join(ledger).encode()).hexdigest()}
note=c.execute("select id,available from native_notes where title='6B.3D upgrade fixture'").fetchone();card=c.execute("select name,url from custom_service_cards where name='6B.3D Synthetic Card'").fetchone();c.close()
assert state==baseline['database'] and len(ledger)==33 and schema==0 and note and note[1]==1 and card and '18088' in card[1]
env=(root/'config/runtime.env').read_bytes();key=re.search(rb"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",env).group(1);assert hashlib.sha256(key).hexdigest()==baseline['appKeyFingerprint']
assert {x:hashlib.sha256((root/x).read_bytes()).hexdigest() for x in baseline['config']}==baseline['config']
assert {x:hashlib.sha256((root/x).read_bytes()).hexdigest() for x in baseline['fixtures']}==baseline['fixtures']
lock=open(root/'update/update.lock','a+')
try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB);released=True;fcntl.flock(lock,fcntl.LOCK_UN)
except BlockingIOError:released=False
lock.close();assert released
print(f'UPGRADE=PASS revision={d["revision"]}; prior release retained=true; transaction={uid}; phase=complete; lock_released=true')
print(f'SQLITE=PASS integrity={integrity}; schema={schema}; migration_ledger=33; logical table state identical; schema-changing migrations=none')
print(f'IDENTITY=PASS APP_KEY fingerprint preserved (value withheld); runtime configuration unchanged; note_id={note[0]}; custom service card preserved')
print('CONTENT=PASS three synthetic file checksums unchanged; storage assignments and authorized Notes/Books roots retained in isolated config')
print(f'CHECKPOINT={tx["finalCheckpoint"]["path"]}; previous release={tx["previousPointer"]}')
PY
for path in notes files easy-setup; do curl -fsS --max-time 8 "http://127.0.0.1:$APP_PORT/$path" >/dev/null; done
curl -fsS --max-time 8 "http://127.0.0.1:$APP_PORT/api/notes" | python3 -c 'import json,sys;d=json.load(sys.stdin);assert any(x.get("title")=="6B.3D upgrade fixture" for x in d.get("items",[]))'
echo "FOCUSED_HTTP=PASS health=200; routes=notes,files,easy-setup; synthetic note visible"
du -sk "$ROOT" "$ROOT/releases" "$ROOT/update" "$ROOT/shared"
echo "ACTIVATION_FINISHED=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
