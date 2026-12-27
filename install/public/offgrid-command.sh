#!/data/data/com.termux/files/usr/bin/bash
# Bound to one fresh installation. Never guesses a production runtime.
set -euo pipefail
echo_error() { echo "offgrid: $*" >&2; exit 1; }
[[ $# == 1 ]] || echo_error 'Usage: offgrid {start|stop|restart|status}'
case "$1" in start|stop|restart|status) ;; *) echo_error 'Unknown action.' ;; esac
# The private binding is installed alongside the command in Termux HOME.
binding="$HOME/.offgrid-command-root"
[[ -f $binding && ! -L $binding ]] || echo_error 'Runtime binding missing.'
IFS= read -r root < "$binding"
[[ $root == "$HOME"/* && $(realpath "$root") == "$root" && -L "$root/current" ]] || echo_error 'Invalid runtime binding.'
release=$(realpath "$root/current")
revision=3a9bd838cfa97c404f3c8becd44e483dbbc8450c
[[ $release == "$root/releases/$revision" ]] || echo_error 'Release identity changed.'
node -e 'const f=require("node:fs");if(JSON.parse(f.readFileSync(process.argv[1])).gitRevision!==process.argv[2])process.exit(1)' "$release/release.json" "$revision" ||
  echo_error 'Release metadata mismatch.'
for file in nomad_termux.sh termux_core.sh; do
  [[ -f "$root/supervisor/$file" && ! -L "$root/supervisor/$file" ]] || echo_error 'Supervisor missing.'
  cmp -s "$root/supervisor/$file" "$release/supervisor/$file" || echo_error 'Supervisor changed.'
done
export NOMAD_HOME="$root" NOMAD_ENV_FILE="$root/config/runtime.env"
exec bash "$root/supervisor/nomad_termux.sh" "$1"
