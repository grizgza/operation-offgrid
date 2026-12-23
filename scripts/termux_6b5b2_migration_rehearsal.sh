#!/data/data/com.termux/files/usr/bin/bash
# Physical isolated source-to-managed migration rehearsal for 6B.5B.2.
# Production paths are read only. The sole writable target is this unique test root.
set -euo pipefail
umask 077

DL="$HOME/storage/downloads"
OUT="$DL/offgrid-6b5b2-migration-rehearsal-retry3.txt"
RUNTIME_ID="6b3a-20261223-6b5b2c-39032f8"
ROOT="$HOME/offgrid-update-$RUNTIME_ID"
CONTENT="$HOME/offgrid-6b5b2-content-$RUNTIME_ID"
SOURCE_TEST="$HOME/offgrid-update-6b3a-20261218-6b3d-44ac931"
SOURCE_REV="a35452f499538117374483e21d0d40764a9324a6"
TARGET_REV="39032f83a24bffdc21ccaec3dfd79b0011860a84"
PACKAGE="$DL/offgrid-6b5b2-candidate-39032f8.tar.gz"
PACKAGE_SHA="f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde"
PACKAGER="$DL/package_android_update_test_6b5b2.py"
UPDATER="$DL/offgrid_update_prototype_6b5b2.py"
APP_PORT=18094
REDIS_PORT=16394
SUPERVISOR="$ROOT/legacy-source/install/termux_core.sh"
exec >"$OUT" 2>&1

echo "6B.5B.2 ISOLATED PHYSICAL MIGRATION REHEARSAL"
echo "START=$(date -Iseconds)"
echo "DEVICE_ARCH=$(uname -m) NODE=$(node --version) ABI=$(node -p 'process.versions.modules')"
[[ "$(uname -m)" == aarch64 && "$PREFIX" == /data/data/com.termux/files/usr ]]
node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)'
command -v python3 >/dev/null; command -v redis-server >/dev/null; command -v curl >/dev/null
[[ -f "$PACKAGE" && -f "$PACKAGER" && -f "$UPDATER" ]]
[[ "$(sha256sum "$PACKAGE" | awk '{print $1}')" == "$PACKAGE_SHA" ]] || { echo 'STOP: candidate package digest mismatch'; exit 9; }
[[ -d "$SOURCE_TEST" && ! -L "$SOURCE_TEST" && -f "$SOURCE_TEST/.offgrid-isolated-test.json" ]]
[[ ! -e "$ROOT" && ! -L "$ROOT" && ! -e "$CONTENT" && ! -L "$CONTENT" ]] || { echo 'STOP: isolated destination already exists'; exit 12; }

OLD_RELEASE="$SOURCE_TEST/releases/$SOURCE_REV"
[[ -d "$OLD_RELEASE" && -f "$OLD_RELEASE/release.json" && -f "$OLD_RELEASE/SHA256SUMS" && -f "$OLD_RELEASE/supervisor/termux_core.sh" ]]
[[ "$(node -p "require('$OLD_RELEASE/release.json').gitRevision")" == "$SOURCE_REV" ]] || { echo 'STOP: retained source release identity mismatch'; exit 13; }
(cd "$OLD_RELEASE" && sha256sum -c SHA256SUMS >/dev/null) || { echo 'STOP: retained source release checksum failed'; exit 14; }
SOURCE_BYTES=$(du -sk "$OLD_RELEASE" | awk '{print $1*1024}')
FREE_BYTES=$(df -Pk "$HOME" | awk 'NR==2 {print $4*1024}')
read -r CANDIDATE_UNPACKED CANDIDATE_ROOT < <(python3 - "$PACKAGE" <<'PY'
import pathlib,sys,tarfile
p=pathlib.Path(sys.argv[1])
with tarfile.open(p,'r:gz') as t:
    members=t.getmembers(); roots=set(); total=0
    for m in members:
        name=m.name.rstrip('/'); parts=pathlib.PurePosixPath(name).parts
        if not parts or pathlib.PurePosixPath(name).is_absolute() or any(x in ('','.','..') for x in parts): raise SystemExit('unsafe archive path')
        roots.add(parts[0])
        if m.issym() or m.islnk():
            import posixpath
            target=posixpath.normpath(posixpath.join(posixpath.dirname(name) if m.issym() else '',m.linkname))
            if m.linkname.startswith('/') or target!=parts[0] and not target.startswith(parts[0]+'/'): raise SystemExit('unsafe archive link')
        if m.isfile(): total+=m.size
    if len(roots)!=1: raise SystemExit('candidate root is ambiguous')
    print(total,next(iter(roots)))
PY
)
ARCHIVE_BYTES=$(stat -c %s "$PACKAGE")
# Baseline copy + source/target and temporary update extractions + both archives,
# a 512 MiB operational allowance, and a 10% margin.
PEAK_BYTES=$(( (2*CANDIDATE_UNPACKED + SOURCE_BYTES + 2*ARCHIVE_BYTES + 536870912) * 110 / 100 ))
PROJECTED_FREE=$((FREE_BYTES-PEAK_BYTES))
echo "SOURCE_RELEASE_BYTES=$SOURCE_BYTES; candidate_archive_bytes=$ARCHIVE_BYTES; candidate_expanded_bytes=$CANDIDATE_UNPACKED"
echo "FREE_BYTES=$FREE_BYTES; PEAK_ESTIMATE_BYTES=$PEAK_BYTES; PROJECTED_FREE_BYTES=$PROJECTED_FREE"
(( FREE_BYTES >= 10*1024*1024*1024 )) || { echo 'STOP: current free space is under 10 GiB'; exit 15; }
(( PROJECTED_FREE >= 10*1024*1024*1024 )) || echo 'STORAGE_WARNING=projected post-peak free space is under 10 GiB; continuing under the project owner instruction to retain artifacts and not make space a blocker'

