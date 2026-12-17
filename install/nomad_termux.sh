#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 ]] || { echo 'Usage: nomad_termux.sh {start|stop|restart|status|diagnostics}' >&2; exit 2; }
action=$1
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
installed_root=$(cd -- "$script_dir/.." && pwd)
if [[ -f "$installed_root/config/runtime.env" ]]; then
  export NOMAD_HOME="$installed_root" NOMAD_ENV_FILE="$installed_root/config/runtime.env"
elif [[ -n ${NOMAD_ENV_FILE:-} ]]; then
  [[ -r $NOMAD_ENV_FILE ]] || { echo "Configured environment file is unavailable: $NOMAD_ENV_FILE" >&2; exit 1; }
  source "$NOMAD_ENV_FILE"
elif [[ -f "$HOME/.nomad_env" ]]; then
  export NOMAD_ENV_FILE="$HOME/.nomad_env"
  source "$NOMAD_ENV_FILE"
fi
runtime_root=${NOMAD_HOME:-$installed_root}
if [[ $action == restart ]]; then
  run_dir="$runtime_root/run/core"
  mkdir -p "$run_dir"
  token=$(node -e 'process.stdout.write(require("node:crypto").randomBytes(24).toString("hex"))')
  (set -o noclobber; printf '%s' "$token" > "$run_dir/restart.request") || { echo 'A restart is already in progress.' >&2; exit 1; }
  chmod 600 "$run_dir/restart.request"
  exec bash "$script_dir/termux_core.sh" restart "$token"
fi
exec bash "$script_dir/termux_core.sh" "$action"
