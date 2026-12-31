# Fixed Termux prerequisite adapter. No paths or package names come from the UI.
set -u
export LC_ALL=C DEBIAN_FRONTEND=noninteractive
[[ ${PREFIX:-} == /data/data/com.termux/files/usr && ${HOME:-} == /data/data/com.termux/files/home ]] || exit 20
[[ ${1:-} == probe || ${1:-} == install || ${1:-} == repair ]] || exit 20
mode=$1
port=${2:-}; token=${3:-}
if [[ $mode != probe ]]; then
  [[ $port =~ ^[0-9]{1,5}$ && $token =~ ^[a-f0-9]{64}$ ]] || exit 20
  (( 10#$port > 1023 && 10#$port < 65536 )) || exit 20
fi
report() {
  if [[ $mode != probe ]] && command -v curl >/dev/null 2>&1; then
    curl -fsS --max-time 2 -X POST --data "$1" "http://127.0.0.1:$port/$token/stage" >/dev/null 2>&1 || true
  fi
}
report components-checking
[[ $(uname -m) == aarch64 ]] || exit 22
command -v dpkg-query >/dev/null && command -v apt-get >/dev/null && command -v apt-cache >/dev/null || exit 22
packages=()
node_state=compatible
if command -v node >/dev/null 2>&1; then
  if node_info=$(node -e 'process.stdout.write([process.platform,process.arch,process.versions.node.split(".")[0],process.versions.modules].join(" "))' 2>&1); then
    read -r platform arch major abi extra <<<"$node_info"
    if [[ -n ${extra:-} || -z ${abi:-} ]]; then node_state=unknown
    elif [[ $platform != android || $arch != arm64 ]]; then node_state=architecture-unsupported
    elif [[ $major != 24 ]]; then node_state=version-unsupported
    elif [[ $abi != 137 ]]; then node_state=abi-unsupported
    fi
  else
    # Only a linker failure naming the C++ runtime qualifies for an automatic
    # repair. Never forward raw executable output to the Companion.
    node_package=$(dpkg-query -W -f='${Version}' nodejs-lts 2>/dev/null || true)
    node_package=${node_package##*:}
    if [[ $(command -v node) == "$PREFIX/bin/node" && $node_package == 24.* &&
          $node_info == *"CANNOT LINK EXECUTABLE"* ]] &&
       [[ $node_info == *"libc++_shared.so"* || $node_info == *"__ndk1"* ]]; then
      node_state=runtime-blocked
      candidate=$(apt-cache policy libc++ 2>/dev/null | awk '/Candidate:/ {print $2; exit}')
      installed=$(dpkg-query -W -f='${Version}' libc++ 2>/dev/null || true)
      if [[ -n $candidate && $candidate != '(none)' ]]; then
        if [[ -z $installed ]] || dpkg --compare-versions "$candidate" gt "$installed"; then
          node_state=runtime-update
          packages+=(libc++)
        fi
      fi
    else
      node_state=damaged
    fi
  fi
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
if audit=$(dpkg --audit 2>/dev/null); then
  if [[ -n $audit ]]; then echo audit=pending; else echo audit=clean; fi
else
  echo audit=unknown
fi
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
  [[ $node_state == runtime-update ]] || packages+=(libc++)
elif [[ ! -r $PREFIX/lib/libc++_shared.so ]]; then
  if [[ $node_state == runtime-update ]]; then cxx=missing; else cxx=unknown; fi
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
if [[ $mode != repair ]]; then
[[ $node_state == compatible || $node_state == missing || $node_state == runtime-update ]] || exit 22
[[ $cxx != unknown ]] || exit 22
# Recheck all emitted states, including damaged installed packages.
for spec in 'redis:redis-server redis-cli' 'python:python' 'curl:curl' 'tar:tar' 'util-linux:flock' 'findutils:find' 'gawk:awk' 'coreutils:sha256sum realpath df du mktemp cp chmod mv ln timeout'; do
  pkg=${spec%%:*}; tools=${spec#*:}
  if dpkg-query -W -f='${Status}' "$pkg" 2>/dev/null | grep -q '^install ok installed$'; then
    for tool in $tools; do command -v "$tool" >/dev/null 2>&1 || exit 22; done
  fi
done
fi
[[ $(df -Pk "$HOME" | awk 'NR==2 {print $4}') =~ ^[0-9]+$ ]] || exit 25
space=$(df -Pk "$HOME" | awk 'NR==2 {print $4}')
(( space >= 2097152 )) || exit 25
# Use private, bounded diagnostics. Never return repository URLs or raw configuration to UI.
log=$(mktemp "${TMPDIR:-$PREFIX/tmp}/offgrid-components.XXXXXX") || exit 20
trap 'rm -f -- "$log"; rmdir -- "$HOME/.offgrid-component-operation" 2>/dev/null || true' EXIT
properties="$HOME/.termux/termux.properties"
property_hash=absent
if [[ -e $properties ]]; then
  [[ -f $properties && ! -L $properties ]] || exit 35
  property_hash=$(sha256sum <"$properties") || exit 35
fi
verify_properties() {
  if [[ $property_hash == absent ]]; then
    [[ ! -e $properties && ! -L $properties ]] || exit 35
  else
    [[ -f $properties && ! -L $properties && $(sha256sum <"$properties") == "$property_hash" ]] || exit 35
  fi
}
dpkg --audit >"$log" 2>&1 || exit 33
if [[ -s $log ]]; then
  [[ $mode == repair ]] || exit 28
  report components-installing
  timeout 600 dpkg --force-confold --configure -a </dev/null >"$log" 2>&1 || exit 33
  dpkg --audit >"$log" 2>&1 || exit 33
  [[ ! -s $log ]] || exit 33
fi
if [[ $mode == repair ]]; then verify_properties; exit 0; fi
(("${#packages[@]}" > 0)) || exit 0
classify() {
  if grep -Eqi 'could not get lock|unable to acquire.*lock|is another process' "$log"; then exit 21; fi
  if grep -Eqi 'no space left|not enough space' "$log"; then exit 25; fi
  if grep -Eqi 'temporary failure|could not resolve|failed to fetch|connection|network|timed out|unable to fetch' "$log"; then exit 23; fi
  if grep -Eqi 'unmet dependencies|broken packages|unconfigured|dependency problems' "$log"; then exit 34; fi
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
# Limit changes to the requested packages and their declared dependency closure.
timeout 120 apt-cache depends --recurse --important "${packages[@]}" >"$log" 2>&1 || classify
allowed=
while IFS= read -r line; do
  if [[ $line =~ ^([a-z0-9][a-z0-9+.-]*)(:[a-z0-9-]+)?$ ]]; then
    allowed="$allowed ${BASH_REMATCH[1]}"
  fi
done <"$log"
for pkg in "${packages[@]}"; do allowed="$allowed $pkg"; done
# Permit dependency-required upgrades, but never removals or downgrades.
# APT lists upgrades as "Inst package [old] (new ...)".
# Parse the delimiters directly. Android's regex implementation rejected
# the legacy bracket expression on the physical Termux device.
validate_plan() {
  local line old new pkg action rest tail
  grep -q '^Remv ' "$log" && exit 30
  while IFS= read -r line; do
    read -r action pkg rest <<<"$line"
    pkg=${pkg%%:*}
    [[ $pkg =~ ^[a-z0-9][a-z0-9+.-]*$ ]] || exit 31
    [[ " $allowed " == *" $pkg "* ]] || exit 31
    if [[ ${rest:0:1} == "[" ]]; then
      old=${rest%%]*}; old=${old#\[}
      tail=${rest#*] }
      [[ $tail != "$rest" && ${tail:0:1} == "(" ]] || exit 37
      new=${tail#\(}; new=${new%% *}; new=${new%\)}
      [[ -n $old && -n $new ]] || exit 37
      dpkg --compare-versions "$new" gt "$old" || exit 29
    elif [[ ${rest:0:1} != "(" ]]; then
      exit 37
    fi
  done < <(grep '^Inst ' "$log" || true)
}
report components-preparing
runapt -s --no-remove --no-install-recommends install "${packages[@]}" || classify
validate_plan
plan=$(grep '^Inst ' "$log" || true)
# Answer APT confirmation automatically and retain existing configuration files.
# No package authentication checks are disabled.
report components-downloading
runapt -y --download-only --no-remove --no-install-recommends install "${packages[@]}" </dev/null || classify
# Recheck the plan after download, before changing the package database.
runapt -s --no-remove --no-install-recommends install "${packages[@]}" || classify
validate_plan
[[ $(grep '^Inst ' "$log" || true) == "$plan" ]] || exit 32
if [[ $node_state == runtime-update ]]; then report components-updating; else report components-installing; fi
runapt -y --no-download --no-remove --no-install-recommends -o Dpkg::Use-Pty=0 -o Dpkg::Options::=--force-confold install "${packages[@]}" </dev/null || classify
report components-verifying
dpkg --audit >"$log" 2>&1 || exit 24
[[ ! -s $log ]] || exit 24
node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)' >/dev/null 2>&1 || exit 38
[[ -r $PREFIX/lib/libc++_shared.so ]] || exit 22
for spec in 'redis:redis-server redis-cli' 'python:python' 'curl:curl' 'tar:tar' 'util-linux:flock' 'findutils:find' 'gawk:awk' 'coreutils:sha256sum realpath df du mktemp cp chmod mv ln timeout'; do
  pkg=${spec%%:*}; tools=${spec#*:}
  dpkg-query -W -f='${Status}' "$pkg" 2>/dev/null | grep -q '^install ok installed$' || exit 36
  for tool in $tools; do command -v "$tool" >/dev/null 2>&1 || exit 36; done
done
verify_properties
echo components_complete=1