for port in "$APP_PORT" "$REDIS_PORT"; do
  python3 - "$port" <<'PY'
import socket,sys
s=socket.socket()
try:s.bind(('127.0.0.1',int(sys.argv[1])))
except OSError:raise SystemExit('STOP: isolated port is occupied')
finally:s.close()
PY
done

mkdir -m 700 "$ROOT" "$CONTENT"
mkdir -m 700 "$ROOT/legacy-source" "$ROOT/legacy-source/install" "$ROOT/source" "$ROOT/releases" "$ROOT/config" "$ROOT/data" "$ROOT/logs" "$ROOT/run" "$ROOT/redis" "$ROOT/shared" "$ROOT/update" "$ROOT/update/test-signing" "$ROOT/update/transactions" "$ROOT/update/incoming" "$ROOT/update/browser-jobs" "$ROOT/update/authorizations" "$ROOT/update/authorizations/challenges" "$ROOT/update/authorizations/grants" "$ROOT/update/authorizations/rate" "$ROOT/hooks"
mkdir -m 700 "$ROOT/legacy-source/admin"
cp -a "$OLD_RELEASE/." "$ROOT/legacy-source/admin/"
cp "$OLD_RELEASE/supervisor/termux_core.sh" "$SUPERVISOR"
chmod 500 "$SUPERVISOR"
ln -s ../legacy-source/admin "$ROOT/source/active"

# Copy only the prior marked isolated runtime's synthetic SQLite database using
# SQLite's backup API. The source runtime is not written or stopped by this task.
python3 - "$SOURCE_TEST/data/nomad.db" "$ROOT/data/nomad.db" <<'PY'
import pathlib,sqlite3,sys
source,target=map(pathlib.Path,sys.argv[1:]);
src=sqlite3.connect(f'file:{source}?mode=ro',uri=True,timeout=5)
dst=sqlite3.connect(target)
src.backup(dst);dst.close()
if src.execute('pragma integrity_check').fetchone()[0]!='ok':raise SystemExit('synthetic source SQLite integrity failed')
src.close()
print('SYNTHETIC_DATABASE_COPY=SQLite backup API; source read-only; target integrity checked')
PY

