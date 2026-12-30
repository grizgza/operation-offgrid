#!/usr/bin/env bash
# Build an isolated production tree from admin/build without modifying the checkout.
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
app="$repo/admin"
out=${1:-"$repo/dist/offgrid-production"}
[[ "$out" == /* ]] || out="$repo/$out"
portable_only=${PORTABLE_ONLY:-0}
[[ -d "$app/build" && -f "$app/build/package.json" ]] || { echo 'Run npm run build in admin first.' >&2; exit 2; }
node "$repo/scripts/verify-production-resources.mjs" "$app/build"
[[ -f "$repo/install/prebuilt_install_lib.sh" ]] || { echo 'Required prebuilt installer safety library is missing: install/prebuilt_install_lib.sh' >&2; exit 2; }
[[ "$out" != "$app" && "$out" != "$app/build" && "$out" != "$app/node_modules" ]] || { echo 'Output must be outside admin source/build/dependencies.' >&2; exit 2; }
[[ ! -e "$out" && ! -e "$out.tar.gz" ]] || { echo 'Refusing to overwrite an existing package output.' >&2; exit 2; }
node -e "if(process.versions.node.split('.')[0] !== '24') throw Error('Production package requires Node 24')"
mkdir -p "$(dirname "$out")"
stage=$(mktemp -d "$(dirname "$out")/.offgrid-package.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cp -R "$app/build" "$stage/build"
cp "$app/build/package.json" "$stage/package.json"
cp "$app/package-lock.json" "$stage/package-lock.json"
mkdir -p "$stage/supervisor" "$stage/install"
cp "$repo/install/termux_core.sh" "$stage/supervisor/termux_core.sh"
cp "$repo/install/termux_watchdog.sh" "$stage/supervisor/termux_watchdog.sh"
cp "$repo/install/termux_boot.sh" "$stage/supervisor/termux_boot.sh"
cp "$repo/install/start_termux.sh" "$stage/supervisor/start_termux.sh"
cp "$repo/install/stop_termux.sh" "$stage/supervisor/stop_termux.sh"
cp "$repo/install/nomad_termux.sh" "$stage/supervisor/nomad_termux.sh"
cp "$repo/install/install_prebuilt_termux.sh" "$stage/install/install_prebuilt_termux.sh"
cp "$repo/install/prebuilt_install_lib.sh" "$stage/install/prebuilt_install_lib.sh"
cp "$repo/install/install_offgrid_termux.sh" "$stage/install/install_offgrid_termux.sh"
cp "$repo/install/ANDROID_INSTALL.txt" "$stage/install/ANDROID_INSTALL.txt"
node - "$stage/package.json" <<'NODE'
const fs = require('node:fs')
const p = process.argv[2]
const j = JSON.parse(fs.readFileSync(p, 'utf8'))
delete j.devDependencies
delete j.prettier
delete j.hotHook
fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n')
NODE
find "$stage/build" -type f -name '*.map' -delete
rm -rf "$stage/build/tests"
cd "$stage"
if [[ "$portable_only" != 1 ]]; then
  npm ci --omit=dev --no-audit --no-fund
  node -e "import('better-sqlite3').then(({default:DB})=>{const d=new DB(':memory:');d.close()})"
fi
SOURCE_REVISION="$(git -C "$repo" rev-parse HEAD)" \
SOURCE_TREE_DIRTY="$(if [[ -n $(git -C "$repo" status --porcelain --untracked-files=no) ]]; then echo true; else echo false; fi)" \
PORTABLE_ONLY="$portable_only" node - "$(npm --version)" "$stage/runtime-platform.json" <<'NODE'
const fs = require('node:fs')
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'))
const revision = process.env.SOURCE_REVISION || 'unknown'
const release = {
  applicationVersion: packageJson.version,
  gitRevision: revision,
  sourceTreeDirty: process.env.SOURCE_TREE_DIRTY === 'true',
}
fs.writeFileSync('release.json', JSON.stringify(release, null, 2) + '\n')
fs.writeFileSync(process.argv[3], JSON.stringify({
  platform: process.platform,
  architecture: process.arch,
  node: process.version,
  nodeModuleAbi: process.versions.modules,
  npm: process.argv[2],
  purpose: process.env.PORTABLE_ONLY === '1' ? 'portable application payload, native dependencies excluded' : 'platform-specific production runtime package',
}, null, 2) + '\n')
NODE
mv "$stage" "$out"
trap - EXIT
du -sk "$out"
COPYFILE_DISABLE=1 tar -czf "$out.tar.gz" -C "$(dirname "$out")" "$(basename "$out")"
du -k "$out.tar.gz"
