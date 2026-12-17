#!/data/data/com.termux/files/usr/bin/bash
# Isolated prototype installer. It never selects or overwrites the live NOMAD_HOME.
set -euo pipefail
[[ $# == 2 ]] || { echo "usage: $0 ANDROID_ARCHIVE EMPTY_TARGET_HOME" >&2; exit 2; }
archive=$(realpath "$1")
target=$(realpath -m "$2")
[[ -f "$archive" ]] || { echo 'Archive is missing.' >&2; exit 2; }
[[ -n ${PREFIX:-} && $(uname -m) == aarch64 && $(dpkg --print-architecture) == aarch64 ]] || { echo 'Requires ARM64 Termux.' >&2; exit 2; }
node -e "if(process.versions.node.split('.')[0]!=='24')throw Error('Requires Node 24')"
for tool in redis-server redis-cli curl sha256sum tar python; do command -v "$tool" >/dev/null || { echo "Missing Termux prerequisite: $tool" >&2; exit 2; }; done
expected=$(awk 'NR==1 {print $1}' "$archive.sha256")
[[ "$expected" =~ ^[a-fA-F0-9]{64}$ ]] || { echo 'Invalid archive checksum sidecar.' >&2; exit 2; }
actual=$(sha256sum "$archive" | awk '{print $1}')
[[ "$actual" == "$expected" ]] || { echo 'Archive checksum does not match its sidecar.' >&2; exit 2; }
echo "Archive SHA-256 verified: $actual"
archive_metadata=$(python - "$archive" <<'PY'
import sys, tarfile
with tarfile.open(sys.argv[1], 'r|gz') as package:
    for item in package:
        if item.isfile() and item.name.endswith('/runtime-platform.json'):
            print(package.extractfile(item).read().decode('utf-8'))
            break
    else:
        raise SystemExit('Android runtime metadata is missing.')
PY
)
if [[ -e "$target" ]]; then
  target_meta="$target/runtime/runtime-platform.json"
  target_db="$target/state/data/nomad.db"
  [[ -f "$target_meta" && -d "$target/runtime/node_modules" ]] || { echo 'Target exists but is not a recognized OFFGRID prebuilt runtime; refusing to overwrite.' >&2; exit 2; }
  expected_revision=$(node -e 'console.log(JSON.parse(process.argv[1]).gitRevision)' "$archive_metadata")
  installed_revision=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).gitRevision)' "$target_meta")
  expected_abi=$(node -e 'console.log(JSON.parse(process.argv[1]).nodeModuleAbi)' "$archive_metadata")
  installed_abi=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).nodeModuleAbi)' "$target_meta")
  expected_arch=$(node -e 'console.log(JSON.parse(process.argv[1]).architecture)' "$archive_metadata")
  installed_arch=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).architecture)' "$target_meta")
  [[ "$expected_revision" == "$installed_revision" && "$expected_abi" == "$installed_abi" && "$installed_abi" == "$(node -p 'process.versions.modules')" && "$expected_arch" == arm64 && "$installed_arch" == "$expected_arch" ]] || { echo 'Existing OFFGRID runtime version, architecture or Node ABI is incompatible; refusing to overwrite.' >&2; exit 2; }
  if [[ -f "$target_db" ]]; then
    (cd "$target/runtime" && DB_FILENAME="$target_db" node --input-type=module -e "import Database from 'better-sqlite3';const d=new Database(process.env.DB_FILENAME,{readonly:true});if(d.pragma('integrity_check',{simple:true})!=='ok')process.exit(1);d.close()")
  fi
  echo "Existing compatible OFFGRID runtime recognized at $target; no files or database were changed."
  exit 0