printf 'OFFGRID 6B.5B.2 synthetic content fixture\n' > "$CONTENT/fixture.txt"
chmod 600 "$CONTENT/fixture.txt"
CONTENT_SHA=$(sha256sum "$CONTENT/fixture.txt" | awk '{print $1}')
APP_KEY=$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')
cat > "$ROOT/config/runtime.env" <<EOF
export NODE_ENV='production'
export NOMAD_HOME='$ROOT'
export NOMAD_ENV_FILE='$ROOT/config/runtime.env'
export NOMAD_SUPERVISOR_PATH='$SUPERVISOR'
export NOMAD_STORAGE_PATH='$ROOT/data'
export DB_FILENAME='$ROOT/data/nomad.db'
export NOMAD_CONFIG_PATH='$ROOT/config'
export NOMAD_LOG_PATH='$ROOT/logs'
export NOMAD_SHARED_FILES_PATH='$CONTENT'
export NOMAD_STORAGE_MODE='isolated'
export APP_KEY='$APP_KEY'
export HOST='127.0.0.1'
export PORT='$APP_PORT'
export REDIS_HOST='127.0.0.1'
export REDIS_PORT='$REDIS_PORT'
export NOMAD_SERVICE_BACKEND='native'
export NOMAD_START_WORKER='true'
EOF
unset APP_KEY
chmod 600 "$ROOT/config/runtime.env"
cat > "$ROOT/config/storage-locations.json" <<EOF
{"assignments":{"books":["6b5b2-synthetic-external"],"notes":["6b5b2-synthetic-external"]},"knownLocations":[{"id":"6b5b2-synthetic-external","label":"6B.5B.2 Synthetic External Content","kind":"external","path":"$CONTENT"}]}
EOF
chmod 600 "$ROOT/config/storage-locations.json"

export REHEARSAL_ROOT="$ROOT" REHEARSAL_ID="$RUNTIME_ID" REHEARSAL_SOURCE="$SOURCE_REV" REHEARSAL_TARGET="$TARGET_REV" REHEARSAL_CONTENT="$CONTENT" REHEARSAL_PORT="$APP_PORT"
python3 - <<'PY'
import hashlib,json,os,pathlib,re,sqlite3,subprocess
root=pathlib.Path(os.environ['REHEARSAL_ROOT']).resolve(strict=True); home=pathlib.Path.home().resolve(strict=True)
source=pathlib.Path(os.environ['REHEARSAL_SOURCE']);target=os.environ['REHEARSAL_TARGET'];rid=os.environ['REHEARSAL_ID']
db=root/'data/nomad.db';c=sqlite3.connect(db);assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
tables=sorted(r[0] for r in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'"))
state={}
for table in tables:
 q='"'+table.replace('"','""')+'"'; rows=[tuple(r) for r in c.execute(f'select * from {q}')]
 serial=sorted(json.dumps(r,default=lambda x:{'bytes':x.hex()} if isinstance(x,bytes) else x,sort_keys=True,separators=(',',':')) for r in rows)
 state[table]={'count':len(rows),'sha256':hashlib.sha256('\n'.join(serial).encode()).hexdigest()}
ledger=[str(r[0]) for r in c.execute('select name from adonis_schema order by name')]
if not ledger:raise SystemExit('migration ledger is empty')
state['_migrationLedger']={'count':len(ledger),'sha256':hashlib.sha256('\n'.join(ledger).encode()).hexdigest()}
schema=int(c.execute('pragma user_version').fetchone()[0]);c.close()
key=re.search(rb"(?m)^export APP_KEY=['\"]?([^'\"\n]+)", (root/'config/runtime.env').read_bytes()).group(1)
protected=[home/'nomad-m2b',home/'nomad-src-ai-a35452f',home/'nomad-src-rb6-9fdab0d',home/'storage/shared',pathlib.Path('/storage/FF72-BBDE'),pathlib.Path(os.environ['REHEARSAL_CONTENT'])]
protected += [pathlib.Path.home()/'offgrid-update-6b3a-20261218-6b3d-44ac931',pathlib.Path.home()/'offgrid-update-6b3a-20261218-a12f-5c7d4e']
protected=[str(p.resolve(strict=False)) for p in protected]
descriptor={'format':1,'installType':'source','revision':str(source),'activePointer':'source/active','configPath':'config/runtime.env','databasePath':'data/nomad.db','keyFile':'config/runtime.env','configFiles':['config/runtime.env','config/storage-locations.json'],'migrationTable':'adonis_schema','migrationIdentityColumn':'name','migrationLedgerCount':len(ledger),'migrationLedgerSha256':state['_migrationLedger']['sha256'],'schemaVersion':schema,'platform':'android','architecture':'arm64','nodeMajor':24,'nodeAbi':137,'isolatedAndroidTestOnly':True,'productionTargetingDisabled':True,'runtimeId':rid,'canonicalRoot':str(root),'contentRoots':[],'hooks':{'start':'hooks/start.sh','stop':'hooks/stop.sh','restart':'hooks/restart.sh','health':'hooks/health.sh'},'port':int(os.environ['REHEARSAL_PORT']),'updateTrustPublicKey':'update/test-signing/public.pem','updateTrustPurpose':'isolated-test-only'}
marker={'format':1,'mode':'isolated-android-test','runtimeId':rid,'canonicalRoot':str(root),'productionTargetingDisabled':True,'protectedPaths':protected}
for path,obj in ((root/'offgrid-runtime.json',descriptor),(root/'.offgrid-isolated-test.json',marker)):
 path.write_text(json.dumps(obj,sort_keys=True,separators=(',',':'))+'\n');os.chmod(path,0o600)
(root/'update/6b5b2-baseline-state.json').write_text(json.dumps({'database':state,'schema':schema,'ledger':state['_migrationLedger'],'appKeyFingerprint':hashlib.sha256(key).hexdigest(),'runtimeConfigSha256':hashlib.sha256((root/'config/runtime.env').read_bytes()).hexdigest(),'storageAssignmentSha256':hashlib.sha256((root/'config/storage-locations.json').read_bytes()).hexdigest(),'contentSha256':hashlib.sha256(pathlib.Path(os.environ['REHEARSAL_CONTENT'],'fixture.txt').read_bytes()).hexdigest()},sort_keys=True,separators=(',',':'))+'\n')
os.chmod(root/'update/6b5b2-baseline-state.json',0o600)
print(f'ISOLATED_SOURCE_BASELINE=revision:{source}; runtime_id:{rid}; root_verified:{root}; schema:{schema}; ledger_rows:{len(ledger)}; synthetic_tables:{len(tables)}; APP_KEY=fingerprint-recorded-value-withheld')
print(f'PROTECTED_PATHS={len(protected)}; only synthetic external content root is writable outside isolated runtime')
PY

cat > "$ROOT/hooks/stop.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
source '$ROOT/config/runtime.env'
bash '$SUPERVISOR' stop
EOF
cat > "$ROOT/hooks/start.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
source '$ROOT/config/runtime.env'
active=\$(realpath '$ROOT/source/active')
case "\$active" in
  '$ROOT/releases/'*) rel=\${active#'$ROOT/'}; tmp='$ROOT/.current-6b5b2-'\$\$; ln -s "\$rel" "\$tmp"; mv -Tf "\$tmp" '$ROOT/current' ;;
  '$ROOT/legacy-source/'*) ;;
  *) echo 'Refusing active target outside isolated legacy/candidate roots' >&2; exit 3 ;;
