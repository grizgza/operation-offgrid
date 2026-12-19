#!/data/data/com.termux/files/usr/bin/bash
# Read-only approval-boundary verification for the approved 6B.3C transaction.
set -euo pipefail
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
OUT="$HOME/storage/downloads/offgrid-6b3c-restore-preflight.txt"
exec >"$OUT" 2>&1
[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]]
python3 - "$ROOT" <<'PY'
import hashlib,json,os,pathlib,sqlite3,shutil,subprocess,sys,urllib.error,urllib.request

r=pathlib.Path(sys.argv[1]).resolve(strict=True)
home=pathlib.Path.home().resolve(strict=True)
runtime_id='6b3a-20261218-a12f-5c7d4e'
txid='8889c2ff-9d2b-4228-ab48-ec0e19a7fde3'
expected_db_sha='4bfc41046fc57660b2d36bcc947edb6588d37f6fba2b803ffda9627e943f016d'
expected_db_bytes=294912
assert r==home/'offgrid-update-6b3a-20261218-a12f-5c7d4e'
assert not r.is_symlink() and r.parent==home
m=json.loads((r/'.offgrid-isolated-test.json').read_text())
d=json.loads((r/'offgrid-runtime.json').read_text())
assert m.get('mode')=='isolated-android-test' and m.get('runtimeId')==runtime_id
assert m.get('canonicalRoot')==d.get('canonicalRoot')==str(r)
assert m.get('productionTargetingDisabled') is True and d.get('productionTargetingDisabled') is True
assert d.get('runtimeId')==runtime_id and d.get('revision')=='6b3b-test-a9c10d2'
production=(home/'nomad-m2b').resolve(strict=True)
assert not r.is_relative_to(production) and not production.is_relative_to(r)
pointer=r/d['activePointer']
active=pointer.resolve(strict=True)
assert active==r/'releases/6b3c-test-interrupted-startup'
previous=r/'releases/6b3b-test-a9c10d2'
assert previous.is_dir() and not previous.is_symlink()
assert (r/'releases/85f4c82d27f029b8990f8556a549f9def9fd72f2').is_dir()
txpath=r/'update/transactions'/f'{txid}.json'
tx=json.loads(txpath.read_text())
assert tx.get('updateId')==txid and tx.get('targetRuntime')==str(r)
assert tx.get('runtimeId')==runtime_id and tx.get('phase')=='recovery-required'
assert tx.get('serviceStoppedAfterFailure') is True
assert tx.get('previousPointer')=='releases/6b3b-test-a9c10d2'
assert tx.get('activatedPointer')=='releases/6b3c-test-interrupted-startup'
assert tx.get('schemaBefore')==tx.get('schemaAfter')==0
assert tx.get('migrationStarted') is True
cp_record=tx.get('finalCheckpoint')
assert cp_record and cp_record.get('path')==f'update/transactions/{txid}/final-checkpoint'
cp=r/cp_record['path']
record=json.loads((cp/'checkpoint.json').read_text())
db=cp/'database.sqlite'
def digest(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
 return h.hexdigest()
assert db.stat().st_size==record['databaseBytes']==expected_db_bytes
assert digest(db)==record['databaseSha256']==expected_db_sha
assert record.get('schemaVersion')==0
db_live=(r/d['databasePath']).resolve(strict=True)
assert db_live.is_relative_to(r) and digest(db_live)==expected_db_sha
config_entries=record.get('configFiles',[])
assert [x['path'] for x in config_entries]==['config/runtime.env']
for item in config_entries:
 saved=cp/'config'/item['path']; live=r/item['path']
 assert saved.is_file() and live.is_file()
 assert digest(saved)==item['sha256']==digest(live)
key_rel=d['keyFile']; key_live=r/key_rel
assert key_rel=='config/runtime.env' and key_live.is_file()
assert key_live.stat().st_mode & 0o777==0o600

def db_logical(path):
 c=sqlite3.connect(f'file:{path}?mode=ro',uri=True,timeout=5)
 integrity=c.execute('PRAGMA integrity_check').fetchone()[0]
 schema=int(c.execute('PRAGMA user_version').fetchone()[0])
 tables=sorted(x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
 counts={}; identities={}
 for table in tables:
  q='"'+table.replace('"','""')+'"'
  info=list(c.execute(f'PRAGMA table_info({q})')); names=[x[1] for x in info]
  pk=[x[1] for x in sorted((x for x in info if x[5]),key=lambda x:x[5])]
  rows=[tuple(x) for x in c.execute(f'SELECT * FROM {q}')]
  counts[table]=len(rows)
  if pk:
   indexes=[names.index(name) for name in pk]
   values=sorted(json.dumps([row[i] for i in indexes],default=str,separators=(',',':')) for row in rows)
   identities[table]=hashlib.sha256('\n'.join(values).encode()).hexdigest()
 ledger=d['migrationTable']; lq='"'+ledger.replace('"','""')+'"'
 ledger_names=[str(x[0]) for x in c.execute(f'SELECT name FROM {lq} ORDER BY name')]
 c.close()
 return {'integrity':integrity,'userVersion':schema,'tables':tables,'rowCounts':counts,
         'migrationLedger':ledger,
         'primaryKeyIdentitySha256':identities,'migrationCount':len(ledger_names),
         'migrationNamesSha256':hashlib.sha256('\n'.join(ledger_names).encode()).hexdigest()}

baseline=json.loads((r/'update/6b3b-baseline.json').read_text())
logical=db_logical(db_live)
assert logical==baseline['database']
assert logical==db_logical(db)
fixtures=baseline.get('fixtures',{})
for rel,sha in fixtures.items():
 p=(r/'test-fixtures'/rel).resolve(strict=True)
 assert p.is_relative_to((r/'test-fixtures').resolve(strict=True)) and p.is_file()
 assert digest(p)==sha
assert len(fixtures)>0

def health(url):
 try:
  with urllib.request.urlopen(url,timeout=2) as response: return response.status
 except (OSError,urllib.error.URLError,TimeoutError): return None
assert health('http://127.0.0.1:18087/api/health') is None
status=subprocess.run(['bash',str(r/'supervisor/nomad_termux.sh'),'status'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
assert status.returncode!=0
prod_db=home/'nomad-m2b/data/nomad.db'
assert prod_db.is_file() and db_logical(prod_db)['integrity']=='ok'
assert health('http://127.0.0.1:8080/api/health')==200
free=shutil.disk_usage(r).free
config_bytes=sum((r/item['path']).stat().st_size for item in config_entries)
peak_estimate=expected_db_bytes*2+config_bytes+16*1024*1024
assert free>1024**3 and peak_estimate<64*1024*1024
print('PREFLIGHT=PASS; no restoration performed')
print('TARGET='+str(r)+'; runtime_id='+runtime_id+'; isolated marker verified')
print('TRANSACTION='+txid+'; phase=recovery-required; activated pointer exact')
print('PREVIOUS_RELEASE=releases/6b3b-test-a9c10d2; present=True')
print('CHECKPOINT='+str(cp))
print('CHECKPOINT_DB=sha/size/schema/integrity verified; matches current DB=True')
print('CONFIG_AND_APP_KEY_SOURCE_MATCH=True; mode=0600; values withheld')
print('DB_LOGICAL_STATE_MATCHES_BASELINE=True; schema=0; migration_ledger_rows='+str(logical['migrationCount']))
print('SYNTHETIC_CONTENT_CHECKSUMS_MATCH='+str(len(fixtures))+'/'+str(len(fixtures)))
print('ISOLATED_SERVICE=stopped; no current health response')
print('PRODUCTION_HEALTH_HTTP=200; PRODUCTION_DB_INTEGRITY=ok; read-only')
print('STORAGE_FREE_BYTES='+str(free))
print('RESTORE_PEAK_ESTIMATE_BYTES='+str(peak_estimate)+'; 1GiB safety headroom available=True')
PY
