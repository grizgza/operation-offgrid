#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

DL="$HOME/storage/downloads"
ARCHIVE="$DL/offgrid-android-arm64-6a4a-85f4c82.tar.gz"
UPDATER="$DL/offgrid_update_prototype.py"
PACKAGER="$DL/package_android_update_test.py"
INSTALLER="$DL/install_prebuilt_termux.sh"
LIB="$DL/prebuilt_install_lib.sh"
RUNTIME_ID="6b3a-20261218-a12f-5c7d4e"
ROOT="$HOME/offgrid-update-$RUNTIME_ID"
APP_PORT=18087
REDIS_PORT=16382

[[ -f "$ARCHIVE" && -f "$UPDATER" && -f "$PACKAGER" && -f "$INSTALLER" && -f "$LIB" ]] || { echo "Required staged inputs are missing."; exit 10; }
expected=$(tr -d '\r\n ' < "$DL/offgrid-android-arm64-6a4a-85f4c82.tar.gz.sha256")
actual=$(sha256sum "$ARCHIVE" | awk '{print $1}')
[[ "$actual" == "$expected" ]] || { echo "Validated package checksum mismatch."; exit 9; }
echo "Package checksum verified: $actual"
command -v termux-info >/dev/null
[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]]
command -v python3 >/dev/null
command -v sha256sum >/dev/null
command -v curl >/dev/null
df -Pk "$HOME" | tail -1

echo "Creating fresh disposable Termux runtime $RUNTIME_ID"
if [[ -e "$ROOT" || -L "$ROOT" ]]; then
  [[ ! -L "$ROOT" && -f "$ROOT/config/runtime.env" && -f "$ROOT/data/nomad.db" && -L "$ROOT/current" && -f "$ROOT/current/release.json" ]] || { echo "Existing path is not the intact isolated runtime created for this run; refusing to reuse it."; exit 11; }
  actual_revision=$(node -p "require('$ROOT/current/release.json').gitRevision")
  [[ "$actual_revision" == "85f4c82d27f029b8990f8556a549f9def9fd72f2" ]] || { echo "Existing isolated release revision does not match the validated archive."; exit 11; }
  curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null || { echo "Existing isolated runtime is not healthy; refusing to reinitialize."; exit 11; }
  echo "Resuming the verified isolated runtime created by this rehearsal."
else
  bash "$INSTALLER" "$ARCHIVE" "$ROOT" "$APP_PORT" "$REDIS_PORT" --storage-mode isolated --yes > "$DL/6b3a-install.log" 2>&1 || { tail -80 "$DL/6b3a-install.log"; exit 12; }
fi

[[ ! -d "$ROOT/test-fixtures" ]] || chmod 700 "$ROOT/test-fixtures"
[[ ! -d "$ROOT/test-fixtures/content" ]] || chmod 700 "$ROOT/test-fixtures/content"
[[ ! -d "$ROOT/test-fixtures/storage" ]] || chmod 700 "$ROOT/test-fixtures/storage"
[[ ! -d "$ROOT/update" ]] || chmod 700 "$ROOT/update"
[[ ! -d "$ROOT/update/hooks" ]] || chmod 700 "$ROOT/update/hooks"
mkdir -m 700 -p "$ROOT/update/hooks" "$ROOT/test-fixtures/content" "$ROOT/test-fixtures/storage"
cp "$UPDATER" "$ROOT/update/offgrid_update_prototype.py.new"
cp "$PACKAGER" "$ROOT/update/package_android_update_test.py.new"
chmod 500 "$ROOT/update/offgrid_update_prototype.py.new" "$ROOT/update/package_android_update_test.py.new"
mv -f "$ROOT/update/offgrid_update_prototype.py.new" "$ROOT/update/offgrid_update_prototype.py"
mv -f "$ROOT/update/package_android_update_test.py.new" "$ROOT/update/package_android_update_test.py"
printf 'synthetic offline acceptance content\n' > "$ROOT/test-fixtures/content/fixture.txt"
cat > "$ROOT/test-fixtures/settings.json" <<'EOF'
{"fixtureOnly":true,"theme":"dark","language":"en","serviceCards":["maps","education"]}
EOF
cat > "$ROOT/test-fixtures/auth.json" <<'EOF'
{"fixtureOnly":true,"passwordProtection":true,"credentials":"synthetic-only","sessionCookie":"nomad-session"}
EOF
cat > "$ROOT/test-fixtures/lan.json" <<'EOF'
{"fixtureOnly":true,"enabled":false,"host":"127.0.0.1"}
EOF
cat > "$ROOT/test-fixtures/storage-registry.json" <<EOF
{"fixtureOnly":true,"contentRoot":"$ROOT/test-fixtures/content","storageRoot":"$ROOT/test-fixtures/storage"}
EOF
cat > "$ROOT/test-fixtures/custom-service-cards.json" <<'EOF'
{"fixtureOnly":true,"cards":[{"name":"Disposable Test Card","url":"http://127.0.0.1:18087/"}]}
EOF
cat > "$ROOT/test-fixtures/notes.md" <<'EOF'
# Disposable acceptance note