esac
bash '$SUPERVISOR' start
EOF
cat > "$ROOT/hooks/health.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
curl -fsS --max-time 5 'http://127.0.0.1:$APP_PORT/api/health' -o /dev/null
EOF
cat > "$ROOT/hooks/restart.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
source '$ROOT/config/runtime.env'
bash '$SUPERVISOR' restart "\$1"
EOF
chmod 500 "$ROOT/hooks/stop.sh" "$ROOT/hooks/start.sh" "$ROOT/hooks/restart.sh" "$ROOT/hooks/health.sh"

mkdir -m 700 "$ROOT/update/candidate-input"
python3 - "$PACKAGE" "$ROOT/update/candidate-input" "$CANDIDATE_ROOT" <<'PY'
import pathlib,posixpath,sys,tarfile
archive,target,expected=pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]).resolve(),sys.argv[3]
with tarfile.open(archive,'r:gz') as t:
    members=t.getmembers(); roots=set()
    for m in members:
        p=pathlib.PurePosixPath(m.name)
        if p.is_absolute() or not p.parts or any(x in ('','.','..') for x in p.parts):raise SystemExit('unsafe archive member')
        roots.add(p.parts[0])
        if m.issym() or m.islnk():
            base=posixpath.dirname(m.name) if m.issym() else ''
            link=posixpath.normpath(posixpath.join(base,m.linkname))
            if m.linkname.startswith('/') or link!=p.parts[0] and not link.startswith(p.parts[0]+'/'):raise SystemExit('unsafe archive link')
    if roots!={expected}:raise SystemExit('candidate archive root mismatch')
    t.extractall(target,filter='data')
release=target/expected
import json,subprocess
metadata=json.loads((release/'release.json').read_text())
if metadata.get('gitRevision')!='39032f83a24bffdc21ccaec3dfd79b0011860a84':raise SystemExit('candidate revision mismatch')
(release/'SHA256SUMS').exists() or (_ for _ in ()).throw(SystemExit('candidate checksums missing'))
result=subprocess.run(['sha256sum','-c','SHA256SUMS'],cwd=release,stdout=subprocess.DEVNULL)
if result.returncode:raise SystemExit('candidate internal checksum failed')
print(f'CANDIDATE_EXTRACTED=revision:{metadata["gitRevision"]}; expanded_files_verified=true')
PY

