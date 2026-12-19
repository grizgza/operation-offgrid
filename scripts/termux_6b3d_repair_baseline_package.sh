#!/data/data/com.termux/files/usr/bin/bash
# Repair only the omitted prebuilt installer helper in the retained a354 package.
set -euo pipefail
umask 077
DL="$HOME/storage/downloads"
SOURCE="$DL/offgrid-6a1-a35452f.tar.gz"
SOURCE_SHA="caf7fff8f0d5b2fbf2ca29626c9647587af7696bc9d62de4478318e6013c7411"
HELPER="$DL/prebuilt_install_lib.sh"
OUTPUT="$DL/offgrid-6a1-a35452f-6b3d-baseline.tar.gz"
OUT="$DL/offgrid-6b3d-baseline-package-repair.txt"
exec >"$OUT" 2>&1
echo "READ-ONLY INPUT ARCHIVE: $SOURCE"
actual=$(sha256sum "$SOURCE" | awk '{print $1}')
[[ "$actual" == "$SOURCE_SHA" ]]
[[ -f "$HELPER" && ! -e "$OUTPUT" && ! -L "$OUTPUT" ]]
python3 - "$SOURCE" "$HELPER" "$OUTPUT" <<'PY'
import hashlib,json,pathlib,sys,tarfile
source,helper,output=map(pathlib.Path,sys.argv[1:])
with tarfile.open(source,'r:gz') as src:
 members=src.getmembers()
 roots={m.name.split('/',1)[0] for m in members if m.name}
 if len(roots)!=1:raise SystemExit('source package root is ambiguous')
 root=next(iter(roots))
 expected={f'{root}/release.json',f'{root}/install/install_prebuilt_termux.sh',f'{root}/supervisor/termux_core.sh',f'{root}/SHA256SUMS'}
 names={m.name for m in members}
 if not expected.issubset(names):raise SystemExit('baseline archive is missing core app package files')
 if f'{root}/install/prebuilt_install_lib.sh' in names:raise SystemExit('source archive already contains the helper; refusing duplicate repair')
 release=json.load(src.extractfile(f'{root}/release.json'))
 if release.get('gitRevision')!='a35452f499538117374483e21d0d40764a9324a6':raise SystemExit('source revision is not the approved baseline')
 checksum_member=next(m for m in members if m.name==f'{root}/SHA256SUMS')
 checksums=src.extractfile(checksum_member).read()
 helper_bytes=helper.read_bytes();helper_hash=hashlib.sha256(helper_bytes).hexdigest()
 patched=checksums.rstrip(b'\n')+b'\n'+helper_hash.encode()+b'  install/prebuilt_install_lib.sh\n'
 with tarfile.open(output,'w:gz',compresslevel=5) as out:
  for m in members:
   if m.name==f'{root}/SHA256SUMS':
    info=tarfile.TarInfo(m.name);info.mode=m.mode;info.mtime=m.mtime;info.type=tarfile.REGTYPE;info.size=len(patched);out.addfile(info,__import__('io').BytesIO(patched));continue
   stream=src.extractfile(m) if m.isfile() else None
   out.addfile(m,stream)
  info=tarfile.TarInfo(f'{root}/install/prebuilt_install_lib.sh');info.mode=0o755;info.mtime=int(__import__('time').time());info.type=tarfile.REGTYPE;info.size=len(helper_bytes)
  out.addfile(info,__import__('io').BytesIO(helper_bytes))
with tarfile.open(output,'r:gz') as check:
 names={m.name for m in check.getmembers()}
 assert f'{root}/install/prebuilt_install_lib.sh' in names
 assert json.load(check.extractfile(f'{root}/release.json'))['gitRevision']=='a35452f499538117374483e21d0d40764a9324a6'
 print(f'REPAIRED_BASELINE=installer helper restored only; app revision=a35452f499538117374483e21d0d40764a9324a6')
 print(f'HELPER_SHA256={hashlib.sha256(helper.read_bytes()).hexdigest()}')
 print(f'OUTPUT_ARCHIVE_BYTES={output.stat().st_size}; OUTPUT_SHA256={hashlib.sha256(output.read_bytes()).hexdigest()}')
 print(f'SOURCE_ARCHIVE_SHA256={hashlib.sha256(source.read_bytes()).hexdigest()}; source file unchanged=true')
PY
sha256sum "$OUTPUT" > "$OUTPUT.sha256"
echo "REPAIR_OUTPUT=$OUTPUT"
echo "DONE=$(date -Iseconds)"
df -Pk "$HOME" | tail -1
