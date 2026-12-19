#!/data/data/com.termux/files/usr/bin/bash
# Create a fresh, isolated baseline for the authorized 6B.3D upgrade rehearsal.
set -euo pipefail
umask 077
DL="$HOME/storage/downloads"
BASE_ARCHIVE="$DL/offgrid-6a1-a35452f-6b3d-baseline.tar.gz"
TARGET_ARCHIVE="$DL/offgrid-android-arm64-6a4a-85f4c82.tar.gz"
RUNTIME_ID="6b3a-20261218-6b3d-44ac931"
ROOT="$HOME/offgrid-update-$RUNTIME_ID"
APP_PORT=18088
REDIS_PORT=16383
OUT="$DL/offgrid-6b3d-bootstrap.txt"
exec >"$OUT" 2>&1

echo "6B.3D ISOLATED BASELINE BOOTSTRAP"
echo "STARTED=$(date -Iseconds)"
echo "TERMUX_HOME=$HOME"
echo "ARCH=$(uname -m) PREFIX=$PREFIX"
[[ "$(uname -m)" == aarch64 && "$PREFIX" == /data/data/com.termux/files/usr ]]
command -v python3 >/dev/null; command -v node >/dev/null; command -v redis-server >/dev/null
node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)'
[[ -f "$BASE_ARCHIVE.sha256" && -f "$TARGET_ARCHIVE.sha256" ]]
BASE_EXPECTED=$(awk 'NR==1 {print $1}' "$BASE_ARCHIVE.sha256")
TARGET_EXPECTED=$(awk 'NR==1 {print $1}' "$TARGET_ARCHIVE.sha256")
BASE_ACTUAL=$(sha256sum "$BASE_ARCHIVE" | awk '{print $1}')
TARGET_ACTUAL=$(sha256sum "$TARGET_ARCHIVE" | awk '{print $1}')
[[ "$BASE_EXPECTED" == "$BASE_ACTUAL" && "$TARGET_EXPECTED" == "$TARGET_ACTUAL" ]] || { echo "A previously verified Android package checksum changed."; exit 9; }
echo "BASELINE_PACKAGE_SHA256=$BASE_ACTUAL"
echo "TARGET_PACKAGE_SHA256=$TARGET_ACTUAL"
df -Pk "$HOME" | tail -1
[[ ! -e "$ROOT" && ! -L "$ROOT" ]] || { echo "REFUSED: fresh target already exists: $ROOT"; exit 11; }
for port in "$APP_PORT" "$REDIS_PORT"; do
  python3 - "$port" <<'PY'
import socket,sys
s=socket.socket()
try:s.bind(('127.0.0.1',int(sys.argv[1])))
except OSError:raise SystemExit(f"Port {sys.argv[1]} already in use")
finally:s.close()
PY
done

INSTALLER="$DL/install_prebuilt_termux.sh"
[[ -x "$INSTALLER" || -f "$INSTALLER" ]]
echo "INSTALL_BEGIN root=$ROOT app_port=$APP_PORT redis_port=$REDIS_PORT"
bash "$INSTALLER" "$BASE_ARCHIVE" "$ROOT" "$APP_PORT" "$REDIS_PORT" --storage-mode isolated --yes

mkdir -m 700 -p "$ROOT/update/hooks" "$ROOT/test-fixtures/content" "$ROOT/shared/Notes" "$ROOT/shared/Books"
printf '# 6B.3D synthetic upgrade note\n\nPersistent note fixture marker: 6b3d-note-amber-7f2d.\n' > "$ROOT/shared/Notes/6B.3D upgrade fixture.md"
printf '6B.3D authorized File Manager fixture marker: 6b3d-file-cedar-91a4.\n' > "$ROOT/shared/Books/6B.3D file-manager fixture.txt"
printf 'synthetic offline acceptance content\n' > "$ROOT/test-fixtures/content/fixture.txt"
chmod 600 "$ROOT/shared/Notes/6B.3D upgrade fixture.md" "$ROOT/shared/Books/6B.3D file-manager fixture.txt" "$ROOT/test-fixtures/content/fixture.txt"

cat > "$ROOT/update/hooks/start.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
source "$ROOT/config/runtime.env"
exec bash "$ROOT/supervisor/termux_core.sh" start
EOF
cat > "$ROOT/update/hooks/stop.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
source "$ROOT/config/runtime.env"
exec bash "$ROOT/supervisor/termux_core.sh" stop
EOF
cat > "$ROOT/update/hooks/health.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
EOF
chmod 500 "$ROOT/update/hooks/start.sh" "$ROOT/update/hooks/stop.sh" "$ROOT/update/hooks/health.sh"