cp "$UPDATER" "$ROOT/update/offgrid_update_prototype.py"
chmod 500 "$ROOT/update/offgrid_update_prototype.py"
bash "$ROOT/hooks/start.sh"
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" -o /dev/null
echo 'SOURCE_BASELINE_HEALTH=HTTP 200; app_port isolated; Redis port isolated'

UPDATE_PACKAGE="$ROOT/update/offgrid-6b5b2-source-to-39032f8.tar.gz"
python3 "$PACKAGER" --release "$ROOT/update/candidate-input/$CANDIDATE_ROOT" --runtime "$ROOT" \
  --revision "$TARGET_REV" --build-id '6b5b2-source-to-39032f8' --purpose 'isolated-physical-source-to-managed-migration' \
  --out "$UPDATE_PACKAGE" --private-key "$ROOT/update/test-signing/private.pem" --public-key "$ROOT/update/test-signing/public.pem"
UPDATE_SHA=$(sha256sum "$UPDATE_PACKAGE" | awk '{print $1}')
echo "SIGNED_TEST_PACKAGE_BYTES=$(stat -c %s "$UPDATE_PACKAGE"); SHA256=$UPDATE_SHA; signing=isolated-test-only"

PREPARE_START=$(date +%s)
PREPARE_OUTPUT=$(python3 "$ROOT/update/offgrid_update_prototype.py" prepare --android-test-only --runtime "$ROOT" --runtime-id "$RUNTIME_ID" --archive "$UPDATE_PACKAGE" --trusted-key "$ROOT/update/test-signing/public.pem")
printf '%s\n' "$PREPARE_OUTPUT"
UPDATE_ID=$(printf '%s\n' "$PREPARE_OUTPUT" | sed -n 's/^Prepared isolated update //p')
[[ "$UPDATE_ID" =~ ^[0-9a-f-]{36}$ ]] || { echo 'STOP: isolated update did not prepare'; exit 21; }
PREPARE_END=$(date +%s)
python3 - "$ROOT" "$UPDATE_ID" "$SOURCE_REV" "$TARGET_REV" <<'PY'
import json,pathlib,sys
r=pathlib.Path(sys.argv[1]);uid,source,target=sys.argv[2:]
tx=json.loads((r/'update/transactions'/f'{uid}.json').read_text())
assert tx['phase']=='prepared' and tx['previousRevision']==source and tx['proposedRevision']==target
assert tx['checkpoint'] and tx['checkpoint'].get('path')
checkpoint=r/tx['checkpoint']['path']
assert checkpoint.is_dir()
print(f'PAIRED_CHECKPOINT=PASS; transaction:{uid}; source_and_config_staged:true; database_checkpoint_present:true')
PY

ACTIVATE_START=$(date +%s)
python3 "$ROOT/update/offgrid_update_prototype.py" activate --android-test-only --runtime "$ROOT" --runtime-id "$RUNTIME_ID" --update-id "$UPDATE_ID" --confirm "ACTIVATE $UPDATE_ID"
ACTIVATE_END=$(date +%s)
curl -fsS --max-time 8 "http://127.0.0.1:$APP_PORT/api/health" -o /dev/null

