#!/data/data/com.termux/files/usr/bin/bash
# Read-only 6B.3C state inspection. Writes only a text capture to shared Downloads.
set -euo pipefail
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
OUT="$HOME/storage/downloads/offgrid-6b3c-baseline.txt"
exec >"$OUT" 2>&1
[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]]
[[ -d "$ROOT" && ! -L "$ROOT" && -f "$ROOT/.offgrid-isolated-test.json" ]]
export OFFGRID_6B3C_ROOT="$ROOT"
python3 - <<'PY'
import hashlib,json,os,pathlib,re,sqlite3,subprocess
r=pathlib.Path(os.environ['OFFGRID_6B3C_ROOT']).resolve(strict=True)
m=json.loads((r/'.offgrid-isolated-test.json').read_text()); d=json.loads((r/'offgrid-runtime.json').read_text())
assert m.get('canonicalRoot')==str(r) and m.get('runtimeId')=='6b3a-20261218-a12f-5c7d4e'
assert m.get('mode')=='isolated-android-test' and m.get('productionTargetingDisabled') is True
assert d.get('isolatedAndroidTestOnly') is True and d.get('productionTargetingDisabled') is True
assert d.get('runtimeId')==m['runtimeId'] and d.get('canonicalRoot')==str(r)
assert r != pathlib.Path.home()/'nomad-m2b'
pointer=r/d['activePointer']; active=pointer.resolve(strict=True)
assert active.is_relative_to(r)
previous=r/'releases/85f4c82d27f029b8990f8556a549f9def9fd72f2'
assert previous.is_dir() and not previous.is_symlink()
txid='26a0ef2f-dd82-4ac8-944d-88ed58f57213'
tx=json.loads((r/'update/transactions'/f'{txid}.json').read_text())
assert tx.get('phase')=='complete' and tx.get('healthVerified') is True
assert tx.get('previousRevision')=='85f4c82d27f029b8990f8556a549f9def9fd72f2'
assert tx.get('proposedRevision')=='6b3b-test-a9c10d2'
db=(r/d['databasePath']).resolve(strict=True); assert db.is_relative_to(r)
def inspect(path):
    c=sqlite3.connect(f'file:{path}?mode=ro',uri=True,timeout=5)
    integrity=c.execute('PRAGMA integrity_check').fetchone()[0]
    version=c.execute('PRAGMA user_version').fetchone()[0]
    tables={x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    ledger=d.get('migrationTable')
    count=None
    if ledger in tables:
        count=c.execute('SELECT count(*) FROM "'+ledger.replace('"','""')+'"').fetchone()[0]
    c.close()
    return integrity,version,count
assert inspect(db)[0]=='ok'
cp=r/tx['finalCheckpoint']['path']; assert cp.is_dir() and cp.is_relative_to(r)
record=json.loads((cp/'checkpoint.json').read_text()); cpdb=cp/record['database']
assert cpdb.stat().st_size==record['databaseBytes']
assert hashlib.sha256(cpdb.read_bytes()).hexdigest()==record['databaseSha256']
assert inspect(cpdb)[0]=='ok' and inspect(cpdb)[1]==record['schemaVersion']
config_matches=[]; key_match=None
key_rel=d['keyFile']
for item in record['configFiles']:
    saved=cp/'config'/item['path']; current=r/item['path']
    assert saved.is_file() and hashlib.sha256(saved.read_bytes()).hexdigest()==item['sha256']
    config_matches.append(current.is_file() and current.read_bytes()==saved.read_bytes())
    if item['path']==key_rel:
        key_match=current.is_file() and current.read_bytes()==saved.read_bytes()
assert key_match is not None
transactions=[]
for f in sorted((r/'update/transactions').glob('*.json')):
    x=json.loads(f.read_text()); transactions.append((x['updateId'],x['phase']))
assert all(phase in {'complete','cancelled','recovered','failed-preparation'} for _,phase in transactions)
assert (r/'supervisor/nomad_termux.sh').is_file()
print('ISOLATED_RUNTIME=canonical marker, ID, production targeting disabled')
print('ACTIVE_RELEASE='+active.relative_to(r).as_posix())
print('PREVIOUS_RELEASE=present')
print('TRANSACTIONS='+json.dumps(transactions,separators=(',',':')))
print('ACTIVE_DB=integrity:'+str(inspect(db)[0])+'; user_version:'+str(inspect(db)[1])+'; ledger_rows:'+str(inspect(db)[2]))
print('FINAL_CHECKPOINT=hash, size, integrity and schema verified; no restore performed')
print('CONFIG_FILES_MATCH_CHECKPOINT='+str(all(config_matches))+'; APP_KEY_SOURCE_MATCH='+str(key_match)+'; values withheld')
print('SUPERVISOR_CONFIG=present; isolated service status is checked separately')
try:
    health=subprocess.run(['curl','-sS','-o','/dev/null','-w','%{http_code}','--max-time','3','http://127.0.0.1:18087/api/health'],capture_output=True,text=True)
    print('ISOLATED_HEALTH_HTTP='+health.stdout.strip() if health.returncode==0 else 'ISOLATED_HEALTH=stopped/unavailable')
except Exception: print('ISOLATED_HEALTH=unavailable')
home=pathlib.Path.home(); env=home/'.nomad_env'; runtime=home/'nomad-m2b'; production_db=runtime/'data/nomad.db'
print('PRODUCTION_RUNTIME_PATH='+str(runtime)+'; isolated_tree_separate='+str(not r.is_relative_to(runtime) and not runtime.is_relative_to(r)))
if production_db.is_file(): print('PRODUCTION_DB_INTEGRITY='+str(inspect(production_db)[0]))
try:
    hp=subprocess.run(['curl','-sS','-o','/dev/null','-w','%{http_code}','--max-time','3','http://127.0.0.1:8080/api/health'],capture_output=True,text=True)
    print('PRODUCTION_HEALTH_HTTP='+hp.stdout.strip() if hp.returncode==0 else 'PRODUCTION_HEALTH=unavailable')
except Exception: print('PRODUCTION_HEALTH=unavailable')
print('PRODUCTION_FILES_AND_SERVICES=read-only; no restart or mutation issued')
PY
cat "$OUT"
