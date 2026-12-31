# Fixed read-only probe. Never source an unverified launcher or print configuration.
set -u
prefix=/data/data/com.termux/files/usr
[[ ${PREFIX:-} == "$prefix" && -n ${HOME:-} ]] || { echo 'probe=unsupported'; exit 0; }
launcher=$(command -v offgrid 2>/dev/null || true)
if [[ -z $launcher || ! -f $launcher || -L $launcher ]]; then
  echo 'installed=unknown'; echo 'probe=launcher_missing'; exit 0
fi
hash=$(sha256sum "$launcher" 2>/dev/null); hash=${hash%% *}
# The stable launcher is independently pinned to the same private binding.
[[ $hash != 27c36f17e11607018ab5305474696bfcb96ff2e459bb01a9bc47c57867abc3e9 ]] ||
  hash=20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339
case "$hash" in
  64b12ebc5291688625337f70b861696c4598a951d1f4e173c9658bd8a43d8584)
    # Read the literal HOME-relative root from the pinned production launcher.
    relative=$(sed -n 's/^root="\$HOME\/\([^"]*\)"$/\1/p' "$launcher")
    [[ $relative =~ ^[a-zA-Z0-9_-]+$ ]] || { echo 'probe=identity_unknown'; exit 0; }
    root="$HOME/$relative" ;;
  42dc5dec1119a1537a4eae17bd16af5bf755f69944d718611a496e00a9ad6e08|1b082c41319f45365c5823abb207c004b6c2c2950f47152be54b2851cff5c720|20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339)
    [[ -f "$HOME/.offgrid-command-root" && ! -L "$HOME/.offgrid-command-root" ]] || { echo 'probe=identity_unknown'; exit 0; }
    IFS= read -r root < "$HOME/.offgrid-command-root" ;;
  *) echo 'probe=identity_unknown'; exit 0 ;;
