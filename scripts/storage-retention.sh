#!/data/data/com.termux/files/usr/bin/bash
# Termux-safe inventory. Deletion is deliberately fail-closed until a reviewed
# exact-path manifest is approved and implemented in a later change.
set -euo pipefail
if [[ "${1:-}" == --delete ]]; then echo 'Refusing: destructive cleanup is not implemented.' >&2; exit 3; fi
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --dry-run ) ]]; then echo "usage: $0 [--dry-run]" >&2; exit 2; fi
home=${HOME:?}
nomad_home=${NOMAD_HOME:-$home/nomad-m2b}
protected=("$nomad_home" "$nomad_home/data" "$nomad_home/backups" "$home/nomad" "$home/nomad-ai-candidate-v120")
echo "DRY RUN — no files will be changed; NOMAD_HOME=$nomad_home"
for pattern in "$home"/nomad-src-* "$home"/.npm "$home"/.cache "$home"/nomad-ai-candidate-*; do
  [[ -e "$pattern" ]] || continue
  if [[ -L "$pattern" ]]; then echo "PROTECTED symlink: $pattern"; continue; fi
  real=$(cd "$pattern" 2>/dev/null && pwd -P) || { echo "PROTECTED unresolved: $pattern"; continue; }
  size=$(du -sk "$real" 2>/dev/null | awk '{print $1 " KiB"}') || { echo "PROTECTED unreadable: $real"; continue; }
  links=$(find "$real" -xdev -type f -links +1 -print -quit 2>/dev/null || true)
  referenced=$(ps -A -o args= 2>/dev/null | grep -F -- "$real" | grep -v grep || true)
  echo "CANDIDATE $size $real"
  [[ -z "$links" ]] || echo "  PROTECTED hard-linked files detected"
  [[ -z "$referenced" ]] || echo "  PROTECTED running-process reference detected"
  for p in "${protected[@]}"; do
    [[ -e "$p" ]] || continue
    pr=$(cd "$p" 2>/dev/null && pwd -P || true)
    [[ -n "$pr" && ( "$real" == "$pr" || "$real" == "$pr"/* || "$pr" == "$real"/* ) ]] && echo "  PROTECTED/overlapping $pr"
  done
  echo "  ACTION: manual review only; no deletion performed"
done
