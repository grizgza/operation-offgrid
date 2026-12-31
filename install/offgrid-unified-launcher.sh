#!/data/data/com.termux/files/usr/bin/bash
# Stable launcher. The signed installer binds this command to one private root.
set -euo pipefail
fail() { echo "offgrid: $*" >&2; exit 1; }
[[ $# == 1 ]] || fail 'Usage: offgrid {start|stop|restart|status}'
case "$1" in start|stop|restart|status) ;; *) fail 'Unknown action.' ;; esac
binding="$HOME/.offgrid-command-root"
[[ -f $binding && ! -L $binding ]] || fail 'Runtime binding missing.'
IFS= read -r root < "$binding"
[[ $root == "$HOME"/* && $(realpath "$root") == "$root" && -L "$root/current" ]] || fail 'Invalid runtime binding.'
release=$(realpath "$root/current")
revision=${release##*/}
[[ $revision =~ ^[a-f0-9]{40}$ && $release == "$root/releases/$revision" ]] || fail 'Invalid release pointer.'
node - "$root" "$revision" <<'JS' || fail 'Release authorization failed.'
const fs=require('node:fs'),c=require('node:crypto'),p=require('node:path');
const [root,rev]=process.argv.slice(2),read=n=>fs.readFileSync(p.join(root,n));
const key=c.createPublicKey(read('update/trusted-keys/offgrid-prod-43ea1c72102a1b0de058af0b.pem'));
const fp=c.createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
if(key.asymmetricKeyType!=='ed25519'||fp!=='43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af')process.exit(1);
const d=JSON.parse(read('update/runtime.json'));
if(d.format!==1||d.canonicalRoot!==root||d.revision!==rev||!d.runtimeId)process.exit(1);
const m=read('update/release-auth/'+rev+'.json'),s=read('update/release-auth/'+rev+'.sig');
if(!c.verify(null,m,key,s)||JSON.parse(m).revision!==rev)process.exit(1);
if(JSON.parse(read('releases/'+rev+'/release.json')).gitRevision!==rev)process.exit(1);
JS
core="$root/supervisor/termux_core.sh"
[[ -f $core && ! -L $core ]] || fail 'Supervisor missing.'
[[ $(sha256sum "$core" | awk '{print $1}') == 6dd3294842e14d2e91b19c27ec678af839d7701fc6cf68225371f77d91a090ec ]] || fail 'Supervisor identity changed.'
cmp -s "$core" "$release/supervisor/termux_core.sh" || fail 'Supervisor mismatch.'
export NOMAD_HOME="$root" NOMAD_ENV_FILE="$root/config/runtime.env"
exec bash "$root/supervisor/nomad_termux.sh" "$1"