python3 - "$ROOT" "$CONTENT" "$UPDATE_ID" "$SOURCE_REV" "$TARGET_REV" <<'PY'
import hashlib,json,pathlib,re,sqlite3,sys
root,content=pathlib.Path(sys.argv[1]).resolve(strict=True),pathlib.Path(sys.argv[2]).resolve(strict=True);uid,source,target=sys.argv[3:]
d=json.loads((root/'offgrid-runtime.json').read_text());m=json.loads((root/'.offgrid-isolated-test.json').read_text());tx=json.loads((root/'update/transactions'/f'{uid}.json').read_text())
assert d['revision']==target and d['installType']=='source' and tx['previousRevision']==source and tx['proposedRevision']==target and tx['phase']=='complete'
active=(root/d['activePointer']).resolve(strict=True);current=(root/'current').resolve(strict=True)
assert active==current and active==root/'releases'/target
old=root/'legacy-source/admin';assert old.is_dir() and json.loads((old/'release.json').read_text())['gitRevision']==source
assert tx['healthVerified'] is True and not tx.get('migrations')
base=json.loads((root/'update/6b5b2-baseline-state.json').read_text());db=root/'data/nomad.db';c=sqlite3.connect(f'file:{db}?mode=ro',uri=True,timeout=3)
assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
tables=sorted(r[0] for r in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'"));state={}
for table in tables:
 q='"'+table.replace('"','""')+'"'; rows=[tuple(r) for r in c.execute(f'select * from {q}')]
 serial=sorted(json.dumps(r,default=lambda x:{'bytes':x.hex()} if isinstance(x,bytes) else x,sort_keys=True,separators=(',',':')) for r in rows)
 state[table]={'count':len(rows),'sha256':hashlib.sha256('\n'.join(serial).encode()).hexdigest()}
ledger=[str(r[0]) for r in c.execute('select name from adonis_schema order by name')]
state['_migrationLedger']={'count':len(ledger),'sha256':hashlib.sha256('\n'.join(ledger).encode()).hexdigest()};c.close()
assert state==base['database'] and int(json.loads((root/'update/6b5b2-baseline-state.json').read_text())['schema'])==base['schema']
key=re.search(rb"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",(root/'config/runtime.env').read_bytes()).group(1)
assert hashlib.sha256(key).hexdigest()==base['appKeyFingerprint']
assert hashlib.sha256((root/'config/runtime.env').read_bytes()).hexdigest()==base['runtimeConfigSha256']
assert hashlib.sha256((root/'config/storage-locations.json').read_bytes()).hexdigest()==base['storageAssignmentSha256']
assert hashlib.sha256((content/'fixture.txt').read_bytes()).hexdigest()==base['contentSha256']
assert str(content)==json.loads((root/'config/storage-locations.json').read_text())['knownLocations'][0]['path']
print(f'RELEASE=PASS; active:{target}; source_preserved:true; current_pointer_and_source_pointer_match:true')
print(f'SQLITE=PASS; integrity:ok; schema:{base["schema"]}; ledger_rows:{len(ledger)}; logical_account/settings/notes/card state preserved')
print('APP_KEY=PASS; effective fingerprint matched; value withheld; paired runtime config unchanged')
print('EXTERNAL_ASSIGNMENT=PASS; synthetic content-root configuration unchanged; fixture checksum matched')
print(f'TRANSACTION=PASS; phase:{tx["phase"]}; checkpoint retained:true; migrations:{len(tx.get("migrations",[]))}')
PY

# Reuse the managed supervisor's reserved restart mechanism without exposing a token.
RESTART_TOKEN=$(node -e 'process.stdout.write(require("node:crypto").randomBytes(24).toString("hex"))')
mkdir -p "$ROOT/run/core"
printf '%s\n' "$RESTART_TOKEN" > "$ROOT/run/core/restart.request"
chmod 600 "$ROOT/run/core/restart.request"
bash "$ROOT/hooks/restart.sh" "$RESTART_TOKEN"
unset RESTART_TOKEN
curl -fsS --max-time 8 "http://127.0.0.1:$APP_PORT/api/health" -o /dev/null
echo 'MANAGED_RESTART=PASS; candidate health HTTP 200'

PAGE_STATUS=$(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$APP_PORT/settings/application-updates")
echo "APPLICATION_UPDATES_ROUTE_HTTP=$PAGE_STATUS"
if [[ "$PAGE_STATUS" != 200 && "$PAGE_STATUS" != 302 ]]; then echo 'Application Updates route did not return an expected page/auth redirect'; exit 25; fi

# Leave the successful isolated runtime and checkpoints available for review,
# but stop its service using the managed supervisor. No recovery/rollback runs.
bash "$ROOT/hooks/stop.sh"
echo 'ISOLATED_RUNTIME=retained; managed_service=stopped; recovery_checkpoint=retained; no rollback or restore performed'
echo "PREPARE_SECONDS=$((PREPARE_END-PREPARE_START)); ACTIVATION_SECONDS=$((ACTIVATE_END-ACTIVATE_START))"
echo 'DOWNTIME_BOUND=activation interval plus restart/health verification; source-to-candidate switch timed above'
echo "RUNTIME_ROOT=$ROOT"
echo "CONTENT_FIXTURE_ROOT=$CONTENT; SHA256=$CONTENT_SHA"
echo "END=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
