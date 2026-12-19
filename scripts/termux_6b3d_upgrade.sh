#!/data/data/com.termux/files/usr/bin/bash
# Genuine code-only app upgrade in the disposable 6B.3D Termux runtime.
set -euo pipefail
umask 077
DL="$HOME/storage/downloads"
RUNTIME_ID="6b3a-20261218-6b3d-44ac931"
ROOT="$HOME/offgrid-update-$RUNTIME_ID"
BASE_REV="a35452f499538117374483e21d0d40764a9324a6"
TARGET_REV="85f4c82d27f029b8990f8556a549f9def9fd72f2"
TARGET_ARCHIVE="$DL/offgrid-android-arm64-6a4a-85f4c82.tar.gz"
APP_PORT=18088
OUT="$DL/offgrid-6b3d-upgrade.txt"
exec >"$OUT" 2>&1

echo "6B.3D GENUINE ISOLATED VERSION UPGRADE"
echo "STARTED=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
[[ "$(uname -m)" == aarch64 && "$PREFIX" == /data/data/com.termux/files/usr ]]
[[ -f "$ROOT/.offgrid-isolated-test.json" && -f "$ROOT/offgrid-runtime.json" && ! -L "$ROOT" ]]
[[ "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["runtimeId"])' "$ROOT/offgrid-runtime.json")" == "$RUNTIME_ID" ]]
[[ "$(node -p "require('$ROOT/current/release.json').gitRevision")" == "$BASE_REV" ]]
[[ "$(node -e "console.log(JSON.parse(require('node:fs').readFileSync('$ROOT/.offgrid-isolated-test.json')).productionTargetingDisabled)")" == true ]]
[[ -f "$TARGET_ARCHIVE" && -f "$TARGET_ARCHIVE.sha256" ]]
TARGET_EXPECTED=$(awk 'NR==1 {print $1}' "$TARGET_ARCHIVE.sha256")
TARGET_ACTUAL=$(sha256sum "$TARGET_ARCHIVE" | awk '{print $1}')
[[ "$TARGET_EXPECTED" == "$TARGET_ACTUAL" ]] || { echo "Candidate package checksum mismatch."; exit 9; }
echo "CANDIDATE_PACKAGE_SHA256=$TARGET_ACTUAL"
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
echo "BASELINE_HEALTH=HTTP 200; BASELINE_REVISION=$BASE_REV"

# Read-only package path and peak-space preflight. This counts the existing
# staged source archive, extracted source, generated signed package, updater
# stage, paired checkpoint and retained old/new releases; nothing is removed.
python3 - "$ROOT" "$TARGET_ARCHIVE" <<'PY'
import os,pathlib,shutil,sys,tarfile
root=pathlib.Path(sys.argv[1]);archive=pathlib.Path(sys.argv[2]);free=shutil.disk_usage(root.parent).free
with tarfile.open(archive,'r:gz') as tf:
 total=sum(m.size for m in tf if m.isfile())
compressed=archive.stat().st_size
# Payload is extracted once for signed package creation. The updater then
# temporarily extracts a second release while retaining both immutable sides.
peak=total*2+compressed*2+1_800_000_000
print(f'UPDATE_PREFLIGHT=free_bytes:{free}; target_archive_bytes:{compressed}; candidate_unpacked_bytes:{total}; estimated_peak_bytes:{peak}; projected_free_bytes:{free-peak}')
if free-peak < 10*1024**3: raise SystemExit('STOP: projected Moto storage below 10 GiB')
PY

UPDATE="$ROOT/update"
CANDIDATE="$UPDATE/candidate-source"
[[ ! -e "$CANDIDATE" && ! -L "$CANDIDATE" ]] || { echo "Refusing unexpected existing candidate path: $CANDIDATE"; exit 12; }
mkdir -m 700 "$CANDIDATE"
python3 - "$TARGET_ARCHIVE" "$CANDIDATE" <<'PY'
import pathlib,sys,tarfile
archive=pathlib.Path(sys.argv[1]);target=pathlib.Path(sys.argv[2]).resolve()
with tarfile.open(archive,'r:gz') as tf:
 members=tf.getmembers()
 if not members: raise SystemExit('candidate archive is empty')
 roots=set()
 for m in members:
  p=pathlib.PurePosixPath(m.name)
  if p.is_absolute() or any(x in ('','..','.') for x in p.parts): raise SystemExit('unsafe package path')
  roots.add(p.parts[0])
  if m.issym() or m.islnk():
   import posixpath
   base=posixpath.dirname(m.name) if m.issym() else ''
   resolved=posixpath.normpath(posixpath.join(base,m.linkname))
   if m.linkname.startswith('/') or (resolved!='' and resolved!='.' and not (resolved==p.parts[0] or resolved.startswith(p.parts[0]+'/'))): raise SystemExit('unsafe package link')
 if len(roots)!=1: raise SystemExit('package must contain one root')
 tf.extractall(target,filter='data')
