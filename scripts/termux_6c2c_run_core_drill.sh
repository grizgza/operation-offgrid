#!/data/data/com.termux/files/usr/bin/bash
set -eu

ISO="$HOME/offgrid-5j4a-isolated-f41bb00"
RELEASE="$ISO/releases/f41bb001bf52d0323294116a832ebfe74887face"
TOOL="$ISO/tmp/6c2c1-recovery-tool"
SHARED=/storage/emulated/0/Download

[ -d "$ISO" ] && [ -d "$RELEASE/node_modules" ] && [ -f "$RELEASE/release.json" ] || { echo 'Isolated source release is unavailable'; exit 1; }
[ -f "$SHARED/backup-engine.mjs" ] && [ -f "$SHARED/service-state-adapters.mjs" ] && [ -f "$SHARED/core-recovery-drill.mjs" ] || { echo 'Recovery tool modules are incomplete'; exit 1; }

mkdir -p "$TOOL"
cp "$SHARED/backup-engine.mjs" "$TOOL/backup-engine.mjs"
cp "$SHARED/service-state-adapters.mjs" "$TOOL/service-state-adapters.mjs"
cp "$SHARED/core-recovery-drill.mjs" "$TOOL/core-recovery-drill.mjs"
if [ ! -e "$TOOL/node_modules" ]; then ln -s "$RELEASE/node_modules" "$TOOL/node_modules"; fi
node "$TOOL/core-recovery-drill.mjs"
