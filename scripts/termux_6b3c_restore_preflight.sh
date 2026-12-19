#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
OUT="$HOME/storage/downloads/offgrid-6b3c-restore-preflight.txt"
exec >"$OUT" 2>&1
python3 - "$ROOT" <<'PY'
import hashlib,json,pathlib,sqlite3,sys
r=pathlib.Path(sys.argv[1]).resolve(strict=True)
txid='8889c2ff-9d2b-4228-ab48-ec0e19a7fde3'
tx=json.loads((r/'update/transactions'/f'{txid}.json').read_text())
d=json.loads((r/'offgrid-runtime.json').read_text())
assert tx.get('phase')=='recovery-required'
cp=r/tx['finalCheckpoint']['path']
rec=json.loads((cp/'checkpoint.json').read_text())
db=cp/'database.sqlite'
sha=lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
assert db.stat().st_size==rec['databaseBytes'] and sha(db)==rec['databaseSha256']
c=sqlite3.connect(f'file:{db}?mode=ro',uri=True)
integrity=c.execute('PRAGMA integrity_check').fetchone()[0]
schema=c.execute('PRAGMA user_version').fetchone()[0]
ledger=tx['migrationTable'] if 'migrationTable' in tx else d['migrationTable']
count=c.execute('SELECT count(*) FROM "'+ledger.replace('"','""')+'"').fetchone()[0]
c.close()
assert integrity=='ok' and schema==tx['schemaBefore']==0 and count==33
config=[]
for item in rec['configFiles']:
 p=cp/'config'/item['path']
 assert p.is_file() and sha(p)==item['sha256']
 config.append(item['path'])
pointer=(r/d['activePointer']).resolve(strict=True)
assert pointer==r/'releases/6b3c-test-interrupted-startup'
assert tx['previousPointer']=='releases/6b3b-test-a9c10d2'
print('TRANSACTION_ID='+txid)
print('TRANSACTION_PHASE='+tx['phase'])
print('ACTIVE_POINTER='+pointer.relative_to(r).as_posix())
print('RUNTIME_DESCRIPTOR_REVISION='+str(d['revision']))
print('PREVIOUS_RELEASE='+tx['previousPointer']+'; present='+str((r/tx['previousPointer']).is_dir()))
print('FINAL_CHECKPOINT='+str(cp))
print('CHECKPOINT_DATABASE='+str(db))
print('CHECKPOINT_DATABASE_SHA256='+rec['databaseSha256'])
print('CHECKPOINT_DATABASE_BYTES='+str(rec['databaseBytes']))
print('CHECKPOINT_SCHEMA='+str(schema)+'; integrity='+integrity+'; ledger_rows='+str(count))
print('CHECKPOINT_CONFIG_PATHS='+','.join(config))
print('SERVICE_STOPPED_AFTER_FAILURE='+str(tx.get('serviceStoppedAfterFailure')))
print('RECOVERY_RESTORES_DATABASE_AND_ENUMERATED_CONFIG=True; values withheld')
print('NO_CLEANUP_OR_RESTORE_PERFORMED=True')
PY
