# Fixed guided setup adapter. Arguments: loopback port and random one-use token. No user paths or commands.
set -euo pipefail
umask 077
port=${1:-}; token=${2:-}
[[ $port =~ ^[0-9]{1,5}$ && $token =~ ^[a-f0-9]{64}$ ]] || exit 3
(( port > 1023 && port < 65536 )) || exit 3
[[ ${PREFIX:-} == /data/data/com.termux/files/usr && ${HOME:-} == /data/data/com.termux/files/home ]] || exit 3
report() { curl -fsS --max-time 5 -X POST --data "$1" "http://127.0.0.1:$port/$token/stage" >/dev/null 2>&1 || true; }
report checking
for p in "$HOME"/offgrid-* "$HOME"/nomad-* "$HOME"/.offgrid-command-root "$HOME"/.offgrid-companion-setup-* "$PREFIX/bin/offgrid"; do
  [[ ! -e $p && ! -L $p ]] || exit 3
done
for d in "$HOME"/*; do
  [[ -d $d ]] || continue
  if [[ -e $d/current/release.json || -e $d/config/runtime.env || -e $d/build/ace.js ]]; then
    exit 3
  fi
done
command -v offgrid >/dev/null 2>&1 && exit 3
for tool in node redis-server redis-cli python tar sha256sum curl flock realpath df du mktemp find awk cp chmod mv ln; do
  command -v "$tool" >/dev/null 2>&1 || exit 3
done
[[ $(uname -m) == aarch64 ]] || exit 3
node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(3)'
space=$(df -Pk "$HOME" | awk 'NR==2 {print $4}')
[[ $space =~ ^[0-9]+$ ]] && (( space >= 2097152 )) || exit 3
python - <<'PY'
import socket
for port in (8080,6379):
    with socket.socket() as s:
        try: s.bind(("127.0.0.1",port))
        except OSError: raise SystemExit(3)
PY
work=$(mktemp -d "$HOME/.offgrid-companion-setup-XXXXXXXX")
report transferring
curl -fsS --max-time 300 --max-filesize 152586965 "http://127.0.0.1:$port/$token/package" -o "$work/bundle.tar.gz" || exit 4
echo 'e7659021787754090ffc8e3c060d4e53361012697d5076ea1abff13050e0671e  '"$work/bundle.tar.gz" | sha256sum -c - >/dev/null || exit 4
report verifying
# The full archive is pinned above. The signed installer independently verifies its manifest.
mkdir -m 700 "$work/unpacked"
tar -xzf "$work/bundle.tar.gz" -C "$work/unpacked"
bundle="$work/unpacked/offgrid-v1.0.2-android-arm64"
[[ -f $bundle/install.sh && ! -L $bundle/install.sh ]] || exit 4
report installing
# Private storage only. Consent was collected in the wizard; prerequisites were checked above.
# Keep installer output private, since it may contain local paths or configuration details.
touch "$work/install.log"
chmod 600 "$work/install.log"
if ! printf 'i\ny\n' | bash "$bundle/install.sh" "$HOME/offgrid-prebuilt" 2>&1 | while IFS= read -r line; do
  printf '%s\n' "$line" >>"$work/install.log"
  case "$line" in
    '[1/5]'*) report preparing ;;
    '[2/5]'*) report extracting ;;
    '[3/5]'*|'[4/5]'*) report configuring ;;
    '[5/5]'*) report starting ;;
  esac
done; then
  report failed
  exit 5
fi
report verifying
root="$HOME/offgrid-prebuilt"
[[ $(realpath "$root/current") == "$root/releases/fe7e08ef1e2c8c5b08d4a044cee90c800938050e" ]] || exit 5
curl -fsS --max-time 10 http://127.0.0.1:8080/api/health >/dev/null || exit 5
report complete
# Only the task-created staging directory is removed after successful verification.
# Retain the private log if installation fails.
rm -rf -- "$work"
echo 'setup=complete'
