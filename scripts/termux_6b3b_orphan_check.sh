#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
count=0
for p in /proc/[0-9]*; do
  [[ -r "$p/cmdline" ]] || continue
  cwd=$(readlink "$p/cwd" 2>/dev/null || true)
  case "$cwd" in
    "$ROOT"/*)
      cmd=$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null || true)
      printf 'ISOLATED_PROCESS pid=%s cwd=%s command=%s\n' "${p##*/}" "$cwd" "${cmd%% *}"
      count=$((count+1))
      ;;
  esac
done
if (( count == 0 )); then echo 'ISOLATED_PROCESSES=none; no Termux process has a working directory under the retained 6B.3A runtime'; else echo "ISOLATED_PROCESSES=$count; no process was terminated"; exit 1; fi
