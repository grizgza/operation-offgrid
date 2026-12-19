#!/data/data/com.termux/files/usr/bin/bash
# Final read-only state checks and managed stop for the isolated 6B.3D runtime.
set -euo pipefail
umask 077
DL="$HOME/storage/downloads"
RUNTIME_ID="6b3a-20261218-6b3d-44ac931"
ROOT="$HOME/offgrid-update-$RUNTIME_ID"
APP_PORT=18088
OUT="$DL/offgrid-6b3d-final-verification.txt"
exec >"$OUT" 2>&1
echo "STARTED=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
python3 - "$ROOT" "$RUNTIME_ID" "$APP_PORT" <<'PY'
import fcntl,hashlib,json,pathlib,re,sqlite3,sys,urllib.request
root=pathlib.Path(sys.argv[1]).resolve(strict=True);rid=sys.argv[2];port=sys.argv[3]
baseline=json.loads((root/'update/6b3d-baseline-state.json').read_text())
d=json.loads((root/'offgrid-runtime.json').read_text());m=json.loads((root/'.offgrid-isolated-test.json').read_text())
assert d['runtimeId']==m['runtimeId']==rid and d['canonicalRoot']==m['canonicalRoot']==str(root)
assert d['productionTargetingDisabled'] is m['productionTargetingDisabled'] is True
assert d['revision']=='85f4c82d27f029b8990f8556a549f9def9fd72f2'
assert (root/'current').resolve()==root/'releases'/d['revision']
with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health',timeout=5) as response: assert response.status==200
c=sqlite3.connect(root/'data/nomad.db');integrity=c.execute('pragma integrity_check').fetchone()[0]
assert integrity=='ok';schema=int(c.execute('pragma user_version').fetchone()[0])
tables=sorted(row[0] for row in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'"))
state={}
for table in tables:
 q='"'+table.replace('"','""')+'"';rows=[tuple(row) for row in c.execute(f'select * from {q}')]
 state[table]={'count':len(rows),'sha256':hashlib.sha256('\n'.join(sorted(json.dumps(row,default=lambda b:{'bytes':b.hex()} if isinstance(b,bytes) else str(b),separators=(',',':')) for row in rows)).encode()).hexdigest()}
ledger=[str(row[0]) for row in c.execute('select name from adonis_schema order by name')]
state['_migrationLedger']={'count':len(ledger),'sha256':hashlib.sha256('\n'.join(ledger).encode()).hexdigest()}
note=c.execute("select id,available from native_notes where title='6B.3D upgrade fixture'").fetchone()
card=c.execute("select name from custom_service_cards where name='6B.3D Synthetic Card'").fetchone()
changed=sorted(set(state)|set(baseline['database'])-set())
changed=[name for name in changed if state.get(name)!=baseline['database'].get(name)]
c.close()
assert note and note[1]==1 and card and schema==0 and len(ledger)==33
env=(root/'config/runtime.env').read_bytes();key=re.search(rb"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",env).group(1)
assert hashlib.sha256(key).hexdigest()==baseline['appKeyFingerprint']
assert {path:hashlib.sha256((root/path).read_bytes()).hexdigest() for path in baseline['config']}==baseline['config']
assert {path:hashlib.sha256((root/path).read_bytes()).hexdigest() for path in baseline['fixtures']}==baseline['fixtures']
transactions=[]
for path in (root/'update/transactions').glob('*.json'):
 tx=json.loads(path.read_text())
 if tx.get('phase')=='complete' and tx.get('proposedRevision')==d['revision']:transactions.append(tx)
assert len(transactions)==1;tx=transactions[0]
lock=open(root/'update/update.lock','a+')
try: fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB);released=True;fcntl.flock(lock,fcntl.LOCK_UN)
except BlockingIOError: released=False
lock.close();assert released
print(f'ISOLATED=PASS id={rid} revision={d["revision"]} health=200 SQLite=ok schema={schema} ledger_entries={len(ledger)}')
print(f'PERSISTENCE=PASS synthetic_note={note[0]} custom_card=true config_preserved=true APP_KEY_fingerprint_preserved=true fixture_checksums=3/3')
print('DATABASE_TABLE_DIFFS='+(','.join(changed) if changed else 'none'))
print(f'TRANSACTION=PASS id={tx["updateId"]} phase=complete lock_released=true checkpoint={tx["finalCheckpoint"]["path"]}')
PY
python3 - "$HOME" <<'PY'
import pathlib,sqlite3,sys,urllib.request
root=pathlib.Path(sys.argv[1])/'nomad-m2b';db=root/'data/nomad.db'
with urllib.request.urlopen('http://127.0.0.1:8080/api/health',timeout=5) as response: assert response.status==200
assert db.is_file();c=sqlite3.connect(f'file:{db}?mode=ro',uri=True,timeout=5)
try: assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
finally:c.close()
print(f'PRODUCTION_READ_ONLY=PASS health=200 SQLite=ok runtime={root}')
PY
echo "ISOLATED_STOP_BEGIN=$(date -Iseconds)"
bash "$ROOT/supervisor/nomad_termux.sh" stop
if curl -fsS --max-time 2 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null; then echo "ISOLATED_STOP=FAIL health still responds"; exit 15; fi
python3 - "$ROOT" <<'PY'
import os,pathlib,sys
root=pathlib.Path(sys.argv[1]).resolve();found=[]
for path in pathlib.Path('/proc').glob('[0-9]*'):
 try:
  if pathlib.Path(os.readlink(path/'cwd')).resolve().is_relative_to(root):found.append(path.name)
 except (OSError,RuntimeError):pass
if found:raise SystemExit('ISOLATED_STOP=FAIL processes remain: '+','.join(found))
print('ISOLATED_STOP=PASS health unavailable; no process cwd remains under isolated root')
PY
echo "FINISHED=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
