#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

DL="$HOME/storage/downloads"
ID="6b3a-20261218-a12f-5c7d4e"
ROOT="$HOME/offgrid-update-$ID"
PORT=18087
OUT="$DL/offgrid-6b3b-restart.txt"
exec > "$OUT" 2>&1

[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]] || { echo "Not native ARM64 Termux."; exit 10; }
[[ -d "$ROOT" && ! -L "$ROOT" && -f "$ROOT/.offgrid-isolated-test.json" ]] || { echo "Isolated runtime marker missing or unsafe."; exit 11; }
export OFFGRID_TEST_ROOT="$ROOT"

python3 - <<'PY'
import hashlib, json, os, pathlib, re, sqlite3
r=pathlib.Path(os.environ['OFFGRID_TEST_ROOT']).resolve(strict=True)
d=json.loads((r/'offgrid-runtime.json').read_text())
m=json.loads((r/'.offgrid-isolated-test.json').read_text())
assert d['runtimeId']==m['runtimeId']=='6b3a-20261218-a12f-5c7d4e'
assert d['canonicalRoot']==m['canonicalRoot']==str(r) and m['productionTargetingDisabled'] is True
assert d['revision']=='6b3b-test-a9c10d2' and (r/'current').resolve(strict=True)==r/'releases'/d['revision']
db=(r/d['databasePath']).resolve(strict=True); assert db.is_relative_to(r)
c=sqlite3.connect(f'file:{db}?mode=ro',uri=True); assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
tables=sorted(x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
counts={t:c.execute('SELECT count(*) FROM "'+t.replace('"','""')+'"').fetchone()[0] for t in tables}
ledger=d['migrationTable']; rows=[str(x[0]) for x in c.execute('SELECT name FROM "'+ledger.replace('"','""')+'" ORDER BY name')]
state={'userVersion':c.execute('PRAGMA user_version').fetchone()[0],'tables':tables,'rowCounts':counts,
       'ledgerCount':len(rows),'ledgerSha256':hashlib.sha256('\n'.join(rows).encode()).hexdigest()}
c.close()
env=(r/d['configPath']).read_bytes(); keylines=re.findall(rb'(?m)^export APP_KEY=[\'\"]?([^\'\"\n]+)',env)
assert len(keylines)==1 and len(keylines[0])>=32
fixtures={p.relative_to(r/'test-fixtures').as_posix():hashlib.sha256(p.read_bytes()).hexdigest()
          for p in sorted((r/'test-fixtures').rglob('*')) if p.is_file() and not p.is_symlink()}
baseline={'database':state,'configSha256':hashlib.sha256(env).hexdigest(),'fixtures':fixtures,
          'activeRevision':d['revision'],'transactionId':'26a0ef2f-dd82-4ac8-944d-88ed58f57213'}
(r/'update/6b3b-restart-baseline.json').write_text(json.dumps(baseline,sort_keys=True,separators=(',',':'))+'\n')
os.chmod(r/'update/6b3b-restart-baseline.json',0o600)
print('PRE_RESTART=isolated revision verified; db integrity ok; migration ledger and row counts recorded; config/key source hash recorded; fixtures recorded')
PY

curl -fsS --max-time 5 "http://127.0.0.1:$PORT/api/health" >/dev/null
bash "$ROOT/supervisor/nomad_termux.sh" status
bash "$ROOT/supervisor/nomad_termux.sh" restart
curl -fsS --max-time 10 "http://127.0.0.1:$PORT/api/health" >/dev/null
bash "$ROOT/supervisor/nomad_termux.sh" status

python3 - <<'PY'
import hashlib, json, os, pathlib, sqlite3
r=pathlib.Path(os.environ['OFFGRID_TEST_ROOT']).resolve(strict=True); b=json.loads((r/'update/6b3b-restart-baseline.json').read_text())
d=json.loads((r/'offgrid-runtime.json').read_text()); assert d['revision']==b['activeRevision']=='6b3b-test-a9c10d2'
assert (r/'current').resolve(strict=True)==r/'releases'/d['revision']
tx=json.loads((r/'update/transactions/26a0ef2f-dd82-4ac8-944d-88ed58f57213.json').read_text()); assert tx['phase']=='complete' and tx['healthVerified']
db=(r/d['databasePath']).resolve(strict=True); assert db.is_relative_to(r)
c=sqlite3.connect(f'file:{db}?mode=ro',uri=True); assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
tables=sorted(x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
counts={t:c.execute('SELECT count(*) FROM "'+t.replace('"','""')+'"').fetchone()[0] for t in tables}
ledger=d['migrationTable']; rows=[str(x[0]) for x in c.execute('SELECT name FROM "'+ledger.replace('"','""')+'" ORDER BY name')]
after={'userVersion':c.execute('PRAGMA user_version').fetchone()[0],'tables':tables,'rowCounts':counts,
       'ledgerCount':len(rows),'ledgerSha256':hashlib.sha256('\n'.join(rows).encode()).hexdigest()}; c.close()
env=(r/d['configPath']).read_bytes(); fixtures={p.relative_to(r/'test-fixtures').as_posix():hashlib.sha256(p.read_bytes()).hexdigest()
          for p in sorted((r/'test-fixtures').rglob('*')) if p.is_file() and not p.is_symlink()}
assert after==b['database'] and hashlib.sha256(env).hexdigest()==b['configSha256'] and fixtures==b['fixtures']
assert (r/'releases'/b['activeRevision']).is_dir()
cp=tx['finalCheckpoint']['path']; checkpoint=r/cp/'database.sqlite'; assert checkpoint.is_file()
cc=sqlite3.connect(f'file:{checkpoint}?mode=ro',uri=True); assert cc.execute('PRAGMA integrity_check').fetchone()[0]=='ok'; cc.close()
print('RESTART=PASS; current pointer/release retained; transaction complete; no schema, ledger, row-count, config, key-source or fixture change; checkpoint integrity ok')
print('ISOLATED_HEALTH=HTTP 200; port=127.0.0.1:18087; CURRENT remains active for Android browser post-restart check')
PY
