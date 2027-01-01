# Fixed enrollment adapter. Never return paths, tokens, or raw verifier output.
set -euo pipefail
umask 077
port=${1:-}; token=${2:-}; action=${3:-}
[[ $port =~ ^[0-9]{1,5}$ && $token =~ ^[a-f0-9]{64}$ ]] || exit 3
case "$action" in preflight|enroll) ;; *) exit 3 ;; esac
[[ ${PREFIX:-} == /data/data/com.termux/files/usr && ${HOME:-} == /data/data/com.termux/files/home ]] || exit 3
fail() { printf 'reason=enrollment_%s\n' "$1"; exit "${2:-4}"; }
work=$(mktemp -d "$HOME/.offgrid-enrollment-XXXXXXXX") || fail storage
trap 'rm -rf -- "$work"' EXIT
if [[ $action == preflight ]]; then export TMPDIR="$work"; fi
printf '%s' "${OFFGRID_TOOLS:-}" | base64 -d > "$work/tools.pyz" || fail tools
curl -fsS --max-time 300 --max-filesize 152591755 "http://127.0.0.1:$port/$token/package" -o "$work/legacy.tar.gz" 2>/dev/null || fail transfer
echo 'f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c  '"$work/legacy.tar.gz" | sha256sum -c - >/dev/null 2>&1 || fail checksum
if [[ $action == preflight ]]; then
  if python "$work/tools.pyz" preflight --bundle "$work/legacy.tar.gz" >/dev/null 2>"$work/verify.err"; then
    echo 'enrollment=eligible'
    exit 0
  else
    rc=$?
  fi
else
  if python "$work/tools.pyz" enroll --bundle "$work/legacy.tar.gz" --confirm 'ENROLL OFFGRID' >/dev/null 2>"$work/verify.err"; then
    echo 'enrollment=complete'
    exit 0
  else
    rc=$?
  fi
fi
error=$(<"$work/verify.err")
case "$error" in
  *"distribution signature or pinned key rejected"*) fail signature "$rc" ;;
  *"source revision mismatch"*|*"source pointer mismatch"*) fail revision "$rc" ;;
  *"launcher binding mismatch"*|*"supervisor mismatch"*) fail identity "$rc" ;;
  *"database integrity failed"*) fail database "$rc" ;;
  *"release file"*|*"release link"*|*"release directory"*|*"release entries"*) fail inventory "$rc" ;;
  *"No space left on device"*) fail storage "$rc" ;;
  *) fail verification "$rc" ;;
esac
