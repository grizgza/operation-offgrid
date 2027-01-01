# Fixed signed-APK adapter. All package validation occurs in the trusted tools.
set -euo pipefail
umask 077
port=${1:-}; token=${2:-}; action=${3:-}; value=${4:-}
[[ $port =~ ^[0-9]{1,5}$ && $token =~ ^[a-f0-9]{64}$ ]] || exit 3
case "$action" in
  inspect-package|status) ;;
  prepare) [[ $value =~ ^[a-f0-9]{64}$ ]] || exit 3 ;;
  activate|recover) [[ $value =~ ^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$ ]] || exit 3 ;;
  *) exit 3 ;;
esac
[[ ${PREFIX:-} == /data/data/com.termux/files/usr && ${HOME:-} == /data/data/com.termux/files/home ]] || exit 3
work=$(mktemp -d "$HOME/.offgrid-update-XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
if [[ $action == inspect-package ]]; then export TMPDIR="$work"; fi
printf '%s' "$OFFGRID_TOOLS" | base64 -d > "$work/tools.pyz"
if [[ $action == inspect-package || $action == prepare ]]; then
  curl -fsS --max-time 300 --max-filesize 536870912 "http://127.0.0.1:$port/$token/package" -o "$work/package.tar.gz"
  if [[ $action == inspect-package ]]; then
    python "$work/tools.pyz" inspect-package --package "$work/package.tar.gz"
  else
    python "$work/tools.pyz" prepare --package "$work/package.tar.gz" --sha256 "$value" --confirm 'PREPARE OFFGRID'
  fi
elif [[ $action == status ]]; then
  python "$work/tools.pyz" status
elif [[ $action == activate ]]; then
  python "$work/tools.pyz" activate --id "$value" --confirm "ACTIVATE $value"
else
  python "$work/tools.pyz" recover --id "$value" --confirm "RECOVER $value"
fi
