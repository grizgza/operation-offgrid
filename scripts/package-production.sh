#!/usr/bin/env bash
# Build an isolated production tree from admin/build without modifying the checkout.
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
app="$repo/admin"
out=${1:-"$repo/dist/offgrid-production"}
[[ -d "$app/build" && -f "$app/build/package.json" ]] || { echo 'Run npm run build in admin first.' >&2; exit 2; }
[[ "$out" != "$app" && "$out" != "$app/build" && "$out" != "$app/node_modules" ]] || { echo 'Output must be outside admin source/build/dependencies.' >&2; exit 2; }
[[ ! -e "$out" && ! -e "$out.tar.gz" ]] || { echo 'Refusing to overwrite an existing package output.' >&2; exit 2; }
node -e "if(process.versions.node.split('.')[0] !== '24') throw Error('Production package requires Node 24')"
mkdir -p "$(dirname "$out")"
stage=$(mktemp -d "$(dirname "$out")/.offgrid-package.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cp -R "$app/build" "$stage/build"
cp "$app/build/package.json" "$stage/package.json"
cp "$app/package-lock.json" "$stage/package-lock.json"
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
npm ci --omit=dev --no-audit --no-fund
node -e "import('better-sqlite3').then(({default:DB})=>{const d=new DB(':memory:');d.close()})"
node - "$(npm --version)" "$stage/runtime-platform.json" <<'NODE'
const fs = require('node:fs')
fs.writeFileSync(process.argv[3], JSON.stringify({
  platform: process.platform,
  architecture: process.arch,
  node: process.version,
  npm: process.argv[2],
  purpose: 'platform-specific production runtime package',
}, null, 2) + '\n')
NODE
mv "$stage" "$out"
trap - EXIT
du -sk "$out"
tar -czf "$out.tar.gz" -C "$(dirname "$out")" "$(basename "$out")"
du -k "$out.tar.gz"