release=target/next(iter(roots))
if not (release/'release.json').is_file() or not (release/'node_modules/better-sqlite3').exists(): raise SystemExit('candidate release incomplete')
import json
revision=json.loads((release/'release.json').read_text()).get('gitRevision')
if revision!='85f4c82d27f029b8990f8556a549f9def9fd72f2': raise SystemExit('candidate revision mismatch')
print(f'CANDIDATE_EXTRACTED={release}; revision={revision}')
PY
RELEASE="$CANDIDATE/offgrid-android-arm64-6a4a-85f4c82.tar.gz.dir"
PRIVATE_KEY="$UPDATE/test-signing/private.pem"
PUBLIC_KEY="$UPDATE/test-signing/public.pem"
PACKAGE="$UPDATE/offgrid-6b3d-genuine-update.tar.gz"
python3 "$UPDATE/package_android_update_test.py" \
  --release "$RELEASE" --runtime "$ROOT" --revision "$TARGET_REV" \
  --build-id "6b3d-genuine-85f4c82" --purpose "isolated-6b3d-genuine-version-upgrade" \
  --out "$PACKAGE" --private-key "$PRIVATE_KEY" --public-key "$PUBLIC_KEY"
sha256sum "$PACKAGE" > "$PACKAGE.sha256"
sha256sum -c "$PACKAGE.sha256"