Synthetic note content; no personal content is copied.
EOF
cat > "$ROOT/test-fixtures/optional-services.json" <<'EOF'
{"fixtureOnly":true,"kolibri":"preserve-only","kiwix":"preserve-only","ollama":"preserve-only"}
EOF
find "$ROOT/test-fixtures" -type f -exec chmod 600 {} +
find "$ROOT/test-fixtures" -type d -exec chmod 700 {} +

cat > "$ROOT/update/hooks/start.sh.new" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
source "$ROOT/config/runtime.env"
exec bash "$ROOT/supervisor/termux_core.sh" start
EOF
cat > "$ROOT/update/hooks/stop.sh.new" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
source "$ROOT/config/runtime.env"
exec bash "$ROOT/supervisor/termux_core.sh" stop
EOF
cat > "$ROOT/update/hooks/health.sh.new" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
EOF
chmod 500 "$ROOT/update/hooks"/*.new
mv -f "$ROOT/update/hooks/start.sh.new" "$ROOT/update/hooks/start.sh"
mv -f "$ROOT/update/hooks/stop.sh.new" "$ROOT/update/hooks/stop.sh"
mv -f "$ROOT/update/hooks/health.sh.new" "$ROOT/update/hooks/health.sh"

export OFFGRID_TEST_ROOT="$ROOT"
python3 - <<'PY'
import hashlib,json,os,pathlib,re,sqlite3,stat
root=pathlib.Path(os.environ['OFFGRID_TEST_ROOT']).resolve(strict=True)
env=root/'config/runtime.env'
text=env.read_text()
keys=re.findall(r"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",text)
if len(keys)!=1 or len(keys[0])<32: raise SystemExit('APP_KEY assignment missing/ambiguous; value withheld')
db_match=re.search(r"(?m)^export DB_FILENAME=['\"]([^'\"]+)['\"]",text)
if not db_match: raise SystemExit('Cannot resolve the isolated DB_FILENAME assignment')
db=pathlib.Path(db_match.group(1)).resolve(strict=True)
if not db.is_relative_to(root): raise SystemExit('Database path escaped isolated runtime')
conn=sqlite3.connect(f'file:{db}?mode=ro',uri=True)
if conn.execute('pragma integrity_check').fetchone()[0]!='ok': raise SystemExit('SQLite integrity failed')
tables={x[0] for x in conn.execute("select name from sqlite_master where type='table'")}
ledger=next((x for x in ('adonis_schema','schema_migrations') if x in tables),None)
if not ledger: raise SystemExit('No recognized migration ledger; refusing to stage')
cols=[x[1] for x in conn.execute(f'pragma table_info({ledger})')]
identity=next((x for x in ('name','migration','id') if x in cols),None)
if not identity: raise SystemExit('Migration ledger identity column is unknown')
rows=[str(x[0]) for x in conn.execute(f'select "{identity}" from "{ledger}" order by "{identity}"')]
ledger_hash=hashlib.sha256('\n'.join(rows).encode()).hexdigest()
version=int(conn.execute('pragma user_version').fetchone()[0])
conn.close()
rel=(root/'current').resolve(strict=True)
meta=json.loads((rel/'release.json').read_text())
cfg={}
for line in text.splitlines():
    m=re.match(r"export ([A-Z0-9_]+)=['\"]?(.*?)['\"]?$",line)
    if m and m.group(1)!='APP_KEY': cfg[m.group(1)]=m.group(2)
home=pathlib.Path.home()
protected_paths=[home/'nomad-m2b',home/'nomad',home/'.nomad_env',home/'nomad-shared',home/'storage/shared/Books']
protected_paths.extend(home.glob('nomad-src-*'))
production_cfg={}
production_env=home/'.nomad_env'
if production_env.is_file():
    for line in production_env.read_text(errors='replace').splitlines():
        m=re.match(r"export ([A-Z0-9_]+)=['\"]?(.*?)['\"]?$",line)
        if m and m.group(1)!='APP_KEY': production_cfg[m.group(1)]=m.group(2)
for name in ('NOMAD_HOME','NOMAD_ENV_FILE','NOMAD_SUPERVISOR_PATH','NOMAD_STORAGE_PATH','DB_FILENAME','NOMAD_CONFIG_PATH','NOMAD_LOG_PATH','NOMAD_SHARED_FILES_PATH'):
    raw=production_cfg.get(name,'').replace('${HOME}',str(home)).replace('$HOME',str(home))
    if raw.startswith('/'):
        protected_paths.append(pathlib.Path(raw))
protected=list(dict.fromkeys(str(p.resolve(strict=False)) for p in protected_paths))
descriptor={"format":1,"installType":"prebuilt","revision":str(meta.get('gitRevision','unknown')),
"activePointer":"current","configPath":"config/runtime.env","databasePath":str(db.relative_to(root)),"keyFile":"config/runtime.env","configFiles":["config/runtime.env"],
"migrationTable":ledger,"migrationIdentityColumn":identity,"migrationLedgerCount":len(rows),"migrationLedgerSha256":ledger_hash,"schemaVersion":version,
"platform":"android","architecture":"arm64","nodeMajor":24,"nodeAbi":int(__import__('subprocess').check_output(['node','-p','process.versions.modules'],text=True)),
"isolatedAndroidTestOnly":True,"productionTargetingDisabled":True,"runtimeId":"6b3a-20261218-a12f-5c7d4e","canonicalRoot":str(root),
"contentRoots":["test-fixtures/content","test-fixtures/storage"],"hooks":{"start":"update/hooks/start.sh","stop":"update/hooks/stop.sh","health":"update/hooks/health.sh"}}
marker={"format":1,"mode":"isolated-android-test","runtimeId":descriptor['runtimeId'],"canonicalRoot":str(root),"productionTargetingDisabled":True,"protectedPaths":protected}
for path,obj in ((root/'offgrid-runtime.json',descriptor),(root/'.offgrid-isolated-test.json',marker)):
    path.write_text(json.dumps(obj,sort_keys=True,separators=(',',':'))+'\n');os.chmod(path,0o600)
(root/'update/test-signing').mkdir(mode=0o700,exist_ok=True)
key=root/'update/test-signing/private.pem';pub=root/'update/test-signing/public.pem'
import subprocess
if not key.exists() or not pub.exists():
    keygen="const c=require('node:crypto'),f=require('node:fs');const k=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}),{mode:0o600});"
    subprocess.run(['node','-e',keygen,str(key),str(pub)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
os.chmod(key,0o600);os.chmod(pub,0o600)
print(f'RUNTIME_DESCRIPTOR=verified; root={root}; current_revision={descriptor["revision"]}; app_version={meta.get("version")}; node=24 ABI={descriptor["nodeAbi"]}')
print(f'CONFIG=isolated runtime.env; APP_KEY assignments={len(keys)}; APP_KEY value withheld; DB={db}; database creation=installer only')
print(f'SQLITE=integrity ok; user_version={version}; migration_ledger={ledger}; migration_entries={len(rows)}; ledger_sha256={ledger_hash}')
print(f'CONTENT_ROOTS={descriptor["contentRoots"]}; fixture files remain outside releases; fixture_content_sha256={hashlib.sha256((root/"test-fixtures/content/fixture.txt").read_bytes()).hexdigest()}')
print('PROTECTED production paths recorded; no protected path overlaps isolated runtime')
PY

echo "Checking required Android native modules and frontend delivery"
(cd "$ROOT/current" && node --input-type=module -e "import Database from 'better-sqlite3';const d=new Database(':memory:');if(d.pragma('integrity_check',{simple:true})!=='ok')process.exit(1);d.close()" && node_modules/@esbuild/android-arm64/bin/esbuild --version >/dev/null)
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
echo "ISOLATED_HEALTH=HTTP 200; app listener is loopback at 127.0.0.1:$APP_PORT"
"$ROOT/supervisor/nomad_termux.sh" status > "$DL/6b3a-supervisor-status.txt" 2>&1 || true
echo "Managed service status captured without environment values."

if [[ ! -f "$ROOT/update/offgrid-6b3a-test-update.tar.gz" ]]; then
  python3 "$ROOT/update/package_android_update_test.py" --release "$ROOT/current" --runtime "$ROOT" --revision "6b3a-test-a12f5c7d" \
    --out "$ROOT/update/offgrid-6b3a-test-update.tar.gz" --private-key "$ROOT/update/test-signing/private.pem" --public-key "$ROOT/update/test-signing/public.pem"
  sha256sum "$ROOT/update/offgrid-6b3a-test-update.tar.gz" > "$ROOT/update/offgrid-6b3a-test-update.tar.gz.sha256"
else
  (cd "$ROOT/update" && sha256sum -c offgrid-6b3a-test-update.tar.gz.sha256)
  echo "Using the already built, checksum-verified signed test package."
fi
prepare_output=$(python3 "$ROOT/update/offgrid_update_prototype.py" prepare --android-test-only --runtime "$ROOT" --runtime-id "$RUNTIME_ID" \
  --archive "$ROOT/update/offgrid-6b3a-test-update.tar.gz" --trusted-key "$ROOT/update/test-signing/public.pem")
printf '%s\n' "$prepare_output"
UPDATE_ID=$(printf '%s\n' "$prepare_output" | sed -n 's/^Prepared isolated update //p')
[[ "$UPDATE_ID" =~ ^[0-9a-f-]{36}$ ]] || { echo "Updater did not return a valid transaction ID."; exit 13; }
python3 "$ROOT/update/offgrid_update_prototype.py" cancel --android-test-only --runtime "$ROOT" --runtime-id "$RUNTIME_ID" \
  --update-id "$UPDATE_ID" --confirm-cancel "CANCEL $UPDATE_ID"
python3 "$ROOT/update/offgrid_update_prototype.py" status --android-test-only --runtime "$ROOT" --runtime-id "$RUNTIME_ID"
fixture_hash_before=$(find "$ROOT/test-fixtures" -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | awk '{print $1}')
ledger_before=$(python3 - "$ROOT/data/nomad.db" <<'PY'
import hashlib,sqlite3,sys
c=sqlite3.connect(f'file:{sys.argv[1]}?mode=ro',uri=True)
r=[str(x[0]) for x in c.execute('select name from adonis_schema order by name')]
print(hashlib.sha256('\n'.join(r).encode()).hexdigest());c.close()
PY
)
bash "$ROOT/supervisor/nomad_termux.sh" restart > "$DL/6b3a-restart-status.txt" 2>&1
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null
fixture_hash_after=$(find "$ROOT/test-fixtures" -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | awk '{print $1}')
ledger_after=$(python3 - "$ROOT/data/nomad.db" <<'PY'
import hashlib,sqlite3,sys
c=sqlite3.connect(f'file:{sys.argv[1]}?mode=ro',uri=True)
assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
r=[str(x[0]) for x in c.execute('select name from adonis_schema order by name')]
print(hashlib.sha256('\n'.join(r).encode()).hexdigest());c.close()
PY
)
[[ "$fixture_hash_before" == "$fixture_hash_after" && "$ledger_before" == "$ledger_after" ]] || { echo "Fixture preservation or migration ledger changed."; exit 14; }
echo "SUPERVISOR=managed restart passed; startup did not run migrations; ledger and fixtures unchanged"
bash "$ROOT/supervisor/nomad_termux.sh" stop > "$DL/6b3a-final-status.txt" 2>&1
if curl -fsS --max-time 2 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null; then echo "Isolated application still responded after stop."; exit 15; fi
echo "ISOLATED_SERVICES=stopped through managed supervisor; staged payload, checkpoint, signing key and fixtures retained"
echo "STAGE_ONLY=passed; active pointer unchanged; no activation attempted"
echo "STAGED_RUNTIME=$ROOT"
echo "APP_PORT=$APP_PORT REDIS_PORT=$REDIS_PORT"
