#!/data/data/com.termux/files/usr/bin/bash
# One managed restart, state-preservation check, production read-only probe, and stop.
set -euo pipefail
umask 077
DL="$HOME/storage/downloads"
RUNTIME_ID="6b3a-20261218-6b3d-44ac931"
ROOT="$HOME/offgrid-update-$RUNTIME_ID"
APP_PORT=18088
OUT="$DL/offgrid-6b3d-restart-verification.txt"
exec >"$OUT" 2>&1
echo "STARTED=$(date -Iseconds)"
python3 - "$ROOT" "$RUNTIME_ID" "$APP_PORT" <<'PY'
import json,pathlib,sys,urllib.request
r=pathlib.Path(sys.argv[1]).resolve(strict=True);rid=sys.argv[2];d=json.loads((r/'offgrid-runtime.json').read_text());m=json.loads((r/'.offgrid-isolated-test.json').read_text())
assert d['runtimeId']==m['runtimeId']==rid and d['canonicalRoot']==m['canonicalRoot']==str(r) and d['productionTargetingDisabled'] is True and m['productionTargetingDisabled'] is True
assert d['revision']=='85f4c82d27f029b8990f8556a549f9def9fd72f2'
with urllib.request.urlopen(f'http://127.0.0.1:{sys.argv[3]}/api/health',timeout=5) as x:assert x.status==200
print('ISOLATED_IDENTITY=PASS; release=85f4c82d27f029b8990f8556a549f9def9fd72f2; health=200')
PY
echo "MANAGED_RESTART_BEGIN=$(date -Iseconds)"
bash "$ROOT/supervisor/nomad_termux.sh" restart
for i in $(seq 1 30); do
  if curl -fsS --max-time 2 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null; then break; fi
  sleep 1
done
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
echo "MANAGED_RESTART_HEALTH=HTTP 200; completed=$(date -Iseconds)"
python3 - "$ROOT" "$RUNTIME_ID" <<'PY'
import fcntl,hashlib,json,os,pathlib,re,sqlite3,sys
root=pathlib.Path(sys.argv[1]).resolve(strict=True);rid=sys.argv[2];baseline=json.loads((root/'update/6b3d-baseline-state.json').read_text());d=json.loads((root/'offgrid-runtime.json').read_text());m=json.loads((root/'.offgrid-isolated-test.json').read_text())
assert d['runtimeId']==m['runtimeId']==rid and d['canonicalRoot']==m['canonicalRoot']==str(root) and d['revision']=='85f4c82d27f029b8990f8556a549f9def9fd72f2'
c=sqlite3.connect(root/'data/nomad.db');assert c.execute('pragma integrity_check').fetchone()[0]=='ok';schema=int(c.execute('pragma user_version').fetchone()[0]);tables=sorted(x[0] for x in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'"));state={}
for t in tables:
 q='"'+t.replace('"','""')+'"';rows=[tuple(x) for x in c.execute(f'select * from {q}')];state[t]={'count':len(rows),'sha256':hashlib.sha256('\n'.join(sorted(json.dumps(x,default=lambda b:{'bytes':b.hex()} if isinstance(b,bytes) else str(b),separators=(',',':')) for x in rows)).encode()).hexdigest()}
ledger=[str(x[0]) for x in c.execute('select name from adonis_schema order by name')];state['_migrationLedger']={'count':len(ledger),'sha256':hashlib.sha256('\n'.join(ledger).encode()).hexdigest()}
note=c.execute("select id,available from native_notes where title='6B.3D upgrade fixture'").fetchone();card=c.execute("select name from custom_service_cards where name='6B.3D Synthetic Card'").fetchone();c.close()
assert state==baseline['database'] and schema==0 and len(ledger)==33 and note and note[1]==1 and card
env=(root/'config/runtime.env').read_bytes();key=re.search(rb"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",env).group(1);assert hashlib.sha256(key).hexdigest()==baseline['appKeyFingerprint']
assert {x:hashlib.sha256((root/x).read_bytes()).hexdigest() for x in baseline['config']}==baseline['config']
assert {x:hashlib.sha256((root/x).read_bytes()).hexdigest() for x in baseline['fixtures']}==baseline['fixtures']
txs=[]
for p in (root/'update/transactions').glob('*.json'):
 x=json.loads(p.read_text())
 if x.get('phase')=='complete' and x.get('proposedRevision')==d['revision']:txs.append(x)
assert len(txs)==1;tx=txs[0]
lock=open(root/'update/update.lock','a+')
try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB);released=True;fcntl.flock(lock,fcntl.LOCK_UN)
except BlockingIOError:released=False
lock.close();assert released
print(f'PERSISTENCE=PASS tables={len(tables)} ledger=33 schema={schema} note={note[0]} custom_card=true fixture_checksums=3/3 config_and_APP_KEY=true')
print(f'TRANSACTION=PASS id={tx["updateId"]} phase=complete checkpoint={tx["finalCheckpoint"]["path"]} lock_released=true')
PY
python3 - "$HOME" <<'PY'
import pathlib,sqlite3,sys,urllib.request
home=pathlib.Path(sys.argv[1]);root=home/'nomad-m2b';db=root/'data/nomad.db'
try:
 with urllib.request.urlopen('http://127.0.0.1:8080/api/health',timeout=5) as r: health=r.status
except Exception as e: raise SystemExit(f'PRODUCTION_HEALTH=FAIL ({type(e).__name__})')
if health!=200:raise SystemExit(f'PRODUCTION_HEALTH=FAIL HTTP {health}')
if not db.is_file():raise SystemExit('PRODUCTION_DB=not found at expected read-only path')
c=sqlite3.connect(f'file:{db}?mode=ro',uri=True,timeout=5);integrity=c.execute('pragma integrity_check').fetchone()[0];c.close()
if integrity!='ok':raise SystemExit('PRODUCTION_SQLITE=FAIL')
print(f'PRODUCTION=read-only health=HTTP {health}; SQLite integrity=ok; runtime={root}')
PY
echo "ISOLATED_STOP_BEGIN=$(date -Iseconds)"
bash "$ROOT/supervisor/nomad_termux.sh" stop
if curl -fsS --max-time 2 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null; then echo "ISOLATED_STOP=FAIL health still responds"; exit 15; fi
python3 - "$ROOT" <<'PY'
import os,pathlib,sys
root=pathlib.Path(sys.argv[1]).resolve();found=[]
for p in pathlib.Path('/proc').glob('[0-9]*'):
 try:
  if pathlib.Path(os.readlink(p/'cwd')).resolve().is_relative_to(root):found.append(p.name)
 except (OSError,RuntimeError):pass
if found:raise SystemExit('ISOLATED_STOP=FAIL processes remain: '+','.join(found))
print('ISOLATED_STOP=PASS; health unavailable; no process cwd remains under isolated root')
PY
echo "FINISHED=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
