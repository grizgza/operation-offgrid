#!/data/data/com.termux/files/usr/bin/bash
# Prepare the second, browser-driven update package; does not activate it.
set -euo pipefail
umask 077
RID='6b3a-20261218-6b3d-44ac931'
ROOT="$HOME/offgrid-update-$RID"
BASE='628da82eb5d52ecda720e9d1ee8e66843f5ad1cf'
TARGET='a21989d66ee5bb1f99e66d68e077850075326a9b'
SD='/storage/FF72-BBDE/Download'
[[ $# == 4 ]] || { echo 'Usage: termux_6b4c_prepare_candidate.sh TARGET_REVISION BASE_REVISION BUILD_ARCHIVE BUILD_SHA256' >&2; exit 2; }
TARGET="$1" BASE="$2" ARCHIVE="$3" EXPECTED="$4"
[[ "$TARGET" =~ ^[a-f0-9]{40}$ && "$BASE" =~ ^[a-f0-9]{40}$ && "$EXPECTED" =~ ^[a-f0-9]{64}$ ]]
TOOLS="$HOME/storage/downloads/package_android_update_test.py"
BUILD_ID="6b4c-browser-candidate-${TARGET:0:7}"
ARCHIVE_LABEL=$(basename "$ARCHIVE" .tar.gz)
OUT="$HOME/storage/downloads/offgrid-6b4c-candidate-package-${TARGET:0:7}-${ARCHIVE_LABEL}.txt"
PACKAGE="$SD/offgrid-6b4c-browser-candidate-${TARGET:0:7}.tar.gz"
APP_PORT=18088
[[ ! -e "$OUT" && ! -e "$PACKAGE" && -f "$ARCHIVE" && -f "$TOOLS" ]] || { echo 'Refusing unexpected output or missing candidate inputs.' >&2; exit 2; }
exec >"$OUT" 2>&1
trap 'code=$?; echo "SCRIPT_ERROR=exit-$code line-$LINENO"' ERR
echo "STARTED=$(date -Iseconds)"
df -Pk "$HOME" /storage/emulated/0 /storage/FF72-BBDE 2>&1 || true
[[ "$(uname -m)" == aarch64 && "$(node -p 'process.versions.node.split(`.`)[0]')" == 24 ]]
[[ "$(sha256sum "$ARCHIVE" | cut -d' ' -f1)" == "$EXPECTED" ]]
[[ -w "$SD" ]]
python3 - "$ROOT" "$RID" "$BASE" "$TARGET" <<'PY'
import fcntl,hashlib,json,os,pathlib,re,sqlite3,sys,urllib.request
root=pathlib.Path(sys.argv[1]).resolve(strict=True);rid,base,target=sys.argv[2:]
d=json.loads((root/'offgrid-runtime.json').read_text());m=json.loads((root/'.offgrid-isolated-test.json').read_text())
assert d['runtimeId']==m['runtimeId']==rid and d['canonicalRoot']==m['canonicalRoot']==str(root)
assert d['productionTargetingDisabled'] is m['productionTargetingDisabled'] is True and m['mode']=='isolated-android-test'
assert d['revision']==base and (root/'current').resolve()==root/'releases'/base
assert (root/'releases/85f4c82d27f029b8990f8556a549f9def9fd72f2').is_dir()
protected=m['protectedPaths']
for item in protected:
    p=pathlib.Path(item); q=p.resolve(strict=False)
    assert not (q==root or root in q.parents or q in root.parents)
baseline=json.loads((root/'update/6b3d-baseline-state.json').read_text())
env=(root/'config/runtime.env').read_bytes();key=re.search(rb"(?m)^export APP_KEY=['\"]?([^'\"\n]+)",env).group(1)
assert hashlib.sha256(key).hexdigest()==baseline['appKeyFingerprint']
for rel,h in baseline['config'].items(): assert hashlib.sha256((root/rel).read_bytes()).hexdigest()==h
for rel,h in baseline['fixtures'].items(): assert hashlib.sha256((root/rel).read_bytes()).hexdigest()==h
db=pathlib.Path(d['databasePath']);db=db if db.is_absolute() else root/db
c=sqlite3.connect(f'file:{db}?mode=ro',uri=True);assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
ledger=[str(r[0]) for r in c.execute('select name from adonis_schema order by name')]
assert len(ledger)==33 and c.execute("select count(*) from native_notes where title='6B.3D upgrade fixture'").fetchone()[0]==1
assert c.execute("select count(*) from custom_service_cards where name='6B.3D Synthetic Card'").fetchone()[0]==1;c.close()
with (root/'update/update.lock').open('r+') as f: fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB);fcntl.flock(f,fcntl.LOCK_UN)
try:
    with urllib.request.urlopen(f'http://127.0.0.1:{sys.argv[0] if False else 18088}/api/health',timeout=3) as response: assert response.status==200
except Exception as e: raise SystemExit(f'Isolated baseline health failed: {type(e).__name__}')
production=pathlib.Path.home()/'nomad-m2b'
production_source=pathlib.Path.home()/'nomad-src-ai-a35452f/admin'
assert production.is_dir() and production_source.is_dir()
matching=[]
for proc in pathlib.Path('/proc').glob('[0-9]*'):
    try:
        cwd=pathlib.Path(os.readlink(proc/'cwd'))
        if cwd==production_source: matching.append(proc.name)
    except (OSError,PermissionError): pass
assert matching, 'expected production source release is not running'
with urllib.request.urlopen('http://127.0.0.1:8080/api/health',timeout=4) as response: assert response.status==200
print(f'BASELINE=PASS id={rid} revision={base} health=200 SQLite=ok ledger=33 config=preserved APP_KEY=fingerprint-match fixtures=3/3 prior=85f4 retained')
print(f'PRODUCTION_READ_ONLY=PASS revision=a35452f source=nomad-src-ai-a35452f pids={len(matching)} health=200')
PY

# Termux cannot read netlink/procfs listener tables. The managed service's
# socket was independently confirmed with `adb shell ss`; confirm loopback
# health and that the same isolated port cannot be reached at the WLAN address.
python3 - "$APP_PORT" 192.168.50.54 <<'PY'
import socket,sys,urllib.request
port=int(sys.argv[1]);lan=sys.argv[2]
with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health',timeout=3) as r: assert r.status==200
try:
    with socket.create_connection((lan,port),timeout=2): raise SystemExit('isolated port is reachable on LAN')
except OSError: pass
print(f'ISOLATED_BINDING=PASS loopback_health=200 LAN={lan}:{port}_unreachable')
PY

PRIVATE_KEY="$ROOT/update/test-signing/private.pem"
PUBLIC_KEY="$ROOT/update/test-signing/public.pem"
python3 "$TOOLS" --release "$(realpath "$ROOT/current")" --overlay-build "$ARCHIVE" \
  --runtime "$ROOT" --revision "$TARGET" --build-id "$BUILD_ID" \
  --purpose 'isolated-6b4c-physical-browser-update-candidate' \
  --out "$PACKAGE" --private-key "$PRIVATE_KEY" --public-key "$PUBLIC_KEY"
sha256sum "$PACKAGE" > "$PACKAGE.sha256"
sha256sum -c "$PACKAGE.sha256"
python3 - "$PACKAGE" "$ROOT" "$TARGET" <<'PY'
import hashlib,json,pathlib,sys,tarfile
p=pathlib.Path(sys.argv[1]);root=pathlib.Path(sys.argv[2]);target=sys.argv[3]
with tarfile.open(p,'r:gz') as outer:
    manifest=json.load(outer.extractfile('manifest.json'))
    payload=outer.extractfile('payload.tar.gz').read()
assert hashlib.sha256(payload).hexdigest()==manifest['package']['sha256']
assert manifest['revision']==target and manifest['sourceRevision']==target
assert manifest['supportedFrom']==[{'installType':'prebuilt','revision':'628da82eb5d52ecda720e9d1ee8e66843f5ad1cf'}]
assert manifest['database']['migrations']==[] and manifest['database']['schemaFrom']==manifest['database']['schemaTo']==0
with tarfile.open(fileobj=__import__('io').BytesIO(payload),mode='r:gz') as t:
    release=json.load(t.extractfile('release.json'))
    ui=[x for x in t.getnames() if x.startswith('build/')]
    assert release['gitRevision']==target and any(x.endswith('application-updates-') or x.startswith('build/public/assets/application-updates-') for x in ui)
print(f'CANDIDATE_PACKAGE=PASS bytes={p.stat().st_size} revision={target} migrations=0 build_files={len(ui)}')
PY
echo "PACKAGE_SHA256=$(sha256sum "$PACKAGE" | cut -d' ' -f1)"
echo "FINISHED=$(date -Iseconds)"
du -sk "$ROOT" "$ROOT/releases" "$ROOT/update"
df -Pk "$HOME" /storage/emulated/0 /storage/FF72-BBDE 2>&1 || true
