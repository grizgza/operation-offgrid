#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
DL="$HOME/storage/downloads"
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
PORT=18087
exec > "$DL/offgrid-6b3b-post-restart.txt" 2>&1
source "$ROOT/config/runtime.env"
[[ -f "$ROOT/.offgrid-isolated-test.json" && ! -L "$ROOT" ]]
bash "$ROOT/supervisor/nomad_termux.sh" status
curl -fsS --max-time 5 "http://127.0.0.1:$PORT/api/health" >/dev/null
export OFFGRID_TEST_ROOT="$ROOT"
python3 - <<'PY'
import hashlib,json,os,pathlib,sqlite3
r=pathlib.Path(os.environ['OFFGRID_TEST_ROOT']).resolve(strict=True)
b=json.loads((r/'update/6b3b-restart-baseline.json').read_text()); d=json.loads((r/'offgrid-runtime.json').read_text())
assert d['revision']==b['activeRevision']=='6b3b-test-a9c10d2' and (r/'current').resolve(strict=True)==r/'releases'/d['revision']
txp=r/'update/transactions'/f"{b['transactionId']}.json"; tx=json.loads(txp.read_text())
assert tx['phase']=='complete' and tx['healthVerified']
db=(r/d['databasePath']).resolve(strict=True); assert db.is_relative_to(r)
c=sqlite3.connect(f'file:{db}?mode=ro',uri=True); assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
tables=sorted(x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
counts={t:c.execute('SELECT count(*) FROM "'+t.replace('"','""')+'"').fetchone()[0] for t in tables}
ledger=d['migrationTable']; rows=[str(x[0]) for x in c.execute('SELECT name FROM "'+ledger.replace('"','""')+'" ORDER BY name')]
state={'userVersion':c.execute('PRAGMA user_version').fetchone()[0],'tables':tables,'rowCounts':counts,
       'ledgerCount':len(rows),'ledgerSha256':hashlib.sha256('\n'.join(rows).encode()).hexdigest()}; c.close()
env=(r/d['configPath']).read_bytes()
fixtures={p.relative_to(r/'test-fixtures').as_posix():hashlib.sha256(p.read_bytes()).hexdigest()
          for p in sorted((r/'test-fixtures').rglob('*')) if p.is_file() and not p.is_symlink()}
assert state==b['database'] and hashlib.sha256(env).hexdigest()==b['configSha256'] and fixtures==b['fixtures']
assert (r/'releases'/b['activeRevision']).is_dir()
cp=(r/tx['finalCheckpoint']['path']/'database.sqlite').resolve(strict=True); assert cp.is_relative_to(r)
cc=sqlite3.connect(f'file:{cp}?mode=ro',uri=True); assert cc.execute('PRAGMA integrity_check').fetchone()[0]=='ok'; cc.close()
print('POST_RESTART=PASS; release pointer and completed transaction retained; database integrity, schema/table rows, migration ledger, config/key source, fixtures and paired checkpoint match pre-restart baseline')
previous=r/'releases/85f4c82d27f029b8990f8556a549f9def9fd72f2'
assert previous.is_dir()
print(f"MIGRATIONS=none; user_version={state['userVersion']}; ledger_entries={state['ledgerCount']}; previous_release=retained")
print('HEALTH=HTTP 200; native application listeners expected only at loopback; isolated app remains running for browser confirmation')
PY
