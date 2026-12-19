#!/data/data/com.termux/files/usr/bin/bash
# Read-only diagnosis if the approved checkpoint hash changes before restore.
set -euo pipefail
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
OUT="$HOME/storage/downloads/offgrid-6b3c-restore-revalidate.txt"
exec >"$OUT" 2>&1
python3 - "$ROOT" <<'PY'
import hashlib,json,pathlib,sqlite3,sys,shutil,urllib.request,urllib.error
r=pathlib.Path(sys.argv[1]).resolve(strict=True)
txid='8889c2ff-9d2b-4228-ab48-ec0e19a7fde3'
d=json.loads((r/'offgrid-runtime.json').read_text())
tx=json.loads((r/'update/transactions'/f'{txid}.json').read_text())
cp=r/tx['finalCheckpoint']['path']
record=json.loads((cp/'checkpoint.json').read_text())
checkpoint_db=cp/'database.sqlite'
current_db=(r/d['databasePath']).resolve(strict=True)
def digest(path):
 h=hashlib.sha256()
 with path.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
 return h.hexdigest()
def state(path):
 c=sqlite3.connect(f'file:{path}?mode=ro',uri=True,timeout=5)
 integrity=c.execute('PRAGMA integrity_check').fetchone()[0]
 schema=int(c.execute('PRAGMA user_version').fetchone()[0])
 tables=sorted(x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
 counts={}; hashes={}
 for table in tables:
  q='"'+table.replace('"','""')+'"'
  rows=[tuple(x) for x in c.execute(f'SELECT * FROM {q}')]
  encoded=sorted(json.dumps(row,default=lambda x:{'bytes':x.hex()} if isinstance(x,bytes) else str(x),separators=(',',':')) for row in rows)
  counts[table]=len(rows)
  hashes[table]=hashlib.sha256('\n'.join(encoded).encode()).hexdigest()
 ledger=d['migrationTable']; lq='"'+ledger.replace('"','""')+'"'
 names=[str(x[0]) for x in c.execute(f'SELECT name FROM {lq} ORDER BY name')]
 mode=c.execute('PRAGMA journal_mode').fetchone()[0]
 c.close()
 return {'integrity':integrity,'schema':schema,'tables':tables,'counts':counts,'rows':hashes,
         'ledgerCount':len(names),'ledgerHash':hashlib.sha256('\n'.join(names).encode()).hexdigest(),'journalMode':mode}
current=state(current_db); checkpoint=state(checkpoint_db)
config_results=[]
for item in record['configFiles']:
 live=r/item['path']; saved=cp/'config'/item['path']
 config_results.append((item['path'],digest(live)==digest(saved)==item['sha256'],live.stat().st_size,saved.stat().st_size))
key_path=r/d['keyFile']; key_in_checkpoint=any(x['path']==d['keyFile'] for x in record['configFiles'])
baseline=json.loads((r/'update/6b3b-baseline.json').read_text())
fixture_results=[]
for rel,expected in baseline.get('fixtures',{}).items():
 p=(r/'test-fixtures'/rel).resolve(strict=True)
 fixture_results.append((rel,p.is_file() and digest(p)==expected))
active=(r/d['activePointer']).resolve(strict=True)
def health(url):
 try:
  with urllib.request.urlopen(url,timeout=2) as response:return response.status
 except (OSError,urllib.error.URLError,TimeoutError):return None
prod=(pathlib.Path.home()/'nomad-m2b/data/nomad.db')
prod_state=state(prod)
print('RESTORE=NOT_RUN; READ_ONLY_REVALIDATION=True')
print('TRANSACTION_PHASE='+str(tx.get('phase'))+'; target_matches='+str(tx.get('targetRuntime')==str(r)))
print('ACTIVE_POINTER='+str(active.relative_to(r))+'; previous='+str(tx.get('previousPointer')))
print('CHECKPOINT_PATH='+str(checkpoint_db))
print('LIVE_DB_BYTES='+str(current_db.stat().st_size)+'; LIVE_DB_SHA256='+digest(current_db))
print('CHECKPOINT_DB_BYTES='+str(checkpoint_db.stat().st_size)+'; CHECKPOINT_DB_SHA256='+digest(checkpoint_db))
print('CHECKPOINT_RECORDED_BYTES='+str(record['databaseBytes'])+'; recorded_hash_matches='+str(digest(checkpoint_db)==record['databaseSha256']))
print('LOGICAL_DB_STATE_MATCHES_CHECKPOINT='+str(current==checkpoint))
print('LIVE_DB_STATE='+json.dumps(current,sort_keys=True,separators=(',',':')))
print('CHECKPOINT_DB_STATE='+json.dumps(checkpoint,sort_keys=True,separators=(',',':')))
print('APP_KEY_SOURCE_PATH='+str(d['keyFile'])+'; included_in_checkpoint='+str(key_in_checkpoint)+'; current_equals_checkpoint='+str(key_in_checkpoint and any(path==d['keyFile'] and match for path,match,_,_ in config_results))+'; values_withheld')
print('CONFIG_RESULTS='+json.dumps(config_results,separators=(',',':')))
print('FIXTURE_CHECKSUM_RESULTS='+json.dumps(fixture_results,separators=(',',':')))
print('ISOLATED_HEALTH='+str(health('http://127.0.0.1:18087/api/health')))
print('PRODUCTION_HEALTH='+str(health('http://127.0.0.1:8080/api/health'))+'; PRODUCTION_DB_INTEGRITY='+prod_state['integrity'])
print('AVAILABLE_BYTES='+str(shutil.disk_usage(r).free))
PY
