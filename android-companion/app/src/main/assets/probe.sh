# Fixed read-only probe. Never source an unverified launcher or print configuration.
set -u
prefix=/data/data/com.termux/files/usr
[[ ${PREFIX:-} == "$prefix" && -n ${HOME:-} ]] || { echo 'probe=unsupported'; exit 0; }
launcher=$(command -v offgrid 2>/dev/null || true)
if [[ -z $launcher || ! -f $launcher || -L $launcher ]]; then
  echo 'installed=unknown'; echo 'probe=launcher_missing'; exit 0
fi
hash=$(sha256sum "$launcher" 2>/dev/null); hash=${hash%% *}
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
# Read-only process evidence. Missing/stale records are not proof of a stop.
ready=yes
absent=yes
if [[ ! -d "$root/run/core" || -L "$root/run/core" ]]; then
  ready=no; absent=no
fi
for role in redis web worker watchdog; do
  pidfile="$root/run/core/$role.pid"
  if [[ ! -e $pidfile && ! -L $pidfile ]]; then ready=no; continue; fi
  absent=no
  [[ -f $pidfile && ! -L $pidfile ]] || { ready=no; continue; }
  read -r pid stamp < "$pidfile" || { ready=no; continue; }
  [[ $pid =~ ^[1-9][0-9]*$ && $stamp =~ ^[0-9]+$ && -r /proc/$pid/stat ]] ||
    { ready=no; continue; }
  IFS= read -r statline < "/proc/$pid/stat" || { ready=no; continue; }
  statline=${statline##*) }
  actual=$(awk '{print $20}' <<< "$statline")
  [[ $actual == "$stamp" ]] || { ready=no; continue; }
  # The web process is launched with the active release as its working directory.
  # A pointer switch alone must not identify an old process as the new release.
  if [[ $role == web ]]; then web_stamp=$stamp; fi
  if [[ $role == web && $(realpath "/proc/$pid/cwd" 2>/dev/null || true) != "$release" ]]; then
    ready=no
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
else echo 'managed=unknown'; fi
lock="$root/run/companion-control.lock"
if [[ -f $lock && ! -L $lock ]] && command -v flock >/dev/null 2>&1; then
  if flock -n "$lock" true 2>/dev/null; then echo 'operation=idle'; else echo 'operation=busy'; fi
elif [[ ! -e $lock && ! -L $lock && -d "$root/run" ]]; then echo 'operation=idle'
else echo 'operation=unknown'; fi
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
