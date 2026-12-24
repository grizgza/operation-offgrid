#!/usr/bin/env bash
# Optional Termux:Boot entrypoint. Invoke with bash from an owner-installed boot entry.
set -euo pipefail
umask 077
env_file=${NOMAD_ENV_FILE:-${1:-$HOME/.nomad_env}}
[[ $env_file == /* && -r $env_file ]] || { echo 'OFFGRID boot: explicit persistent environment unavailable.' >&2; exit 1; }
export NOMAD_ENV_FILE="$env_file"
source "$env_file"
: "${NOMAD_HOME:?Missing runtime root}" "${DB_FILENAME:?Missing database path}" "${NOMAD_SUPERVISOR_PATH:?Missing supervisor path}"
[[ $NOMAD_HOME == /* && $DB_FILENAME == /* && $NOMAD_SUPERVISOR_PATH == /* && -s $DB_FILENAME && -f $NOMAD_SUPERVISOR_PATH ]] ||
  { echo 'OFFGRID boot: existing runtime is incomplete; start manually after checking configuration.' >&2; exit 1; }
root=$(realpath "$NOMAD_HOME")
database=$(realpath "$DB_FILENAME")
[[ $database == "$root/"* ]] || { echo 'OFFGRID boot: database is outside the runtime.' >&2; exit 1; }
log=${NOMAD_LOG_PATH:-$NOMAD_HOME/data/logs}
[[ -d $log && -w $log ]] || { echo 'OFFGRID boot: log directory unavailable.' >&2; exit 1; }
# Android battery exemptions and wake locks are deliberately left to the owner.
bash "$NOMAD_SUPERVISOR_PATH" start >> "$log/boot.log" 2>&1
