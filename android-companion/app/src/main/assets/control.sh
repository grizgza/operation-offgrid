# Fixed managed lifecycle adapter. Never accepts commands or paths from the UI.
set -u
case "${1:-}" in start|stop|restart) action=$1 ;; *) exit 2 ;; esac
prefix=/data/data/com.termux/files/usr
[[ ${PREFIX:-} == "$prefix" && -n ${HOME:-} ]] || exit 3
launcher="$prefix/bin/offgrid"
[[ -f $launcher && ! -L $launcher && $(realpath "$launcher") == "$launcher" ]] || exit 3
hash=$(sha256sum "$launcher") || exit 3
[[ ${hash%% *} != 27c36f17e11607018ab5305474696bfcb96ff2e459bb01a9bc47c57867abc3e9 ]] ||
  hash=20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339
case "${hash%% *}" in
  64b12ebc5291688625337f70b861696c4598a951d1f4e173c9658bd8a43d8584)
    relative=$(sed -n 's/^root="\$HOME\/\([^"]*\)"$/\1/p' "$launcher")
    [[ $relative =~ ^[a-zA-Z0-9_-]+$ ]] || exit 3
    root="$HOME/$relative" ;;
  42dc5dec1119a1537a4eae17bd16af5bf755f69944d718611a496e00a9ad6e08|1b082c41319f45365c5823abb207c004b6c2c2950f47152be54b2851cff5c720|20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339)
    binding="$HOME/.offgrid-command-root"
    [[ -f $binding && ! -L $binding ]] || exit 3
    IFS= read -r root < "$binding" || exit 3
    [[ $root == "$HOME/offgrid-prebuilt" ]] || exit 3 ;;
  *) exit 3 ;;
esac
[[ -d $root && $(realpath "$root") == "$root" && -L $root/current ]] || exit 3
release=$(realpath "$root/current") || exit 3
revision=${release##*/}
# The pinned launcher enforces its own approved release list. The adapter
# independently verifies the canonical pointer, metadata and supervisor.
[[ $revision =~ ^[a-f0-9]{40}$ ]] || exit 3
[[ $release == "$root/releases/$revision" && -f $release/release.json && ! -L $release/release.json ]] || exit 3
core="$release/supervisor/termux_core.sh"
[[ -f $core && ! -L $core && $(realpath "$core") == "$core" ]] || exit 3
hash=$(sha256sum "$core") || exit 3
[[ ${hash%% *} == 6dd3294842e14d2e91b19c27ec678af839d7701fc6cf68225371f77d91a090ec ]] || exit 3
node -e 'try { if(JSON.parse(require("fs").readFileSync(process.argv[1])).gitRevision !== process.argv[2]) process.exit(1) } catch { process.exit(1) }' "$release/release.json" "$revision" || exit 3
[[ -d $root/run && $(realpath "$root/run") == "$root/run" ]] || exit 3
lock="$root/run/companion-control.lock"
[[ ! -L $lock && ( ! -e $lock || -f $lock ) ]] || exit 3
command -v flock >/dev/null || exit 3
# The adapter lock covers the wrapper's stop/start pair. Close it in the
# child so managed daemons cannot inherit it. The launcher owns supervision.
output=$(flock --close --nonblock --conflict-exit-code 75 "$lock" "$launcher" "$action" 2>&1)
code=$?
if [[ $code != 0 ]]; then
  # Return only fixed messages. Launcher output can contain private paths.
  case "$output" in
    *"Another core operation is active"*|*"Another managed operation"*|*"already in progress"*) echo 'reason=operation_busy' ;;
    *"Redis did not return PONG"*) echo 'reason=redis_unavailable' ;;
    *"Web process exited during startup"*) echo 'reason=web_exited' ;;
    *"Web startup did not return a healthy HTTP response"*) echo 'reason=web_unhealthy' ;;
    *"Download worker failed"*|*"Download worker never reported readiness"*) echo 'reason=worker_unavailable' ;;
    *"Configured runtime database is missing"*|*"Persistent runtime configuration is missing"*) echo 'reason=runtime_missing' ;;
    *"Active release does not match"*|*"Release identity changed"*|*"Release metadata mismatch"*) echo 'reason=identity_changed' ;;
    *) echo 'reason=launcher_failed' ;;
  esac
  exit "$code"
fi
echo "operation=$action"
echo 'result=completed'
