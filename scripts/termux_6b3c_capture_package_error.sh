#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
OUT="$HOME/storage/downloads/offgrid-6b3c-package-error.txt"
exec >"$OUT" 2>&1
[[ -f "$ROOT/.offgrid-isolated-test.json" && -f "$ROOT/update/6b3c-package.log" ]]
tail -n 100 "$ROOT/update/6b3c-package.log"
