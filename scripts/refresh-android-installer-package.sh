#!/usr/bin/env bash
# Refresh installer/docs in a verified Android runtime without rebuilding native dependencies.
set -euo pipefail
[[ $# == 2 ]] || { echo 'Usage: refresh-android-installer-package.sh VERIFIED_ANDROID_ARCHIVE NEW_ARCHIVE' >&2; exit 2; }
repo=$(cd -- "$(dirname -- "$0")/.." && pwd -P)
input=$(realpath "$1")
requested_output=$2
mkdir -p -- "$(dirname -- "$requested_output")"
output_parent=$(cd -- "$(dirname -- "$requested_output")" && pwd -P)
output="$output_parent/$(basename -- "$requested_output")"
[[ -f $input && -f "$input.sha256" ]] || { echo 'Input archive and adjacent SHA-256 sidecar are required.' >&2; exit 2; }
[[ $input != "$output" && ! -e $output && ! -e "$output.dir" && ! -e "$output.sha256" ]] || { echo 'Output must be a new path; existing files are preserved.' >&2; exit 2; }
expected=$(awk 'NR==1 {print $1}' "$input.sha256")
[[ $expected =~ ^[a-fA-F0-9]{64}$ ]] || { echo 'Input checksum sidecar is malformed.' >&2; exit 2; }
actual=$(sha256sum "$input" | awk '{print $1}')
[[ $actual == "$expected" ]] || { echo 'Input Android archive failed checksum verification.' >&2; exit 2; }

python3 - "$input" <<'PY'
import posixpath,sys,tarfile
roots=set()
with tarfile.open(sys.argv[1],'r:gz') as tf:
    for m in tf:
        n=m.name.rstrip('/'); parts=n.split('/')
        if not n or n.startswith('/') or any(p in ('','.','..') for p in parts): raise SystemExit('Unsafe member path: '+m.name)
        roots.add(parts[0])
        if len(roots)>1: raise SystemExit('Archive must have one top-level runtime directory.')
        if m.issym() or m.islnk():
            if m.linkname.startswith('/'): raise SystemExit('Absolute archive link: '+m.name)
            base=posixpath.dirname(n) if m.issym() else ''
            target=posixpath.normpath(posixpath.join(base,m.linkname))
            if target!=parts[0] and not target.startswith(parts[0]+'/'): raise SystemExit('Archive link escapes runtime: '+m.name)
        elif not (m.isfile() or m.isdir()): raise SystemExit('Unsupported archive entry: '+m.name)
if len(roots)!=1: raise SystemExit('Archive is empty.')
PY

parent=$(dirname -- "$output")
mkdir -p "$parent"
stage=$(mktemp -d "$parent/.offgrid-installer-refresh.XXXXXX")
cleanup() { [[ -n ${stage:-} && -d $stage ]] && rm -rf -- "$stage"; }
trap cleanup EXIT
tar -xzf "$input" -C "$stage"
runtime=$(find "$stage" -mindepth 1 -maxdepth 1 -type d -print -quit)
[[ -n $runtime && -f "$runtime/release.json" && -f "$runtime/runtime-platform.json" && -f "$runtime/SHA256SUMS" ]] || { echo 'Input is not a complete OFFGRID Android runtime package.' >&2; exit 1; }
mkdir -p "$runtime/install"
cp "$repo/install/install_prebuilt_termux.sh" "$runtime/install/install_prebuilt_termux.sh"
cp "$repo/install/prebuilt_install_lib.sh" "$runtime/install/prebuilt_install_lib.sh"
cp "$repo/install/install_offgrid_termux.sh" "$runtime/install/install_offgrid_termux.sh"
cp "$repo/install/ANDROID_INSTALL.txt" "$runtime/install/ANDROID_INSTALL.txt"
cp "$repo/install/ANDROID_INSTALL.txt" "$runtime/INSTALL.txt"
node - "$runtime/runtime-platform.json" "$(git -C "$repo" rev-parse HEAD)" <<'NODE'
const fs=require('node:fs'),p=process.argv[2],j=JSON.parse(fs.readFileSync(p,'utf8'))
j.installerRevision=process.argv[3]
fs.writeFileSync(p,JSON.stringify(j,null,2)+'\n')
NODE
(
  cd "$runtime"
  find build node_modules supervisor install -type f -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
  sha256sum package.json package-lock.json runtime-platform.json release.json native-modules.txt INSTALL.txt DEPENDENCIES.txt >> SHA256SUMS
)
mv "$runtime" "$output.dir"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$output" -C "$parent" "$(basename "$output.dir")"
sha256sum "$output" | awk '{print $1}' > "$output.sha256"
printf 'Installer package refreshed without rebuilding application dependencies.\n'
printf 'Application revision: %s\nInstaller revision: %s\nArchive: %s\n' \
  "$(node -p "require('$output.dir/release.json').gitRevision")" "$(git -C "$repo" rev-parse HEAD)" "$output"
du -sk "$output.dir" "$output"
