#!/data/data/com.termux/files/usr/bin/bash
# Verify the signed distribution before running its installer.
set -euo pipefail
fail() { echo "OFFGRID setup: $*" >&2; exit 1; }
dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
[[ -n ${PREFIX:-} && -x "$PREFIX/bin/termux-info" ]] || fail 'Run in Termux on Android ARM64.'
command -v node >/dev/null || fail 'Install compatible Termux Node 24 (ABI 137) first.'
node -e 'if(process.platform!=="android"||process.arch!=="arm64"||process.versions.node.split(".")[0]!=="24"||process.versions.modules!=="137")process.exit(1)' ||
  fail 'Requires Android ARM64 Termux Node 24 / ABI 137. No existing Node installation was changed.'
node - "$dir" <<'JS' || fail 'Distribution signature or file verification failed. Download the official bundle again.'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=process.argv[2],read=n=>fs.readFileSync(path.join(root,n));
const key=crypto.createPublicKey(read('public-key.pem'));
const fp=crypto.createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
if(key.asymmetricKeyType!=='ed25519'||fp!=='43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af')process.exit(1);
const bytes=read('distribution.json');
if(!crypto.verify(null,bytes,key,read('distribution.sig')))process.exit(1);
const m=JSON.parse(bytes);
if(m.format!==1||m.version!=='1.0.0'||m.revision!=='3a9bd838cfa97c404f3c8becd44e483dbbc8450c')process.exit(1);
for(const [name,expected] of Object.entries(m.files)){
 if(!/^[a-zA-Z0-9._-]+$/.test(name)||name==='.'||name==='..')process.exit(1);
 const file=path.join(root,name);
 if(!fs.lstatSync(file).isFile())process.exit(1);
 const h=crypto.createHash('sha256'),fd=fs.openSync(file,'r'),buf=Buffer.alloc(1024*1024);
 try{let n;while((n=fs.readSync(fd,buf,0,buf.length,null))>0)h.update(buf.subarray(0,n));}finally{fs.closeSync(fd)}
 if(h.digest('hex')!==expected)process.exit(1);
}
JS
echo 'Production signature and bundle files verified.'
target=${1:-"$HOME/offgrid-prebuilt"}
[[ $# -le 1 ]] || fail 'Usage: bash install.sh [NEW_RUNTIME_DIRECTORY]'
[[ ! -e $target && ! -L $target ]] || fail 'Target already exists; use the existing installation or choose a new directory.'
bash "$dir/install_offgrid_termux.sh" "$dir/offgrid-android-arm64.tar.gz" "$target"
# Never replace an existing command.
if [[ ! -e "$PREFIX/bin/offgrid" && ! -L "$PREFIX/bin/offgrid" ]]; then
  (set -o noclobber; cat "$dir/offgrid-command.sh" > "$PREFIX/bin/offgrid") ||
    fail 'Installation completed, but the offgrid command could not be created.'
  chmod 700 "$PREFIX/bin/offgrid"
  real_target=$(realpath "$target")
  # Store the path separately in the private installation, not in a global shell profile.
  (set -o noclobber; printf '%s\n' "$real_target" > "$HOME/.offgrid-command-root") ||
    fail 'Installation completed, but command binding failed.'
  chmod 600 "$HOME/.offgrid-command-root"
  echo 'Use offgrid start, stop, restart or status.'
else
  echo "Existing offgrid command preserved. Manage this installation using: bash $target/supervisor/nomad_termux.sh ACTION"
fi
