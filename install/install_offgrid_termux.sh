#!/usr/bin/env bash
# Friendly, local-only entry point for an already downloaded OFFGRID package.
set -euo pipefail

fail() { printf 'OFFGRID setup: %s\n' "$*" >&2; exit 1; }
[[ $# -ge 1 && $# -le 2 ]] || fail "Usage: bash install_offgrid_termux.sh LOCAL_ARCHIVE [NEW_RUNTIME_HOME]"
archive=$1
target=${2:-}
[[ -f $archive && -f "$archive.sha256" ]] || fail 'Archive not found. Copy the .tar.gz and adjacent .sha256 file into Termux Downloads; grant Termux storage access if prompted.'
[[ -n ${PREFIX:-} && -x "$PREFIX/bin/termux-info" ]] || fail 'Open this script in the official Termux app.'
[[ $(uname -m) == aarch64 && $(dpkg --print-architecture) == aarch64 ]] || fail 'This package requires an Android ARM64 device.'
[[ $(id -u) != 0 ]] || fail 'Run as the regular Termux user, not root.'

if command -v node >/dev/null 2>&1; then
  node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)' ||
    fail "The installed Node runtime is incompatible. OFFGRID requires Termux Node 24 / ABI 137. This setup will not replace it; review and install a compatible Node package separately."
fi

packages=()
for tool in node redis-server redis-cli python tar sha256sum curl flock realpath df du mktemp find awk cp chmod mv ln; do
  command -v "$tool" >/dev/null 2>&1 && continue
  case "$tool" in
    node) package=nodejs-lts ;;
    redis-server|redis-cli) package=redis ;;
    python) package=python ;;
    tar) package=tar ;;
    sha256sum|realpath|df|du|cp|chmod|mv|ln) package=coreutils ;;
    curl) package=curl ;;
    flock) package=util-linux ;;
    find) package=findutils ;;
    awk) package=gawk ;;
    mktemp) package=coreutils ;;
    *) package=coreutils ;;
  esac
  case " ${packages[*]} " in *" $package "*) ;; *) packages+=("$package") ;; esac
done

