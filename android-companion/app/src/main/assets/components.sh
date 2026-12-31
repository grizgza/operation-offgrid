# Fixed Termux prerequisite adapter. No paths or package names come from the UI.
set -u
export LC_ALL=C DEBIAN_FRONTEND=noninteractive
[[ ${PREFIX:-} == /data/data/com.termux/files/usr && ${HOME:-} == /data/data/com.termux/files/home ]] || exit 20
[[ ${1:-} == probe || ${1:-} == install ]] || exit 20
mode=$1
port=${2:-}; token=${3:-}
if [[ $mode == install ]]; then
  [[ $port =~ ^[0-9]{1,5}$ && $token =~ ^[a-f0-9]{64}$ ]] || exit 20
  (( 10#$port > 1023 && 10#$port < 65536 )) || exit 20
fi
report() {
  if [[ $mode == install ]] && command -v curl >/dev/null 2>&1; then
    curl -fsS --max-time 2 -X POST --data "$1" "http://127.0.0.1:$port/$token/stage" >/dev/null 2>&1 || true
  fi
}
[[ $(uname -m) == aarch64 ]] || exit 22
command -v dpkg-query >/dev/null && command -v apt-get >/dev/null && command -v apt-cache >/dev/null || exit 22
packages=()
node_state=compatible
if command -v node >/dev/null 2>&1; then
  node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)' >/dev/null 2>&1 || node_state=incompatible
elif dpkg-query -W -f='${Status}' nodejs-lts 2>/dev/null | grep -q '^install ok installed$'; then
  node_state=unknown
else
  node_state=missing
  packages+=(nodejs-lts)
fi
check_group() {
  local package=$1 tool state=compatible installed=no
  shift
  dpkg-query -W -f='${Status}' "$package" 2>/dev/null | grep -q '^install ok installed$' && installed=yes
  for tool in "$@"; do
    command -v "$tool" >/dev/null 2>&1 || state=missing
  done
  if [[ $state == missing ]]; then
    if [[ $installed == yes ]]; then state=unknown; else packages+=("$package"); fi
  elif [[ $installed != yes ]]; then
    state=unknown
  fi
  echo "${package}=${state}"
}
echo components=1
if [[ -e $HOME/.offgrid-component-operation || -L $HOME/.offgrid-component-operation ]]; then echo busy=yes; else echo busy=no; fi
echo "node=$node_state"
check_group redis redis-server redis-cli
check_group python python
check_group curl curl
check_group tar tar
check_group util-linux flock
check_group findutils find
check_group gawk awk
check_group coreutils sha256sum realpath df du mktemp cp chmod mv ln timeout
cxx=compatible
if ! dpkg-query -W -f='${Status}' libc++ 2>/dev/null | grep -q '^install ok installed$'; then
  cxx=missing
  packages+=(libc++)
elif [[ ! -r $PREFIX/lib/libc++_shared.so ]]; then
  cxx=unknown
fi
echo "libc++=$cxx"
if [[ $mode == probe ]]; then exit 0; fi
# Installation is fresh-only even if the UI's earlier probe has become stale.
for p in "$HOME"/offgrid-* "$HOME"/nomad-* "$HOME"/.offgrid-command-root "$HOME"/.offgrid-companion-setup-* "$PREFIX/bin/offgrid"; do
  [[ ! -e $p && ! -L $p ]] || exit 27
done
for d in "$HOME"/*; do
  [[ -d $d ]] || continue
  [[ ! -e $d/current/release.json && ! -e $d/config/runtime.env && ! -e $d/build/ace.js ]] || exit 27
done
command -v offgrid >/dev/null 2>&1 && exit 27
mkdir -m 700 "$HOME/.offgrid-component-operation" 2>/dev/null || exit 21
trap 'rmdir -- "$HOME/.offgrid-component-operation" 2>/dev/null || true' EXIT
# Installation is never attempted for an ambiguous or incompatible existing runtime.
[[ $node_state != incompatible && $node_state != unknown && $cxx != unknown ]] || exit 22
# Recheck all emitted states, including damaged installed packages.
for spec in 'redis:redis-server redis-cli' 'python:python' 'curl:curl' 'tar:tar' 'util-linux:flock' 'findutils:find' 'gawk:awk' 'coreutils:sha256sum realpath df du mktemp cp chmod mv ln timeout'; do
  pkg=${spec%%:*}; tools=${spec#*:}
  if dpkg-query -W -f='${Status}' "$pkg" 2>/dev/null | grep -q '^install ok installed$'; then
    for tool in $tools; do command -v "$tool" >/dev/null 2>&1 || exit 22; done
  fi
done
[[ $(df -Pk "$HOME" | awk 'NR==2 {print $4}') =~ ^[0-9]+$ ]] || exit 25
space=$(df -Pk "$HOME" | awk 'NR==2 {print $4}')
(( space >= 2097152 )) || exit 25
(("${#packages[@]}" > 0)) || exit 0
# Use private, bounded diagnostics. Never return repository URLs or raw configuration to UI.
log=$(mktemp "${TMPDIR:-$PREFIX/tmp}/offgrid-components.XXXXXX") || exit 20
trap 'rm -f -- "$log"; rmdir -- "$HOME/.offgrid-component-operation" 2>/dev/null || true' EXIT
dpkg --audit >"$log" 2>&1 || exit 24
[[ ! -s $log ]] || exit 26
classify() {
  if grep -Eqi 'could not get lock|unable to acquire.*lock|is another process' "$log"; then exit 21; fi
  if grep -Eqi 'no space left|not enough space' "$log"; then exit 25; fi
  if grep -Eqi 'temporary failure|could not resolve|failed to fetch|connection|network|timed out|unable to fetch' "$log"; then exit 23; fi
  exit 24
}
runapt() { timeout 600 apt-get -o DPkg::Lock::Timeout=0 -o Acquire::Retries=1 "$@" >"$log" 2>&1; }
# Refresh indexes only when an offered package is unavailable.
for pkg in "${packages[@]}"; do
  candidate=$(apt-cache policy "$pkg" | awk '/Candidate:/ {print $2; exit}')
  if [[ -z $candidate || $candidate == '(none)' ]]; then
    runapt update || classify
    break
  fi
done
for pkg in "${packages[@]}"; do
  candidate=$(apt-cache policy "$pkg" | awk '/Candidate:/ {print $2; exit}')
  [[ -n $candidate && $candidate != '(none)' ]] || exit 23
  if [[ $pkg == nodejs-lts ]]; then
    version=${candidate##*:}
    [[ $version == 24.* ]] || exit 22
  fi
done
# Reject upgrades, removals and changes to existing packages, including dependencies.
runapt -s --no-install-recommends install "${packages[@]}" || classify
grep -q '^Remv ' "$log" && exit 26
while read -r action pkg rest; do
  [[ $action == Inst ]] || continue
  if dpkg-query -W -f='${Status}' "$pkg" 2>/dev/null | grep -q '^install ok installed$'; then exit 26; fi
done < "$log"
# Keep existing configuration files; no forced overwrite or package integrity bypass.
report components-downloading
runapt -y --download-only --no-install-recommends install "${packages[@]}" </dev/null || classify
# Recheck the plan after download, before changing the package database.
runapt -s --no-install-recommends install "${packages[@]}" || classify
grep -q '^Remv ' "$log" && exit 26
while read -r action pkg rest; do
  [[ $action == Inst ]] || continue
  if dpkg-query -W -f='${Status}' "$pkg" 2>/dev/null | grep -q '^install ok installed$'; then exit 26; fi
done < "$log"
report components-installing
runapt -y --no-download --no-install-recommends -o Dpkg::Use-Pty=0 -o Dpkg::Options::=--force-confold install "${packages[@]}" </dev/null || classify
report components-verifying
dpkg --audit >"$log" 2>&1 || exit 24
[[ ! -s $log ]] || exit 24
node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)' >/dev/null 2>&1 || exit 22
[[ -r $PREFIX/lib/libc++_shared.so ]] || exit 22
echo components_complete=1