BASELINE=$(python3 - "$ROOT" <<'PY'
import hashlib,json,pathlib,sqlite3,sys
root=pathlib.Path(sys.argv[1]);db=root/'data/nomad.db';c=sqlite3.connect(db)
assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
tables=sorted(r[0] for r in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'"))
state={}
for t in tables:
 q='"'+t.replace('"','""')+'"';rows=[tuple(r) for r in c.execute(f'select * from {q}')]
 state[t]={'count':len(rows),'sha256':hashlib.sha256('\n'.join(sorted(json.dumps(r,default=lambda b:{'bytes':b.hex()} if isinstance(b,bytes) else str(b),separators=(',',':')) for r in rows)).encode()).hexdigest()}
ledger=[str(r[0]) for r in c.execute('select name from adonis_schema order by name')]
state['_migrationLedger']={'count':len(ledger),'sha256':hashlib.sha256('\n'.join(ledger).encode()).hexdigest()}
c.close()
env=(root/'config/runtime.env').read_bytes();key=__import__('re').search(rb"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",env).group(1)
files={str(p.relative_to(root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in (root/'config/runtime.env',root/'config/storage-locations.json')}
fixtures={str(p.relative_to(root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in (root/'shared/Notes/6B.3D upgrade fixture.md',root/'shared/Books/6B.3D file-manager fixture.txt',root/'test-fixtures/content/fixture.txt')}
print(json.dumps({'database':state,'config':files,'appKeyFingerprint':hashlib.sha256(key).hexdigest(),'fixtures':fixtures},sort_keys=True,separators=(',',':')))
PY
)
printf '%s\n' "$BASELINE" > "$UPDATE/6b3d-baseline-state.json"
chmod 600 "$UPDATE/6b3d-baseline-state.json"
PREPARE=$(python3 "$UPDATE/offgrid_update_prototype.py" prepare --android-test-only --runtime "$ROOT" --runtime-id "$RUNTIME_ID" --archive "$PACKAGE" --trusted-key "$PUBLIC_KEY")
printf '%s\n' "$PREPARE"
UPDATE_ID=$(printf '%s\n' "$PREPARE" | sed -n 's/^Prepared isolated update //p')
[[ "$UPDATE_ID" =~ ^[0-9a-f-]{36}$ ]] || { echo "No valid transaction ID; no activation was attempted."; exit 13; }
echo "TRANSACTION_ID=$UPDATE_ID"
python3 - "$ROOT" "$UPDATE_ID" "$TARGET_REV" "$BASE_REV" <<'PY'
import json,pathlib,sys
root=pathlib.Path(sys.argv[1]);tx=json.loads((root/'update/transactions'/f'{sys.argv[2]}.json').read_text())
assert tx['phase']=='prepared' and tx['proposedRevision']==sys.argv[3] and tx['previousRevision']==sys.argv[4]
assert tx['schemaBefore']==tx['schemaAfter'] and not tx.get('migrationStarted',False)
manifest=json.loads((root/tx['stagePath']/'update-manifest.json').read_text())
migrations=manifest['database']['migrations']
assert migrations==[]
print(f'PREPARED_TRANSACTION=verified; phase={tx["phase"]}; code_change={tx["previousRevision"]}->{tx["proposedRevision"]}; schema={tx["schemaBefore"]}; declared_migrations={len(migrations)}')
PY

echo "ACTIVATION_BEGIN=$(date -Iseconds)"
python3 "$UPDATE/offgrid_update_prototype.py" activate --android-test-only --runtime "$ROOT" --runtime-id "$RUNTIME_ID" --update-id "$UPDATE_ID" --confirm "ACTIVATE $UPDATE_ID"
echo "ACTIVATION_END=$(date -Iseconds)"

curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
python3 - "$ROOT" "$UPDATE_ID" "$RUNTIME_ID" "$BASELINE" <<'PY'
import hashlib,json,os,pathlib,re,sqlite3,sys
root=pathlib.Path(sys.argv[1]).resolve(strict=True);update_id=sys.argv[2];rid=sys.argv[3];baseline=json.loads(sys.argv[4])
descriptor=json.loads((root/'offgrid-runtime.json').read_text());marker=json.loads((root/'.offgrid-isolated-test.json').read_text())
assert descriptor['revision']=='85f4c82d27f029b8990f8556a549f9def9fd72f2' and descriptor['runtimeId']==rid and descriptor['canonicalRoot']==str(root)
assert marker['productionTargetingDisabled'] is True and marker['runtimeId']==rid and marker['canonicalRoot']==str(root)
assert descriptor['activePointer']=='current' and (root/'current').resolve()==root/'releases/85f4c82d27f029b8990f8556a549f9def9fd72f2'
assert (root/'releases/a35452f499538117374483e21d0d40764a9324a6').is_dir()
tx=json.loads((root/'update/transactions'/f'{update_id}.json').read_text())
assert tx['phase']=='complete' and tx['healthVerified'] is True and tx.get('completedAt')
assert tx['previousRevision']=='a35452f499538117374483e21d0d40764a9324a6' and tx['proposedRevision']=='85f4c82d27f029b8990f8556a549f9def9fd72f2'
db=root/'data/nomad.db';c=sqlite3.connect(db)
schema=int(c.execute('pragma user_version').fetchone()[0])
c.close()
assert tx['schemaBefore']==tx['schemaAfter']==schema and not tx.get('migrations')
db=root/'data/nomad.db';c=sqlite3.connect(db)
assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
tables=sorted(r[0] for r in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'"));state={}
for t in tables:
 q='"'+t.replace('"','""')+'"';rows=[tuple(r) for r in c.execute(f'select * from {q}')]
 state[t]={'count':len(rows),'sha256':hashlib.sha256('\n'.join(sorted(json.dumps(r,default=lambda b:{'bytes':b.hex()} if isinstance(b,bytes) else str(b),separators=(',',':')) for r in rows)).encode()).hexdigest()}
ledger=[str(r[0]) for r in c.execute('select name from adonis_schema order by name')]
state['_migrationLedger']={'count':len(ledger),'sha256':hashlib.sha256('\n'.join(ledger).encode()).hexdigest()}
note=c.execute("select id,title,relative_path,available from native_notes where title='6B.3D upgrade fixture'").fetchone()
card=c.execute("select name,url from custom_service_cards where name='6B.3D Synthetic Card'").fetchone()
c.close()
assert state==baseline['database'],'logical database state changed'
assert note and note[3]==1 and card and '18088' in card[1]
env=(root/'config/runtime.env').read_bytes();key=re.search(rb"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",env).group(1)
assert hashlib.sha256(key).hexdigest()==baseline['appKeyFingerprint']
assert {x:hashlib.sha256((root/x).read_bytes()).hexdigest() for x in baseline['config']}==baseline['config']
assert {x:hashlib.sha256((root/x).read_bytes()).hexdigest() for x in baseline['fixtures']}==baseline['fixtures']
print(f'UPGRADED_RELEASE=PASS revision={descriptor["revision"]}; previous_release_retained=true')
import fcntl
lock_file=open(root/'update/update.lock','a+')
try:
 fcntl.flock(lock_file,fcntl.LOCK_EX|fcntl.LOCK_NB);lock_released=True;fcntl.flock(lock_file,fcntl.LOCK_UN)
except BlockingIOError:lock_released=False
lock_file.close()
assert lock_released
print(f'TRANSACTION=PASS id={update_id}; phase=complete; lock_released=true')
print(f'SQLITE=PASS integrity=ok schema={schema}; migration_ledger_entries={len(ledger)}; logical_table_state_preserved=true')
print(f'APP_KEY=PASS effective fingerprint matches; value withheld; configuration_sha256={baseline["config"]["config/runtime.env"]}')
print(f'PERSISTENT_FIXTURES=PASS note_id={note[0]}; note_available={note[3]}; custom_card={card[0]}; file_hashes_match=true')
PY

curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/notes" >/dev/null
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/files" >/dev/null
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/easy-setup" >/dev/null
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/notes" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert any(x.get("title")=="6B.3D upgrade fixture" for x in d.get("items", []))'
echo "FOCUSED_HTTP=PASS notes=200 files=200 easy_setup=200; detailed Android Chrome acceptance captured separately"
echo "UPGRADED_HEALTH=HTTP 200"
df -Pk "$HOME" | tail -1
du -sk "$ROOT" "$ROOT/releases" "$ROOT/update" "$ROOT/shared" | sed 's#'$HOME'#~#g'
echo "UPGRADE_DONE=$(date -Iseconds)"
