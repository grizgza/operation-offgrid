#!/usr/bin/env bash
set -euo pipefail
umask 077
fail() { printf 'OFFGRID installer: %s\n' "$*" >&2; exit 1; }
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
source "$script_dir/prebuilt_install_lib.sh" || fail 'Installer safety library is missing.'
[[ $# -ge 2 ]] || fail "Usage: $0 ARCHIVE NEW_RUNTIME_HOME [APP_PORT REDIS_PORT] [--storage-mode isolated|shared] [--authorize-shared-storage] [--yes]"
archive_input=$1; root_input=$2; shift 2
app_port=8080; redis_port=6379; storage_mode=isolated; authorize_shared=false; confirmed=false
if [[ $# -ge 2 && $1 =~ ^[0-9]+$ && $2 =~ ^[0-9]+$ ]]; then app_port=$1; redis_port=$2; shift 2; fi
while (($#)); do
  case "$1" in
    --app-port) (($# >= 2)) || fail '--app-port requires a value.'; app_port=$2; shift 2 ;;
    --redis-port) (($# >= 2)) || fail '--redis-port requires a value.'; redis_port=$2; shift 2 ;;
    --storage-mode) (($# >= 2)) || fail '--storage-mode requires isolated or shared.'; storage_mode=$2; shift 2 ;;
    --authorize-shared-storage) authorize_shared=true; shift ;;
    --yes) confirmed=true; shift ;;
    *) fail "Unknown installer option: $1" ;;
  esac
done

termux_home=${HOME:?Termux HOME is not set}
[[ -n ${PREFIX:-} && -x "$PREFIX/bin/node" && -x "$PREFIX/bin/termux-info" ]] || fail 'Run this from the official Termux app.'
[[ $(dpkg --print-architecture) == aarch64 && $(uname -m) == aarch64 ]] || fail 'This package requires Android ARM64 Termux.'
[[ $(id -u) != 0 ]] || fail 'Run as the regular Termux user, not root.'
node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)' || fail 'Requires Termux Node 24 with Node module ABI 137. No existing Node version was changed.'
for tool in realpath tar python sha256sum curl redis-server redis-cli flock df du mktemp find awk cp chmod mv ln; do
  command -v "$tool" >/dev/null || fail "Missing prerequisite '$tool'. Use install_offgrid_termux.sh to review the optional Termux prerequisite install."
done

archive=$(realpath "$archive_input"); root=$(realpath -m "$root_input")
[[ -f $archive && -f "$archive.sha256" ]] || fail 'The local archive and adjacent .sha256 sidecar are both required.'
[[ ! -L $root_input ]] || fail 'Runtime destination cannot be a symbolic link.'
[[ $root != *$'\n'* && $root != *"'"* ]] || fail 'Runtime path cannot contain a newline or apostrophe.'
offgrid_safe_runtime_target "$termux_home" "$root" || fail 'Choose a new runtime directory inside Termux HOME, outside protected production/source paths.'
[[ ! -e $root && ! -L $root ]] || fail "Runtime target already exists; refusing to overwrite it: $root"
case "$storage_mode" in isolated|shared) ;; *) fail 'Storage mode must be isolated or shared.' ;; esac
offgrid_storage_mode_authorized "$storage_mode" "$authorize_shared" || fail 'Shared Termux storage discovery requires --authorize-shared-storage.'
offgrid_valid_port "$app_port" || fail 'Application port must be an integer from 1024 to 65535.'
offgrid_valid_port "$redis_port" || fail 'Redis port must be an integer from 1024 to 65535.'
[[ $app_port != "$redis_port" ]] || fail 'Application and Redis ports must be different.'

expected=$(awk 'NR==1 {print $1}' "$archive.sha256")
[[ $expected =~ ^[a-fA-F0-9]{64}$ ]] || fail 'The archive checksum sidecar is invalid.'
actual=$(sha256sum "$archive" | awk '{print $1}')
[[ $actual == "$expected" ]] || fail 'Archive SHA-256 does not match its adjacent sidecar.'
printf 'Archive SHA-256 verified: %s\n' "$actual"

parent=$(dirname -- "$root"); space_parent=$parent
while [[ ! -d $space_parent && $space_parent != / ]]; do space_parent=$(dirname -- "$space_parent"); done
available_kib=$(df -Pk "$space_parent" | awk 'NR==2 {print $4}')
archive_kib=$(du -sk "$archive" | awk '{print $1}')
required_kib=$(python - "$archive" <<'PY'
import posixpath, sys, tarfile
roots=set(); payload=0
with tarfile.open(sys.argv[1], 'r:gz') as tf:
    for m in tf:
        n=m.name.rstrip('/'); parts=n.split('/')
        if not n or n.startswith('/') or any(p in ('', '.', '..') for p in parts): raise SystemExit('Unsafe archive member path: '+m.name)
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
) || fail 'Archive layout or link validation failed.'
# Extraction and release staging share the target filesystem. Allow directory
# allocation overhead without requiring a second full copy of the tree.
required_kib=$((archive_kib + required_kib + 131072))
(( available_kib > required_kib )) || fail "Insufficient storage: need about $((required_kib/1024)) MiB; available: $((available_kib/1024)) MiB."
python - "$app_port" "$redis_port" <<'PY' || fail 'A selected port is already in use. Choose two free ports and retry.'
import socket,sys
for value in sys.argv[1:]:
    s=socket.socket()
    try: s.bind(('127.0.0.1',int(value)))
    except OSError: raise SystemExit(1)
    finally: s.close()
PY

runtime_home=$(offgrid_runtime_home "$storage_mode" "$termux_home" "$root")
printf '\nOFFGRID fresh installation\nDestination: %s\nStorage mode: %s\nRuntime HOME: %s\nApp port: %s\nRedis port: %s\nFree storage: %s MiB (minimum estimate: %s MiB)\n' \
  "$root" "$storage_mode" "$runtime_home" "$app_port" "$redis_port" "$((available_kib/1024))" "$((required_kib/1024))"
if [[ $storage_mode == shared ]]; then
  printf 'NOTICE: this runtime will use Termux HOME and may discover shared/microSD locations configured for Termux. No existing OFFGRID storage assignments will be copied.\n'
else
  printf 'Private mode: this runtime gets an empty HOME and cannot discover another OFFGRID instance shared or microSD roots. Add content locations later through Settings.\n'
fi
if [[ $confirmed != true ]]; then
  read -r -p 'Continue with this fresh installation? [y/N] ' answer
  [[ $answer == [yY] || $answer == [yY][eE][sS] ]] || fail 'Installation cancelled; no runtime files were created.'
fi

printf '[1/5] Preparing staging area\n'
mkdir -p -- "$parent"
stage=$(mktemp -d "$parent/.offgrid-install.XXXXXX")
cleanup_stage() { [[ -n ${stage:-} && -d $stage ]] && rm -rf -- "$stage"; }
trap cleanup_stage EXIT
printf '[2/5] Extracting and validating package\n'
tar -xzf "$archive" -C "$stage"
runtime=$(find "$stage" -mindepth 1 -maxdepth 1 -type d -print -quit)
[[ -n $runtime && -f "$runtime/build/bin/server.js" && -d "$runtime/node_modules" ]] || fail 'Archive is missing the compiled application or production dependencies.'
[[ -f "$runtime/supervisor/termux_core.sh" && -f "$runtime/install/install_prebuilt_termux.sh" && -f "$runtime/install/prebuilt_install_lib.sh" ]] || fail 'Archive is missing its application, safety library or managed installer.'
(cd "$runtime" && sha256sum -c SHA256SUMS >/dev/null) || fail 'An embedded package checksum failed.'
node - "$runtime/runtime-platform.json" <<'NODE' || fail 'Archive metadata does not match Android ARM64 and Node ABI 137.'
const m=require(process.argv[2]);if(m.platform!=='android'||m.architecture!=='arm64'||m.nodeModuleAbi!==process.versions.modules||process.versions.modules!=='137'||process.versions.node.split('.')[0]!=='24')process.exit(1)
NODE
(cd "$runtime" && node --input-type=module -e "import Database from 'better-sqlite3';const d=new Database(':memory:');if(d.pragma('integrity_check',{simple:true})!=='ok')process.exit(1);d.close()" && node_modules/@esbuild/android-arm64/bin/esbuild --version >/dev/null) || fail 'Required Android SQLite or esbuild native dependency failed to load.'
revision=$(node -p "require('$runtime/release.json').gitRevision")
[[ $revision =~ ^[a-fA-F0-9]{7,40}$ ]] || fail 'Archive revision metadata is invalid.'

printf '[3/5] Creating runtime configuration and private data directories\n'
mkdir -m 700 "$root"
mkdir -m 700 "$root/releases" "$root/config" "$root/data" "$root/logs" "$root/run" "$root/redis" "$root/shared" "$root/supervisor"
if [[ $storage_mode == isolated ]]; then mkdir -m 700 "$runtime_home"; fi
release_stage="$root/releases/.staging-$revision-$$"
# Move the verified extraction on the same filesystem instead of duplicating it.
mv "$runtime" "$release_stage"
chmod -R a-w "$release_stage"
mv "$release_stage" "$root/releases/$revision"
ln -s "releases/$revision" "$root/current"
for entry in termux_core.sh termux_watchdog.sh termux_boot.sh start_termux.sh stop_termux.sh nomad_termux.sh; do
  cp "$root/current/supervisor/$entry" "$root/supervisor/$entry"
  chmod 500 "$root/supervisor/$entry"
done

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
export NOMAD_STORAGE_MODE='$storage_mode'
export HOME='$runtime_home'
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

printf '[4/5] Initializing database and service catalog (details: logs/install.log)\n'
if ! (cd "$root/current" && node build/ace.js migration:run --force && node build/ace.js db:seed) > "$root/logs/install.log" 2>&1; then
  chmod 600 "$root/logs/install.log"
  tail -n 35 "$root/logs/install.log" >&2
  fail "Database initialization failed. The isolated runtime was retained for diagnosis; see $root/logs/install.log."
fi
chmod 600 "$root/logs/install.log"

printf '[5/5] Starting managed services and checking local health\n'
bash "$root/supervisor/termux_core.sh" start >> "$root/logs/install.log" 2>&1 || fail "Managed startup failed. Review logs in $root/logs."
curl -fsS --max-time 5 "http://127.0.0.1:$app_port/api/health" >/dev/null || fail "Application startup did not pass its health check. Review logs in $root/logs."
printf '\nInstallation complete. Application health: HTTP 200\nLocal address: http://127.0.0.1:%s\nRuntime: %s\nManagement: bash %s/supervisor/nomad_termux.sh {start|stop|restart|status|diagnostics}\nLogs: %s/logs/\n' \
  "$app_port" "$root" "$root" "$root"
if [[ $storage_mode == isolated ]]; then
  printf 'Storage: private HOME; authorize shared or microSD content locations in Settings after installation.\n'
else
  printf 'Storage: Termux shared HOME; assign only the content locations you authorize in Settings.\n'
fi
