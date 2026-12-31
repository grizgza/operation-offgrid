# Fixed guided setup adapter. Arguments: loopback port and random one-use token. No user paths or commands.
set -euo pipefail
umask 077
port=${1:-}; token=${2:-}
expected_version=${3:-}; expected_revision=${4:-}; expected_sha=${5:-}; expected_bytes=${6:-}
[[ $expected_version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && $expected_revision =~ ^[a-f0-9]{40}$ &&
   $expected_sha =~ ^[a-f0-9]{64}$ && $expected_bytes =~ ^[0-9]{1,10}$ ]] || exit 3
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
[[ $space =~ ^[0-9]+$ ]] && (( space >= 3145728 )) || exit 3
python - <<'PY'
import socket
for port in (8080,6379):
    with socket.socket() as s:
        try: s.bind(("127.0.0.1",port))
        except OSError: raise SystemExit(3)
PY
work=$(mktemp -d "$HOME/.offgrid-companion-setup-XXXXXXXX")
install_started=0
finish() {
  rc=$?
  if (( rc != 0 && install_started == 0 )); then
    # Only the private directory created by this invocation is eligible.
    [[ $work == "$HOME"/.offgrid-companion-setup-* && -d $work && ! -L $work ]] || exit "$rc"
    rm -rf -- "$work" || exit "$rc"
    exit 44
  fi
}
trap finish EXIT
report transferring
curl -fsS --max-time 300 --max-filesize "$expected_bytes" "http://127.0.0.1:$port/$token/package" -o "$work/bundle.tar.gz" || exit 4
echo "$expected_sha  $work/bundle.tar.gz" | sha256sum -c - >/dev/null || exit 4
report verifying
# The full archive is pinned above. Verify its signed inventory before invoking the managed installer.
mkdir -m 700 "$work/unpacked"
tar -xzf "$work/bundle.tar.gz" -C "$work/unpacked"
bundle="$work/unpacked/offgrid-v$expected_version-android-arm64"
[[ -f $bundle/install.sh && ! -L $bundle/install.sh ]] || exit 4
report installing
# Same publisher, signature and file checks as the bundled install.sh.
node - "$bundle" "$expected_version" "$expected_revision" <<'JS' || exit 4
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=process.argv[2],read=n=>fs.readFileSync(path.join(root,n));
const key=crypto.createPublicKey(read('public-key.pem'));
const fp=crypto.createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
if(key.asymmetricKeyType!=='ed25519'||fp!=='43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af')process.exit(1);
const bytes=read('distribution.json');
if(!crypto.verify(null,bytes,key,read('distribution.sig')))process.exit(1);
const m=JSON.parse(bytes);
if(m.format!==1||m.version!==process.argv[3]||m.revision!==process.argv[4])process.exit(1);
for(const [name,expected] of Object.entries(m.files)){
 if(!/^[a-zA-Z0-9._-]+$/.test(name)||name==='.'||name==='..')process.exit(1);
 const file=path.join(root,name);
 if(!fs.lstatSync(file).isFile())process.exit(1);
 const h=crypto.createHash('sha256'),fd=fs.openSync(file,'r'),buf=Buffer.alloc(1024*1024);
 try{let n;while((n=fs.readSync(fd,buf,0,buf.length,null))>0)h.update(buf.subarray(0,n));}finally{fs.closeSync(fd)}
 if(h.digest('hex')!==expected)process.exit(1);
}
JS
report installing
# Use the signed installer's supported --yes option after the user's explicit
# consent. Never send answers to an unexpected prompt. EOF fails closed.
touch "$work/install.log"
chmod 600 "$work/install.log"
install_started=1
if ! bash "$bundle/install_prebuilt_termux.sh" "$bundle/offgrid-android-arm64.tar.gz" \
  "$HOME/offgrid-prebuilt" --app-port 8080 --redis-port 6379 --storage-mode isolated --yes </dev/null 2>&1 | while IFS= read -r line; do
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
# Bind the launcher using the same no-clobber policy as the signed wrapper.
[[ ! -e "$PREFIX/bin/offgrid" && ! -L "$PREFIX/bin/offgrid" && ! -e "$HOME/.offgrid-command-root" && ! -L "$HOME/.offgrid-command-root" ]] || exit 5
(set -o noclobber; cat "$bundle/offgrid-command.sh" > "$PREFIX/bin/offgrid") || exit 5
chmod 700 "$PREFIX/bin/offgrid"
(set -o noclobber; realpath "$HOME/offgrid-prebuilt" > "$HOME/.offgrid-command-root") || exit 5
chmod 600 "$HOME/.offgrid-command-root"
report verifying
root="$HOME/offgrid-prebuilt"
[[ $(realpath "$root/current") == "$root/releases/$expected_revision" ]] || exit 5
python "$root/current/install/offgrid_unified.py" enroll-fresh --bundle "$bundle" --confirm 'ENROLL OFFGRID' >/dev/null || exit 5
curl -fsS --max-time 10 http://127.0.0.1:8080/api/health >/dev/null || exit 5
report complete
# Only the task-created staging directory is removed after successful verification.
# Retain the private log if installation fails.
rm -rf -- "$work"
trap - EXIT
echo 'setup=complete'
