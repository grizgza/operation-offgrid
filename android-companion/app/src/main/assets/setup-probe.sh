# Fixed guided setup probe. Read-only. Unknown state is a conflict.
set -u
echo setup_probe=1
[[ ${PREFIX:-} == /data/data/com.termux/files/usr && ${HOME:-} == /data/data/com.termux/files/home ]] || { echo conflict=yes; exit 0; }
conflict=no
for p in "$HOME"/offgrid-* "$HOME"/nomad-* "$HOME"/.offgrid-command-root "$HOME"/.offgrid-companion-setup-* "$PREFIX/bin/offgrid"; do
  [[ ! -e $p && ! -L $p ]] || conflict=yes
done
for d in "$HOME"/*; do
  [[ -d $d ]] || continue
  if [[ -e $d/current/release.json || -e $d/config/runtime.env || -e $d/build/ace.js ]]; then
    conflict=yes
  fi
done
command -v offgrid >/dev/null 2>&1 && conflict=yes
echo "conflict=$conflict"
case $(uname -m) in aarch64) echo arch=arm64 ;; *) echo arch=unsupported ;; esac
space=$(df -Pk "$HOME" | awk 'NR==2 {print $4}')
[[ $space =~ ^[0-9]+$ ]] || space=0
echo "space_kib=$space"
if command -v node >/dev/null 2>&1 && node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)' 2>/dev/null; then
  echo node=24-137
else
  echo node=unsupported
fi
tools=ready
[[ -x "$PREFIX/bin/termux-info" ]] || tools=missing
for tool in bash node redis-server redis-cli python tar sha256sum curl flock realpath df du mktemp find awk cp chmod mv ln; do
  command -v "$tool" >/dev/null 2>&1 || tools=missing
done
echo "tools=$tools"
