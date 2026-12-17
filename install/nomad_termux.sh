#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 ]] || { echo 'Usage: nomad_termux.sh {start|stop|restart|status|diagnostics}' >&2; exit 2; }
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
runtime_root=$(cd -- "$script_dir/.." && pwd)
if [[ -f "$runtime_root/config/runtime.env" ]]; then
  export NOMAD_HOME="$runtime_root" NOMAD_ENV_FILE="$runtime_root/config/runtime.env"
fi
exec bash "$script_dir/termux_core.sh" "$1"
