#!/usr/bin/env bash
# Run only under termux_core.sh. The core operation lock serializes recovery.
set -euo pipefail
supervisor=${1:?Missing supervisor path}
run_dir=${NOMAD_HOME:?}/run/core
log=${NOMAD_LOG_PATH:?}/watchdog.log
healthy_since=0
attempts=0
alive() {
  local pid expected line
  [[ -f $run_dir/$1.pid ]] && read -r pid expected < "$run_dir/$1.pid" || return 1
  [[ $pid =~ ^[1-9][0-9]*$ && $expected =~ ^[0-9]+$ ]] || return 1
  IFS= read -r line < "/proc/$pid/stat" || return 1
  line=${line##*) }
  [[ $(awk '{print $20}' <<< "$line") == "$expected" && ${line%% *} != Z ]]
}
sleep_pid=''
pause() {
  sleep "$1" &
  sleep_pid=$!
  wait "$sleep_pid" || true
  sleep_pid=''
}
finish() {
  [[ -z $sleep_pid ]] || kill "$sleep_pid" 2>/dev/null || true
  exit 0
}
trap finish TERM INT
while :; do
  pause 15
  missing=false
  for role in redis web; do alive "$role" || missing=true; done
  if [[ ${NOMAD_START_WORKER:-true} == true ]]; then alive worker || missing=true; fi
  if [[ $missing == false ]]; then
    now=$(date +%s)
    (( healthy_since == 0 )) && healthy_since=$now
    if (( now - healthy_since >= 60 )); then attempts=0; fi
    continue
  fi
  healthy_since=0
  if (( attempts >= 3 )); then
    printf '[%s] Recovery exhausted; use the managed start command after checking logs.\n' "$(date -Iseconds)" >> "$log"
    exit 1
  fi
  attempts=$((attempts + 1))
  printf '[%s] Core process missing; managed start attempt %s/3.\n' "$(date -Iseconds)" "$attempts" >> "$log"
  # Never kill an unknown process or stop a healthy service.
  bash "$supervisor" start >> "$log" 2>&1 || true
  pause "$((attempts * 5))"
done