fi
required_extract_kib=$(python - "$archive" <<'PY'
import posixpath, sys, tarfile
roots = set()
allocated_kib = 0
with tarfile.open(sys.argv[1], 'r|gz') as archive:
    for item in archive:
        name = item.name
        parts = name.split('/')
        if name.startswith('/') or '..' in parts or any(part in ('', '.') for part in parts[:-1]):
            raise SystemExit(f'Unsafe archive member path: {name}')
        root = parts[0]
        roots.add(root)
        if len(roots) > 1:
            raise SystemExit('Archive must contain one top-level directory.')
        if item.issym() or item.islnk():
            target = item.linkname
            if target.startswith('/'):
                raise SystemExit(f'Absolute archive link: {name}')
            base = posixpath.dirname(name) if item.issym() else ''
            resolved = posixpath.normpath(posixpath.join(base, target))
            if resolved != root and not resolved.startswith(root + '/'):
                raise SystemExit(f'Archive link escapes package root: {name}')
        elif item.isfile():
            allocated_kib += ((item.size + 4095) // 4096) * 4
        elif not item.isdir():
            raise SystemExit(f'Unsupported archive member type: {name}')
if not roots:
    raise SystemExit('Archive is empty.')
print(allocated_kib)
PY
)
archive_kib=$(du -sk "$archive" | awk '{print $1}')
available_kib=$(df -Pk "$(dirname "$target")" | awk 'NR==2 {print $4}')
required_kib=$((archive_kib + required_extract_kib * 2 + 32768))
(( available_kib > required_kib )) || { echo "Insufficient internal storage: need about $((required_kib / 1024)) MiB; have $((available_kib / 1024)) MiB." >&2; exit 2; }
echo "Storage preflight passed: estimated temporary peak $((required_kib / 1024)) MiB; available $((available_kib / 1024)) MiB."
mkdir -p "$target"
stage=$(mktemp -d "$target/.install.XXXXXX")
cleanup() {
  for pid in "${web_pid:-}" "${redis_pid:-}"; do [[ -n $pid ]] && kill "$pid" 2>/dev/null || true; done
  [[ -n ${stage:-} && -d $stage ]] && rm -rf "$stage"
}
trap cleanup EXIT
tar -xzf "$archive" -C "$stage"
find "$stage" -mindepth 2 -maxdepth 2 -type f -name SHA256SUMS -exec sh -c 'cd "$(dirname "$1")" && sha256sum -c SHA256SUMS' sh {} \;
runtime=$(find "$stage" -mindepth 1 -maxdepth 1 -type d | head -1)
[[ -f "$runtime/build/bin/server.js" && -d "$runtime/node_modules" ]] || { echo 'Archive layout or dependencies invalid.' >&2; exit 2; }
[[ "$(node -p "require('$runtime/runtime-platform.json').platform")" == android ]] || { echo 'Archive is not marked for Android.' >&2; exit 2; }
[[ "$(node -p "require('$runtime/runtime-platform.json').architecture")" == arm64 ]] || { echo 'Archive is not built for Android ARM64.' >&2; exit 2; }
[[ "$(node -p "require('$runtime/runtime-platform.json').nodeModuleAbi")" == "$(node -p 'process.versions.modules')" ]] || { echo 'Native Node module ABI does not match this Termux Node runtime.' >&2; exit 2; }
free_port() { python -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()'; }
app_port=$(free_port)
redis_port=$(free_port)
export NODE_ENV=production HOST=127.0.0.1 PORT="$app_port" REDIS_HOST=127.0.0.1 REDIS_PORT="$redis_port"
export NOMAD_HOME="$stage/state" NOMAD_STORAGE_PATH="$stage/state/data" NOMAD_CONFIG_PATH="$stage/state/config" NOMAD_LOG_PATH="$stage/state/logs" NOMAD_SHARED_FILES_PATH="$stage/state/shared" DB_FILENAME="$stage/state/data/nomad.db" NOMAD_SERVICE_BACKEND=native NOMAD_SECURE_COOKIE=false NOMAD_START_WORKER=false
mkdir -p "$NOMAD_STORAGE_PATH" "$NOMAD_CONFIG_PATH" "$NOMAD_LOG_PATH" "$NOMAD_SHARED_FILES_PATH" "$stage/redis"
export npm_config_nodedir="$PREFIX"
(cd "$runtime" && node build/ace.js migration:run --force && node build/ace.js db:seed)
redis-server --bind 127.0.0.1 --port "$REDIS_PORT" --dir "$stage/redis" --save '' --appendonly no > "$NOMAD_LOG_PATH/redis.log" 2>&1 & redis_pid=$!
redis_ready=0
for _ in {1..30}; do if redis-cli -h 127.0.0.1 -p "$REDIS_PORT" ping >/dev/null 2>&1; then redis_ready=1; break; fi; sleep 1; done
(( redis_ready == 1 )) || { cat "$NOMAD_LOG_PATH/redis.log" >&2; echo 'Isolated Redis did not become ready.' >&2; exit 1; }
startup_started=$(date +%s)
(cd "$runtime" && exec node build/bin/server.js) > "$NOMAD_LOG_PATH/app.log" 2>&1 & web_pid=$!
healthy=0
for _ in {1..45}; do if curl -fsS http://127.0.0.1:$PORT/api/health >/dev/null; then healthy=1; break; fi; sleep 1; done
(( healthy == 1 )) || { tail -50 "$NOMAD_LOG_PATH/app.log" >&2; echo 'Isolated package health check failed.' >&2; exit 1; }
startup_seconds=$(( $(date +%s) - startup_started ))
curl -fsS http://127.0.0.1:$PORT/api/health
front_status=$(curl -L -sS -o "$stage/frontend.html" -w '%{http_code}' "http://127.0.0.1:$PORT/")
[[ "$front_status" == 200 && -s "$stage/frontend.html" ]] || { echo "Frontend delivery failed (HTTP $front_status)." >&2; exit 1; }
fm_status=$(curl -L -sS -o "$stage/file-manager.html" -w '%{http_code}' "http://127.0.0.1:$PORT/files")
[[ "$fm_status" == 200 && -s "$stage/file-manager.html" ]] || { echo "Native File Manager page failed (HTTP $fm_status)." >&2; exit 1; }
echo "Frontend HTTP $front_status; native File Manager page HTTP $fm_status; app startup ${startup_seconds}s; app port $PORT; Redis port $REDIS_PORT."
mkdir -p "$target/runtime" "$target/state" "$target/redis"
cp -R "$runtime/." "$target/runtime/"
cp -R "$stage/state/." "$target/state/"
cat > "$target/start.sh" <<'SH'
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
TARGET_HOME=$(cd "$(dirname "$0")" && pwd)
export NODE_ENV=production
export HOST=${NOMAD_HOST:-127.0.0.1}
export PORT=${NOMAD_PORT:-8080}
export REDIS_HOST=${REDIS_HOST:-127.0.0.1}
export REDIS_PORT=${REDIS_PORT:-6379}
export NOMAD_HOME="$TARGET_HOME/state"
export NOMAD_STORAGE_PATH="$NOMAD_HOME/data"
export NOMAD_CONFIG_PATH="$NOMAD_HOME/config"
export NOMAD_LOG_PATH="$NOMAD_HOME/logs"
export NOMAD_SHARED_FILES_PATH="$NOMAD_HOME/shared"
export DB_FILENAME="$NOMAD_STORAGE_PATH/nomad.db"
export NOMAD_SERVICE_BACKEND=native
cd "$TARGET_HOME/runtime"
exec node build/bin/server.js
SH
chmod 700 "$target/start.sh"
echo 'Isolated Android package startup passed. Package installed under the dedicated target directory.'