export OFFGRID_6B3D_ROOT="$ROOT" OFFGRID_6B3D_ID="$RUNTIME_ID" OFFGRID_6B3D_APP_PORT="$APP_PORT"
python3 - <<'PY'
import hashlib,json,os,pathlib,re,sqlite3,subprocess
root=pathlib.Path(os.environ['OFFGRID_6B3D_ROOT']).resolve(strict=True)
runtime_id=os.environ['OFFGRID_6B3D_ID']; app_port=int(os.environ['OFFGRID_6B3D_APP_PORT'])
db=root/'data/nomad.db'; config=root/'config/runtime.env'; current=(root/'current').resolve(strict=True)
meta=json.loads((current/'release.json').read_text())
text=config.read_text(); keys=re.findall(r"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",text)
if len(keys)!=1 or len(keys[0])<32:raise SystemExit('APP_KEY source missing or ambiguous; value withheld')
conn=sqlite3.connect(f'file:{db}?mode=ro',uri=True)
if conn.execute('pragma integrity_check').fetchone()[0]!='ok':raise SystemExit('baseline DB integrity failed')
tables={r[0] for r in conn.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'")}
ledger=next((t for t in ('adonis_schema','schema_migrations') if t in tables),None)
if not ledger:raise SystemExit('migration ledger not found')
cols=[r[1] for r in conn.execute(f'pragma table_info("{ledger}")')]
identity=next((c for c in ('name','migration','id') if c in cols),None)
if not identity:raise SystemExit('migration ledger identity column unavailable')
rows=[str(r[0]) for r in conn.execute(f'select "{identity}" from "{ledger}" order by "{identity}"')]
version=int(conn.execute('pragma user_version').fetchone()[0]);conn.close()
protected=[pathlib.Path.home()/'nomad-m2b',pathlib.Path.home()/'nomad',pathlib.Path.home()/'.nomad_env',pathlib.Path.home()/'storage/shared/Books',pathlib.Path.home()/'offgrid-update-6b3a-20261218-a12f-5c7d4e']
protected.extend(pathlib.Path.home().glob('nomad-src-*'))
protected=[str(x.resolve(strict=False)) for x in protected]
descriptor={'format':1,'installType':'prebuilt','revision':str(meta['gitRevision']),'activePointer':'current','configPath':'config/runtime.env','databasePath':'data/nomad.db','keyFile':'config/runtime.env','configFiles':['config/runtime.env'],'migrationTable':ledger,'migrationIdentityColumn':identity,'migrationLedgerCount':len(rows),'migrationLedgerSha256':hashlib.sha256('\n'.join(rows).encode()).hexdigest(),'schemaVersion':version,'platform':'android','architecture':'arm64','nodeMajor':24,'nodeAbi':137,'isolatedAndroidTestOnly':True,'productionTargetingDisabled':True,'runtimeId':runtime_id,'canonicalRoot':str(root),'contentRoots':['shared/Notes','shared/Books','test-fixtures/content'],'hooks':{'start':'update/hooks/start.sh','stop':'update/hooks/stop.sh','health':'update/hooks/health.sh'},'port':int(os.environ['OFFGRID_6B3D_APP_PORT'])}
marker={'format':1,'mode':'isolated-android-test','runtimeId':runtime_id,'canonicalRoot':str(root),'productionTargetingDisabled':True,'protectedPaths':protected}
for path,obj in ((root/'offgrid-runtime.json',descriptor),(root/'.offgrid-isolated-test.json',marker)):
 path.write_text(json.dumps(obj,sort_keys=True,separators=(',',':'))+'\n');os.chmod(path,0o600)
# Keep all test storage mappings inside this disposable runtime. Register only
# the synthetic Notes and Books folders; no production storage is discovered.
storage={'assignments':{'notes':['internal-shared'],'books':['internal-shared']},'knownLocations':[{'id':'internal-shared','label':'Isolated OFFGRID Internal Shared Storage','path':str(root/'shared'),'kind':'internal'}]}
storage_path=root/'config/storage-locations.json'
storage_path.write_text(json.dumps(storage,sort_keys=True,separators=(',',':'))+'\n');os.chmod(storage_path,0o600)
keys_dir=root/'update/test-signing';keys_dir.mkdir(mode=0o700)
code="const c=require('node:crypto'),f=require('node:fs');const k=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}),{mode:0o600});"
subprocess.run(['node','-e',code,str(keys_dir/'private.pem'),str(keys_dir/'public.pem')],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
print(f'ISOLATED_RUNTIME=verified; root={root}; runtime_id={runtime_id}; revision={descriptor["revision"]}; port={app_port}')
print(f'APP_KEY=one persistent assignment, value withheld; DATABASE={db}; migration_ledger={ledger}; rows={len(rows)}; schema={version}')
print('SQLITE=integrity ok; marker excludes production; production, 6B.3C root, user Books and source releases protected')
print('TEST_CONTENT=synthetic note and authorized Books file created only under the isolated root')
PY

cp "$DL/offgrid_update_prototype.py" "$ROOT/update/offgrid_update_prototype.py"
cp "$DL/package_android_update_test.py" "$ROOT/update/package_android_update_test.py"
chmod 500 "$ROOT/update/offgrid_update_prototype.py" "$ROOT/update/package_android_update_test.py"
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/notes" >/dev/null
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
python3 - "$ROOT/data/nomad.db" <<'PY'
import sqlite3,sys,time
c=sqlite3.connect(sys.argv[1])
tables={r[0] for r in c.execute("select name from sqlite_master where type='table'")}
if 'custom_service_cards' in tables:
 c.execute("insert into custom_service_cards(name,description,url,port,icon,accent_color,open_in_new_tab,availability_indicator,display_order,created_at,updated_at) values(?,?,?,?,?,?,?,?,?,?,?)",('6B.3D Synthetic Card','Isolated upgrade fixture','http://127.0.0.1:18088/',18088,'IconWorld','#4D5530',1,0,9001,int(time.time()*1000),int(time.time()*1000)))
c.commit();c.close()
PY
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/notes" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert any(x.get("title")=="6B.3D upgrade fixture" for x in d.get("items", []))'
echo "BASELINE_HEALTH=HTTP 200"
echo "BASELINE_RELEASE=$ROOT/current/release.json"
echo "BASELINE_RUNTIME=$ROOT"
echo "BASELINE_FIXTURE_NOTE_SHA256=$(sha256sum "$ROOT/shared/Notes/6B.3D upgrade fixture.md" | awk '{print $1}')"
echo "BASELINE_FIXTURE_FILE_SHA256=$(sha256sum "$ROOT/shared/Books/6B.3D file-manager fixture.txt" | awk '{print $1}')"
echo "BASELINE_DONE=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
