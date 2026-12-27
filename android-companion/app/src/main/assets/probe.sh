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
  42dc5dec1119a1537a4eae17bd16af5bf755f69944d718611a496e00a9ad6e08)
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
version=$(node -e 'try {const v=JSON.parse(require("fs").readFileSync(process.argv[1])).applicationVersion; if(typeof v==="string" && /^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.-]+)?$/.test(v)) process.stdout.write(v)} catch {}' "$release/release.json" 2>/dev/null)
[[ -z $version ]] || echo "version=$version"
# The existing status command opens a lock file for writing. Inspect its
# recorded PID/start-time pairs instead, without invoking it.
ready=yes
for role in redis web worker watchdog; do
  pidfile="$root/run/core/$role.pid"
  [[ -f $pidfile && ! -L $pidfile ]] || { ready=no; continue; }
  read -r pid stamp < "$pidfile" || { ready=no; continue; }
  [[ $pid =~ ^[1-9][0-9]*$ && $stamp =~ ^[0-9]+$ && -r /proc/$pid/stat ]] ||
    { ready=no; continue; }
  IFS= read -r statline < "/proc/$pid/stat" || { ready=no; continue; }
  statline=${statline##*) }
  actual=$(awk '{print $20}' <<< "$statline")
  [[ $actual == "$stamp" ]] || ready=no
done
if [[ $ready == yes ]]; then echo 'managed=running'; else echo 'managed=not_ready'; fi
# Android may restrict socket inspection. Never infer LAN exposure from HTTP health.
if command -v ss >/dev/null 2>&1; then
  sockets=$(ss -H -ltn 2>/dev/null | awk '$4 ~ /:8080$/ {print $4}' || true)
  if [[ $sockets == *'0.0.0.0:8080'* || $sockets == *'[::]:8080'* || $sockets == *'*:8080'* ]]; then
    echo 'listener=wildcard'
  elif [[ $sockets == *'127.0.0.1:8080'* || $sockets == *'[::1]:8080'* ]]; then
    echo 'listener=loopback'
  else echo 'listener=unknown'; fi
else echo 'listener=unknown'; fi
echo 'probe=ok'
