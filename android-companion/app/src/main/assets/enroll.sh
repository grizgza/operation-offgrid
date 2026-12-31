# Fixed enrollment adapter. The tools archive is supplied by the signed APK.
set -euo pipefail
umask 077
port=${1:-}; token=${2:-}; action=${3:-}
[[ $port =~ ^[0-9]{1,5}$ && $token =~ ^[a-f0-9]{64}$ ]] || exit 3
case "$action" in preflight|enroll) ;; *) exit 3 ;; esac
[[ ${PREFIX:-} == /data/data/com.termux/files/usr && ${HOME:-} == /data/data/com.termux/files/home ]] || exit 3
work=$(mktemp -d "$HOME/.offgrid-enrollment-XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
printf '%s' "$OFFGRID_TOOLS" | base64 -d > "$work/tools.pyz"
curl -fsS --max-time 300 --max-filesize 152591755 "http://127.0.0.1:$port/$token/package" -o "$work/legacy.tar.gz"
echo 'f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c  '"$work/legacy.tar.gz" | sha256sum -c - >/dev/null
if [[ $action == preflight ]]; then
  python "$work/tools.pyz" preflight --bundle "$work/legacy.tar.gz" >/dev/null
  echo 'enrollment=eligible'
else
  python "$work/tools.pyz" enroll --bundle "$work/legacy.tar.gz" --confirm 'ENROLL OFFGRID' >/dev/null
  echo 'enrollment=complete'
fi
