#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
umask 077
OUT="$HOME/storage/downloads/offgrid-6b5b2-closeout.txt"
exec >"$OUT" 2>&1
echo "CLOSEOUT_AT=$(date -Iseconds)"
echo 'AVAILABLE_STORAGE_KIB:'
df -Pk "$HOME" 2>&1 | awk 'NR==1 || !seen[$NF]++'
df -Pk /storage/FF72-BBDE 2>&1 | awk 'NR==1 || !seen[$NF]++'
PROD="$HOME/nomad-m2b"
python3 - "$PROD" "$HOME" <<'PY'
import fcntl,glob,json,os,pathlib,sqlite3,subprocess,sys
prod,home=pathlib.Path(sys.argv[1]).resolve(strict=True),pathlib.Path(sys.argv[2]).resolve(strict=True)
db=prod/'data/nomad.db'
try:
 c=sqlite3.connect(f'file:{db}?mode=ro',uri=True,timeout=4)
 integrity=c.execute('pragma integrity_check').fetchone()[0]
 ledger=c.execute('select count(*) from adonis_schema').fetchone()[0]
 c.close();print(f'PRODUCTION_SQLITE=integrity:{integrity}; migration_rows:{ledger}')
except Exception as exc:print(f'PRODUCTION_SQLITE=ERROR:{type(exc).__name__}')
for name in ('offgrid-update-6b3a-20261223-6b5b2-39032f8','offgrid-update-6b3a-20261223-6b5b2a-39032f8','offgrid-update-6b3a-20261223-6b5b2c-39032f8'):
 r=home/name
 if not r.is_dir() or r.is_symlink(): print(f'ISOLATED_ROOT={name}; absent-or-unsafe');continue
 try:
  d=json.loads((r/'offgrid-runtime.json').read_text());m=json.loads((r/'.offgrid-isolated-test.json').read_text())
  valid=d.get('canonicalRoot')==str(r.resolve())==m.get('canonicalRoot') and d.get('runtimeId')==m.get('runtimeId') and m.get('productionTargetingDisabled') is True and d.get('productionTargetingDisabled') is True
  pointer=r/d['activePointer'];target=pointer.resolve(strict=True) if pointer.is_symlink() else None
  c=sqlite3.connect(f"file:{r/d['databasePath']}?mode=ro",uri=True,timeout=3);integrity=c.execute('pragma integrity_check').fetchone()[0];ledger=c.execute('select count(*) from adonis_schema').fetchone()[0];c.close()
  txs=[]
  for p in sorted((r/'update/transactions').glob('*.json')):
   try:
    t=json.loads(p.read_text());txs.append(f"{t.get('updateId')}:{t.get('phase')}")
   except Exception:txs.append('invalid-transaction-record')
  lock_path=r/'update/update.lock';lock='not-present'
  if lock_path.exists():
   fd=os.open(lock_path,os.O_RDONLY)
   try:
    try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB);lock='available'
    except BlockingIOError:lock='held'
   finally:os.close(fd)
  print(f'ISOLATED_ROOT={name}; identity:{valid}; revision:{d.get("revision")}; active:{target}; sqlite:{integrity}; ledger_rows:{ledger}; update_lock:{lock}; transactions:{",".join(txs) or "none"}')
  du=subprocess.run(['du','-sk',str(r)],capture_output=True,text=True,check=True).stdout.split()[0]
  print(f'ISOLATED_ROOT_SIZE_KIB={name}:{du}')
 except Exception as exc:print(f'ISOLATED_ROOT={name}; inventory_error:{type(exc).__name__}')
PY
curl -sS --max-time 5 -o /dev/null -w 'PRODUCTION_HEALTH_HTTP=%{http_code}\n' http://127.0.0.1:8080/api/health
echo 'PROCESS_INVENTORY=verified separately through ADB shell process listing'
echo 'CLOSEOUT_COMPLETE'