esac
[[ $root == "$HOME"/* && -d $root && $(realpath "$root") == "$root" && -L "$root/current" ]] ||
  { echo 'probe=identity_unknown'; exit 0; }
release=$(realpath "$root/current") || { echo 'probe=identity_unknown'; exit 0; }
[[ $release == "$root/releases/"* && -f "$release/release.json" && ! -L "$release/release.json" ]] ||
  { echo 'probe=identity_unknown'; exit 0; }
revision=$(node -e 'try {const r=JSON.parse(require("fs").readFileSync(process.argv[1])).gitRevision; if(/^[a-f0-9]{40}$/.test(r)) process.stdout.write(r)} catch {}' "$release/release.json" 2>/dev/null)
[[ $revision =~ ^[a-f0-9]{40}$ && $release == "$root/releases/$revision" ]] ||
  { echo 'probe=identity_unknown'; exit 0; }
echo 'installed=yes'
echo "revision=$revision"
# Read only the numeric port from the verified runtime's environment. Never source it.
envfile="$HOME/.nomad_env"
if [[ $hash == 42dc5dec1119a1537a4eae17bd16af5bf755f69944d718611a496e00a9ad6e08 || $hash == 1b082c41319f45365c5823abb207c004b6c2c2950f47152be54b2851cff5c720 || $hash == 20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339 ]]; then
  envfile="$root/config/runtime.env"
  # Managed releases migrated from a legacy checkout can retain the home environment.
  [[ -f $envfile || ! -f "$HOME/.nomad_env" ]] || envfile="$HOME/.nomad_env"
fi
if [[ -f $envfile && ! -L $envfile ]]; then
  port=$(node -e 'try {const s=require("fs").readFileSync(process.argv[1],"utf8");const m=s.match(/^(?:export\s+)?PORT=["\x27]?([0-9]{1,5})["\x27]?\s*$/m);if(m && +m[1]>=1024 && +m[1]<=65535)process.stdout.write(m[1])} catch {}' "$envfile" 2>/dev/null)
  [[ $port =~ ^[0-9]{4,5}$ ]] && echo "port=$port"
fi
# Native controls support only the pinned production launcher and supervisor.
control=unsupported
if { [[ $hash == 64b12ebc5291688625337f70b861696c4598a951d1f4e173c9658bd8a43d8584 && $root == "$HOME/$relative" ]] ||
     [[ ( $hash == 42dc5dec1119a1537a4eae17bd16af5bf755f69944d718611a496e00a9ad6e08 || $hash == 1b082c41319f45365c5823abb207c004b6c2c2950f47152be54b2851cff5c720 || $hash == 20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339 ) && $root == "$HOME/offgrid-prebuilt" ]]; } &&
      [[ -f "$release/supervisor/termux_core.sh" &&
      ! -L "$release/supervisor/termux_core.sh" ]]; then
  core_hash=$(sha256sum "$release/supervisor/termux_core.sh" 2>/dev/null)
  [[ ${core_hash%% *} == 6dd3294842e14d2e91b19c27ec678af839d7701fc6cf68225371f77d91a090ec ]] && control=verified
fi
echo "control=$control"
version=$(node -e 'try {const v=JSON.parse(require("fs").readFileSync(process.argv[1])).applicationVersion; if(typeof v==="string" && /^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.-]+)?$/.test(v)) process.stdout.write(v)} catch {}' "$release/release.json" 2>/dev/null)
[[ -z $version ]] || echo "version=$version"
# A reboot can leave PID files behind. A missing process or a different
# start time makes a record stale. Unreadable or malformed records remain
# uncertain. Never remove records here; the supervisor owns them.
ready=yes
absent=yes
uncertain=no
web_verified=no
redis_verified=no
if [[ ! -d "$root/run/core" || -L "$root/run/core" ]]; then
  ready=no; absent=no; uncertain=yes
fi
for role in redis web worker watchdog; do
  pidfile="$root/run/core/$role.pid"
  if [[ ! -e $pidfile && ! -L $pidfile ]]; then ready=no; continue; fi
  [[ -f $pidfile && ! -L $pidfile ]] || { ready=no; absent=no; uncertain=yes; continue; }
  read -r pid stamp extra < "$pidfile" || { ready=no; absent=no; uncertain=yes; continue; }
  [[ $pid =~ ^[1-9][0-9]*$ && $stamp =~ ^[0-9]+$ && -z ${extra:-} ]] ||
    { ready=no; absent=no; uncertain=yes; continue; }
  if [[ ! -d /proc/$pid ]]; then ready=no; continue; fi
  [[ -r /proc/$pid/stat ]] || { ready=no; absent=no; uncertain=yes; continue; }
  IFS= read -r statline < "/proc/$pid/stat" || { ready=no; absent=no; uncertain=yes; continue; }
  statline=${statline##*) }
  actual=$(awk '{print $20}' <<< "$statline")
  [[ $actual =~ ^[0-9]+$ ]] || { ready=no; absent=no; uncertain=yes; continue; }
  if [[ $actual != "$stamp" ]]; then ready=no; continue; fi
  absent=no
  if [[ $role == redis ]]; then redis_verified=yes; fi
  if [[ $role == web ]]; then
    if [[ $(realpath "/proc/$pid/cwd" 2>/dev/null || true) == "$release" ]]; then
      web_verified=yes; web_stamp=$stamp; web_pid=$pid
    else
      ready=no; uncertain=yes
    fi
  fi
done
if [[ $ready == yes ]]; then
  echo 'managed=running'
  ticks=$(getconf CLK_TCK 2>/dev/null || true)
  if [[ ${ticks:-} =~ ^[1-9][0-9]*$ && ${web_stamp:-} =~ ^[0-9]+$ && -r /proc/uptime ]]; then
    seconds=$(awk -v t="$ticks" -v s="$web_stamp" '{n=int($1-s/t); if(n>=0) print n}' /proc/uptime)
    [[ $seconds =~ ^[0-9]+$ ]] && echo "uptime=$seconds"
  fi
elif [[ $absent == yes ]]; then echo 'managed=stopped'
elif [[ $uncertain == no && $web_verified == yes && $redis_verified == yes ]]; then
  echo 'managed=partial'
else echo 'managed=unknown'; fi
if [[ $web_verified == yes && $redis_verified == yes && $uncertain == no ]]; then
  echo "webidentity=$web_pid:$web_stamp"
fi
lock="$root/run/companion-control.lock"
core_lock="$root/run/core/lock"
if [[ -L $lock || ( -e $lock && ! -f $lock ) || -L $core_lock || ( -e $core_lock && ! -f $core_lock ) || ! -d $root/run ]]; then
  echo 'operation=unknown'
elif [[ ( -e $lock || -e $core_lock ) ]] && ! command -v flock >/dev/null 2>&1; then
  echo 'operation=unknown'
elif { [[ ! -f $lock ]] || flock -n "$lock" true 2>/dev/null; } &&
     { [[ ! -f $core_lock ]] || flock -n "$core_lock" true 2>/dev/null; }; then
  echo 'operation=idle'
else echo 'operation=busy'; fi
# Android may restrict socket inspection. Never infer LAN exposure from HTTP health.
if command -v ss >/dev/null 2>&1; then
  listener_port=${port:-8080}
  sockets=$(ss -H -ltn 2>/dev/null | awk -v port="$listener_port" '$4 ~ (":" port "$") {print $4}' || true)
  if [[ $sockets == *"0.0.0.0:$listener_port"* || $sockets == *"[::]:$listener_port"* || $sockets == *"*:$listener_port"* ]]; then
    echo 'listener=wildcard'
  elif [[ $sockets == *"127.0.0.1:$listener_port"* || $sockets == *"[::1]:$listener_port"* ]]; then
    echo 'listener=loopback'
  else echo 'listener=unknown'; fi
else echo 'listener=unknown'; fi
echo 'probe=ok'