if ((${#packages[@]})); then
  command -v pkg >/dev/null 2>&1 || fail "Missing Termux prerequisites: ${packages[*]}. Install them using Termux pkg, then rerun."
  for package in "${packages[@]}"; do
    if dpkg -s "$package" 2>/dev/null | grep -q '^Status: install ok installed$'; then
      fail "Termux reports package '$package' is already installed but its expected command is unavailable. Inspect that package manually; this installer will not reinstall or replace it."
    fi
  done
  printf 'OFFGRID package prerequisites are missing: %s\n' "${packages[*]}"
  printf 'The following command may download and install only those packages and required dependencies. It will not run pkg upgrade or compile OFFGRID.\n'
  printf 'pkg install -y %s\n' "${packages[*]}"
  read -r -p 'Install these prerequisites now? [y/N] ' answer
  [[ $answer == [yY] || $answer == [yY][eE][sS] ]] || fail 'No prerequisites were installed. The local archive is unchanged.'
  pkg install -y "${packages[@]}" || fail 'Termux prerequisite installation failed. Check network access, package repositories and available storage; then rerun this command.'
fi

node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)' ||
  fail 'Termux Node 24 / ABI 137 is required. The installer did not replace an incompatible existing Node runtime.'
for tool in node redis-server redis-cli python tar sha256sum curl flock realpath df du mktemp find awk cp chmod mv ln; do
  command -v "$tool" >/dev/null 2>&1 || fail "Prerequisite '$tool' is still unavailable after installation."
done

expected=$(awk 'NR==1 {print $1}' "$archive.sha256")
[[ $expected =~ ^[a-fA-F0-9]{64}$ ]] || fail 'The archive checksum sidecar is malformed.'
actual=$(sha256sum "$archive" | awk '{print $1}')
[[ $actual == "$expected" ]] || fail 'Archive checksum mismatch. Do not install this file; recopy the archive and its matching sidecar.'
printf 'Local archive integrity verified.\n'

if [[ -z $target ]]; then
  default_target="$HOME/offgrid-prebuilt"
  read -r -p "New runtime destination [$default_target]: " answer
  target=${answer:-$default_target}
fi
[[ ! -e $target && ! -L $target ]] || fail "Destination already exists; nothing was overwritten: $target. Choose a new path under Termux HOME."

ports=$(python - <<'PY'
import socket
def free(p):
    s=socket.socket()
    try: s.bind(('127.0.0.1',p)); return True
    except OSError: return False
    finally: s.close()
app=next((p for p in [8080,*range(18080,18101)] if free(p)),None)
redis=next((p for p in [6379,*range(16379,16400)] if free(p) and p!=app),None)
if app is None or redis is None: raise SystemExit(1)
print(app,redis)
PY
) || fail 'Could not find two free local ports. Stop no services; choose unused ports and rerun.'
read -r app_port redis_port <<< "$ports"

printf '\nStorage discovery options:\n'
printf '  I — private isolated HOME; no automatic discovery of another OFFGRID shared or microSD root (recommended).\n'
printf '  S — use Termux HOME; shared and removable locations configured in Termux may be discoverable.\n'
read -r -p 'Choose I or S [I]: ' storage_answer
storage_mode=isolated
authorize_shared=()
if [[ $storage_answer == [sS] ]]; then
  printf 'Shared mode makes existing Termux shared-storage locations discoverable to this runtime. OFFGRID content assignments remain unconfigured until you authorize them in Settings.\n'
  read -r -p 'Authorize shared Termux storage discovery for this installation? [y/N] ' consent
  [[ $consent == [yY] || $consent == [yY][eE][sS] ]] || fail 'Shared storage was not authorized; choose private mode and rerun.'
  storage_mode=shared
  authorize_shared=(--authorize-shared-storage)
fi

printf '\nReady to install\nDestination: %s\nStorage mode: %s\nApplication: http://127.0.0.1:%s\nRedis: loopback port %s\nArchive checksum: %s\n' \
  "$target" "$storage_mode" "$app_port" "$redis_port" "$actual"
read -r -p 'Proceed? [y/N] ' answer
[[ $answer == [yY] || $answer == [yY][eE][sS] ]] || fail 'Installation cancelled. No runtime was created.'

tmp=$(mktemp -d "${TMPDIR:-$PREFIX/tmp}/offgrid-setup.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
python - "$archive" "$tmp" <<'PY'
import posixpath,sys,tarfile
archive,out=sys.argv[1:]
with tarfile.open(archive,'r:gz') as tf:
    roots=set(); found={}
    for m in tf:
        name=m.name.rstrip('/'); parts=name.split('/')
        if not name or name.startswith('/') or any(p in ('','.','..') for p in parts): raise SystemExit('Unsafe archive member: '+m.name)
        roots.add(parts[0])
        if len(roots)>1: raise SystemExit('Archive must have one top-level directory.')
        if m.issym() or m.islnk():
            if m.linkname.startswith('/'): raise SystemExit('Absolute archive link: '+m.name)
            base=posixpath.dirname(name) if m.issym() else ''
            resolved=posixpath.normpath(posixpath.join(base,m.linkname))
            if resolved!=parts[0] and not resolved.startswith(parts[0]+'/'): raise SystemExit('Archive link escapes package root: '+m.name)
        elif not (m.isfile() or m.isdir()): raise SystemExit('Unsupported archive member type: '+m.name)
    if len(roots)!=1: raise SystemExit('Archive is empty.')
    root=roots.pop()
    for name in ('install/install_prebuilt_termux.sh','install/prebuilt_install_lib.sh'):
        member=tf.getmember(root+'/'+name)
        if not member.isfile(): raise SystemExit('Installer component is not a regular file: '+name)
        src=tf.extractfile(member)
        if src is None: raise SystemExit('Cannot read installer component: '+name)
        dest=out+'/'+name.rsplit('/',1)[1]
        with open(dest,'wb') as f: f.write(src.read())
PY
chmod 700 "$tmp/install_prebuilt_termux.sh"
chmod 600 "$tmp/prebuilt_install_lib.sh"
bash "$tmp/install_prebuilt_termux.sh" "$archive" "$target" --app-port "$app_port" --redis-port "$redis_port" --storage-mode "$storage_mode" "${authorize_shared[@]}" --yes
