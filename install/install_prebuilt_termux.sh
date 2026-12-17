#!/data/data/com.termux/files/usr/bin/bash
# Install a verified Android/Termux package into a new, isolated runtime root.
set -euo pipefail
umask 077

fail() { printf 'OFFGRID installer: %s\n' "$*" >&2; exit 1; }
[[ $# -ge 2 && $# -le 4 ]] || fail "Usage: $0 ARCHIVE NEW_RUNTIME_HOME [APP_PORT] [REDIS_PORT]"
archive=$(realpath "$1")
root=$(realpath -m "$2")
app_port=${3:-8080}
redis_port=${4:-6379}
[[ -f $archive && -f "$archive.sha256" ]] || fail 'Archive and .sha256 sidecar are both required.'
[[ -n ${PREFIX:-} && -x "$PREFIX/bin/node" && -x "$PREFIX/bin/termux-info" ]] || fail 'Run this from official Termux.'
[[ $(dpkg --print-architecture) == aarch64 && $(uname -m) == aarch64 ]] || fail 'This archive requires Android ARM64 Termux.'
node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24")process.exit(1)' || fail 'Install the supported Termux Node 24 runtime.'
for tool in tar python sha256sum curl redis-server redis-cli flock; do command -v "$tool" >/dev/null || fail "Missing Termux prerequisite: $tool"; done
[[ $app_port =~ ^[0-9]{1,5}$ && $redis_port =~ ^[0-9]{1,5}$ && $app_port -ge 1024 && $app_port -le 65535 && $redis_port -ge 1024 && $redis_port -le 65535 && $app_port != "$redis_port" ]] || fail 'Ports must be distinct integers in 1024–65535.'
[[ ! -e $root && ! -L $root ]] || fail "Runtime target already exists; refusing to overwrite it: $root"
[[ $root == "$HOME"/* ]] || fail 'Choose a new runtime directory under the Termux home directory.'
case "$root" in "$HOME/nomad-m2b"|"HOME/nomad-m2b"|"$HOME/nomad"|"$HOME/nomad-src"*) fail 'Production and source-checkout paths are protected installer targets.' ;; esac
[[ $root != *$'\n'* && $root != *"'"* ]] || fail 'Runtime path cannot contain a newline or apostrophe.'

expected=$(awk 'NR==1 {print $1}' "$archive.sha256")
[[ $expected =~ ^[a-fA-F0-9]{64}$ ]] || fail 'Invalid archive checksum sidecar.'
actual=$(sha256sum "$archive" | awk '{print $1}')
[[ $actual == "$expected" ]] || fail 'Archive SHA-256 does not match its sidecar.'

parent=$(dirname "$root")
mkdir -p "$parent"
available_kib=$(df -Pk "$parent" | awk 'NR==2 {print $4}')
archive_kib=$(du -sk "$archive" | awk '{print $1}')
required_kib=$(python - "$archive" <<'PY'
import posixpath, sys, tarfile
roots=set(); payload=0
with tarfile.open(sys.argv[1], 'r:gz') as tf:
    for m in tf:
        n=m.name.rstrip('/'); parts=n.split('/')
        if not n or n.startswith('/') or any(p in ('', '.', '..') for p in parts): raise SystemExit('Unsafe archive member: '+m.name)
        roots.add(parts[0])
        if len(roots)>1: raise SystemExit('Archive must have one top-level directory.')
        if m.issym() or m.islnk():
            if m.linkname.startswith('/'): raise SystemExit('Absolute archive link: '+m.name)
            base=posixpath.dirname(n) if m.issym() else ''
            target=posixpath.normpath(posixpath.join(base,m.linkname))
            if target!=parts[0] and not target.startswith(parts[0]+'/'): raise SystemExit('Archive link escapes package root: '+m.name)
        elif m.isfile(): payload+=((m.size+4095)//4096)*4
        elif not m.isdir(): raise SystemExit('Unsupported archive member type: '+m.name)
if len(roots)!=1: raise SystemExit('Archive is empty.')
print(payload)
PY
)
required_kib=$((archive_kib + required_kib * 2 + 32768))
(( available_kib > required_kib )) || fail "Insufficient storage: need about $((required_kib/1024)) MiB; have $((available_kib/1024)) MiB."

stage=$(mktemp -d "$parent/.offgrid-install.XXXXXX")
release_stage=''
created_root=false
cleanup_stage() { [[ -n $stage && -d $stage ]] && rm -rf -- "$stage"; }
trap cleanup_stage EXIT
tar -xzf "$archive" -C "$stage"
runtime=$(find "$stage" -mindepth 1 -maxdepth 1 -type d -print -quit)
[[ -n $runtime && -f "$runtime/build/bin/server.js" && -d "$runtime/node_modules" ]] || fail 'Archive is missing the compiled application or production dependencies.'
[[ -f "$runtime/supervisor/termux_core.sh" && -f "$runtime/install/install_prebuilt_termux.sh" ]] || fail 'Archive does not include the managed supervisor and installer.'
(cd "$runtime" && sha256sum -c SHA256SUMS >/dev/null) || fail 'An embedded package checksum failed.'
node - "$runtime/runtime-platform.json" <<'NODE' || fail 'Archive metadata does not match Android ARM64 and the installed Node ABI.'
const m=require(process.argv[2]);if(m.platform!=='android'||m.architecture!=='arm64'||m.nodeModuleAbi!==process.versions.modules||process.versions.node.split('.')[0]!=='24')process.exit(1)
NODE
(cd "$runtime" && node --input-type=module -e "import Database from 'better-sqlite3';const d=new Database(':memory:');if(d.pragma('integrity_check',{simple:true})!=='ok')process.exit(1);d.close()" && node_modules/@esbuild/android-arm64/bin/esbuild --version >/dev/null) || fail 'Required Android SQLite or esbuild native dependency failed to load.'
revision=$(node -p "require('$runtime/release.json').gitRevision")
[[ $revision =~ ^[a-fA-F0-9]{7,40}$ ]] || fail 'Archive revision metadata is invalid.'

mkdir -m 700 "$root"
created_root=true
mkdir -m 700 "$root/releases" "$root/config" "$root/data" "$root/logs" "$root/run" "$root/redis" "$root/shared" "$root/supervisor"
release_stage="$root/releases/.staging-$revision-$$"
mkdir -m 700 "$release_stage"
cp -R "$runtime/." "$release_stage/"
chmod -R a-w "$release_stage"
mv "$release_stage" "$root/releases/$revision"
release_stage=''
cp "$root/releases/$revision/supervisor/termux_core.sh" "$root/supervisor/termux_core.sh"
cp "$root/releases/$revision/supervisor/start_termux.sh" "$root/supervisor/start_termux.sh"
cp "$root/releases/$revision/supervisor/stop_termux.sh" "$root/supervisor/stop_termux.sh"
cp "$root/releases/$revision/supervisor/nomad_termux.sh" "$root/supervisor/nomad_termux.sh"
chmod 500 "$root/supervisor/termux_core.sh" "$root/supervisor/start_termux.sh" "$root/supervisor/stop_termux.sh" "$root/supervisor/nomad_termux.sh"
ln -s "releases/$revision" "$root/.current-$revision-$$"
mv -T "$root/.current-$revision-$$" "$root/current"

env_file="$root/config/runtime.env"
app_key=$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')
cat > "$env_file" <<EOF
export NODE_ENV='production'
export NOMAD_HOME='$root'
export NOMAD_ENV_FILE='$env_file'
export NOMAD_SUPERVISOR_PATH='$root/supervisor/termux_core.sh'
export NOMAD_STORAGE_PATH='$root/data'
export DB_FILENAME='$root/data/nomad.db'
export NOMAD_CONFIG_PATH='$root/config'
export NOMAD_LOG_PATH='$root/logs'
export NOMAD_SHARED_FILES_PATH='$root/shared'
export APP_KEY='$app_key'
export HOST='127.0.0.1'
export PORT='$app_port'
export REDIS_HOST='127.0.0.1'
export REDIS_PORT='$redis_port'
export NOMAD_SERVICE_BACKEND='native'
export NOMAD_START_WORKER='true'
EOF
chmod 600 "$env_file"
export NOMAD_HOME="$root" NOMAD_ENV_FILE="$env_file"
source "$env_file"
(cd "$root/current" && node build/ace.js migration:run --force && node build/ace.js db:seed) || fail 'Database migration or service seeding failed; isolated runtime retained for diagnosis.'
bash "$root/supervisor/termux_core.sh" start || fail 'Managed startup failed; see the isolated runtime logs.'
curl -fsS --max-time 5 "http://127.0.0.1:$app_port/api/health" >/dev/null || fail 'Managed service started but did not return a healthy response.'
printf 'Installation passed.\nRelease: %s\nRuntime: %s\nSupervisor: %s\nHealth: http://127.0.0.1:%s/api/health\n' "$revision" "$root" "$root/supervisor/termux_core.sh" "$app_port"
