#!/data/data/com.termux/files/usr/bin/bash
# Read-only, targeted storage/dependency inventory for Milestone 6B.4A.
set -euo pipefail
umask 077
OUT="$HOME/storage/downloads/offgrid-6b4a-storage-inventory.txt"
[[ ! -e "$OUT" ]] || { echo "Refusing to overwrite existing inventory: $OUT" >&2; exit 2; }
exec >"$OUT" 2>&1
echo "INVENTORY_START=$(date -Iseconds)"
echo "TERMUX_HOME=$HOME"
echo "TERMUX_PREFIX=$PREFIX"
echo "MACHINE=$(uname -m)"
echo "STORAGE_CAPACITY"
df -h "$HOME" /sdcard 2>&1 | awk 'NR==1 || !seen[$0]++'
for mount in /storage/*; do
  [[ -d "$mount" && -r "$mount" ]] || continue
  case "$mount" in /storage/emulated|/storage/self) continue ;; esac
  echo "REMOVABLE_MOUNT=$mount"
  df -h "$mount" 2>&1 | tail -n 1
  for name in OFFGRID operation-offgrid nomad; do
    path="$mount/$name"
    [[ -e "$path" || -L "$path" ]] || continue
    du -sk "$path" 2>&1 || true
  done
done
echo "HOME_TOP_LEVEL_ARTIFACTS"
for path in "$HOME"/nomad-src-* "$HOME"/nomad-ai-candidate-* "$HOME"/offgrid-update-* "$HOME"/nomad-m2b "$HOME"/nomad; do
  [[ -e "$path" || -L "$path" ]] || continue
  echo "PATH=$path"
  if [[ -L "$path" ]]; then echo "SYMLINK=$(readlink "$path")"; echo "RESOLVED=$(readlink -f "$path" 2>/dev/null || true)"; fi
  du -sk "$path" 2>&1 || true
  stat -c 'STAT_BYTES=%s MODIFIED=%y MODE=%a' "$path" 2>&1 || true
done
echo "ACTIVE_SOURCE_LINKS"
for path in "$HOME"/nomad-src "$HOME"/nomad-src-active "$HOME"/current "$HOME"/nomad-current; do
  [[ -L "$path" ]] || continue
  echo "LINK=$path TARGET=$(readlink -f "$path" 2>/dev/null || true)"
done
echo "ACTIVE_PROCESS_WORKING_DIRECTORIES"
for proc in /proc/[0-9]*; do
  pid=${proc##*/}
  cwd=$(readlink -f "$proc/cwd" 2>/dev/null || true)
  case "$cwd" in "$HOME"/nomad-src-*/*|"$HOME"/nomad-m2b/*|"$HOME"/offgrid-update-*/*) echo "PID=$pid CWD=$cwd" ;; esac
done
echo "DOWNLOAD_INSTALL_AND_UPDATE_ARCHIVES"
for path in "$HOME"/storage/downloads/*; do
  [[ -f "$path" ]] || continue
  name=${path##*/}
  case "$name" in *offgrid*|*OFFGRID*|*nomad*|*NOMAD*|*6b3*|*6b4*|*6a4*)
    stat -c 'FILE=%n BYTES=%s MODIFIED=%y' "$path"
    case "$name" in *.tar.gz|*.tgz|*.zip|*.apk|*.deb) sha256sum "$path" ;; esac
    ;;
  esac
done
echo "CACHE_TOTALS"
for path in "$HOME/.npm" "$HOME/.cache" "$HOME/.cache/node-gyp" "$PREFIX/var/cache/apt/archives"; do
  [[ -e "$path" ]] && du -sk "$path" 2>&1 || true
done
echo "USER_SHARED_DOWNLOAD_TOTAL"
du -sk /sdcard/Download 2>&1 || true
echo "INVENTORY_END=$(date -Iseconds)"
df -Pk "$HOME" | tail -n 1
