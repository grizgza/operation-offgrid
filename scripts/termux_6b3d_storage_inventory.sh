#!/data/data/com.termux/files/usr/bin/bash
# Read-only storage and retained-artifact inventory for the isolated 6B.3D run.
set -euo pipefail
umask 077
DL="$HOME/storage/downloads"
RUNTIME_ID="6b3a-20261218-6b3d-44ac931"
ROOT="$HOME/offgrid-update-$RUNTIME_ID"
OUT="$DL/offgrid-6b3d-storage-inventory.txt"
exec >"$OUT" 2>&1
echo "CAPTURED=$(date -Iseconds)"
echo "DEVICE=$(uname -m)"
echo "TERMUX_PRIVATE_FILESYSTEM"
df -Pk "$HOME"
echo "ANDROID_SHARED_FILESYSTEM"
df -Pk /storage/emulated/0
echo "ISOLATED_RELEASES_AND_CHECKPOINTS_KiB"
du -sk "$ROOT/releases/a35452f499538117374483e21d0d40764a9324a6" \
  "$ROOT/releases/85f4c82d27f029b8990f8556a549f9def9fd72f2" \
  "$ROOT/update/transactions/ea362879-d5c6-4ed5-a212-cad6bdc7c935/final-checkpoint" \
  "$ROOT/update" "$ROOT/shared"
du -sk "$ROOT"
echo "RETAINED_SHARED_ARCHIVES"
find "$DL" -maxdepth 1 -type f \( -name '*6b3d*' -o -name '*6a4*' \) -exec ls -l {} \; -exec sha256sum {} \;
echo "ISOLATED_UPDATE_PACKAGE"
ls -l "$ROOT/update/offgrid-6b3d-genuine-update.tar.gz" "$ROOT/update/offgrid-6b3d-genuine-update.tar.gz.sha256"
sha256sum "$ROOT/update/offgrid-6b3d-genuine-update.tar.gz"
echo "ISOLATED_MARKERS"
python3 - "$ROOT" <<'PY'
import json,pathlib,sqlite3,sys
root=pathlib.Path(sys.argv[1]).resolve(strict=True)
runtime=json.loads((root/'offgrid-runtime.json').read_text())
marker=json.loads((root/'.offgrid-isolated-test.json').read_text())
print(f"runtime_id={runtime['runtimeId']} canonical_root={runtime['canonicalRoot']} revision={runtime['revision']} production_targeting_disabled={runtime['productionTargetingDisabled']}")
print(f"marker_id={marker['runtimeId']} marker_root={marker['canonicalRoot']} production_targeting_disabled={marker['productionTargetingDisabled']}")
db=sqlite3.connect(f"file:{root/'data/nomad.db'}?mode=ro",uri=True)
columns=[row[1] for row in db.execute('pragma table_info(collection_manifests)')]
count=db.execute('select count(*) from collection_manifests').fetchone()[0]
print(f"collection_manifests_schema_columns={','.join(columns)} rows={count}; values not emitted")
db.close()
PY
echo "INVENTORY_COMPLETE"
