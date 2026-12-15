#!/usr/bin/env bash
set -euo pipefail
umask 077
action=$1
state=$2
content=$3
port=$4
prefix=$5
serve=$prefix/bin/kiwix-serve
manage=$prefix/bin/kiwix-manage
record=$state/process
library=$state/library.xml
log=$state/kiwix.log
fail() { printf '%s\n' "$*" >&2; exit 1; }

identity() {
  local stat
  [[ $1 =~ ^[1-9][0-9]*$ ]] || return 1
  IFS= read -r stat < "/proc/$1/stat" || return 1
  stat=${stat##*) }
  awk '$1 != "Z" {print $20}' <<< "$stat"
}

running() {
  local expected current
  [[ -f $record ]] && read -r pid expected < "$record" || return 1
  [[ $expected =~ ^[0-9]+$ ]] || return 1
  current=$(identity "$pid" 2>/dev/null) || return 1
  [[ $expected == "$current" && $(readlink "/proc/$pid/exe" 2>/dev/null) == "$serve" ]]
}

catalog_ready() {
  local code
  code=$(curl -s --max-time 1 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port$1/catalog/v2/entries" 2>/dev/null) || return 1
  [[ $code == 200 ]]
}
healthy() { running && catalog_ready /kiwix-content; }
legacy_healthy() { running && catalog_ready ''; }

refresh() {
  local stage="$state/library.next.xml" file
  local -a files=()
  shopt -s nullglob
  for file in "$content"/*.zim; do
    [[ -f $file && ! -L $file ]] && files+=("$file")
  done
  rm -f -- "$stage"
  if (( ${#files[@]} )); then
    "$manage" "$stage" add "${files[@]}" || return 1
  else
    printf '%s\n' '<?xml version="1.0"?><library version="20110515"/>' > "$stage"
  fi
  mv -f -- "$stage" "$library" || return 1
  if running; then kill -HUP "$pid"; fi
}

stop() {
  if running; then
    kill -TERM "$pid" 2>/dev/null || { if running; then fail 'Could not stop Kiwix'; fi; }
    for ((i=0; i<30; i++)); do
      running || break
      sleep 0.2
    done
    if running; then fail 'Kiwix did not stop; inspect its log'; fi
  fi
  rm -f -- "$record"
}

start() {
  if running; then
    if healthy; then return; fi
    if legacy_healthy; then stop
    else fail 'Kiwix process is running but its catalog is unhealthy'; fi
  fi
  if curl -s --max-time 1 "http://127.0.0.1:$port/" >/dev/null; then
    fail 'Kiwix port is occupied by another HTTP service'
  fi
  refresh
  if [[ -f $log ]] && (( $(wc -c < "$log") > 1048576 )); then mv -f -- "$log" "$log.previous"; fi
  nohup "$serve" --address=127.0.0.1 --port="$port" --threads=2 --blockexternal --urlRootLocation=/kiwix-content \
    --library "$library" --monitorLibrary < /dev/null >> "$log" 2>&1 &
  pid=$!
  local stamp
  stamp=$(identity "$pid") || fail 'Could not identify launched Kiwix process'
  printf '%s %s\n' "$pid" "$stamp" > "$record.next"
  mv -f -- "$record.next" "$record"
  for ((i=0; i<40; i++)); do
    if healthy; then rm -f -- "$state/failure"; return; fi
    sleep 0.25
  done
  stop
  : > "$state/failure"
  fail 'Kiwix HTTP readiness failed; inspect its log'
}

case "$action" in
  install|update)
    restart_after_update=false
    if [[ $action == update ]] && running; then restart_after_update=true; stop; fi
    "$prefix/bin/apt-get" update
    "$prefix/bin/apt-get" install -y kiwix-tools
    [[ -x $serve && -x $manage ]] || fail 'Expected Kiwix tools are missing'
    "$serve" --version
    if [[ $restart_after_update == true ]]; then start; fi
    ;;
  status)
    if [[ ! -x $serve || ! -x $manage ]]; then printf 'not-installed\n'
    elif healthy || legacy_healthy; then printf 'running\n'
    elif running || [[ -f $state/failure ]]; then printf 'failed\n'
    else printf 'stopped\n'; fi
    ;;
  version) "$serve" --version ;;
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  refresh) refresh ;;
  import)
    source_file=$6
    name=$7
    destination="$content/$name"
    [[ ! -e $destination && ! -L $destination ]] || fail 'An archive with this name already exists'
    candidate=$(mktemp "$content/.import-XXXXXX.zim")
    trap 'rm -f -- "$candidate"' EXIT
    cp -- "$source_file" "$candidate"
    mv -- "$candidate" "$destination"
    if ! refresh; then rm -f -- "$destination"; fail 'Could not add archive to the Kiwix library'; fi
    ;;
  remove)
    archive="$content/$6"
    [[ -f $archive && ! -L $archive ]] || fail 'Archive is not a regular file'
    candidate=$(mktemp "$content/.remove-XXXXXX.zim")
    mv -- "$archive" "$candidate"
    if refresh; then rm -f -- "$candidate"
    else mv -- "$candidate" "$archive"; fail 'Could not refresh Kiwix after archive removal'; fi
    ;;
  resources)
    if running; then
      printf 'PID: %s\n' "$pid"
      awk '/^(VmRSS|Threads):/ {print}' "/proc/$pid/status"
      awk '{sub(/^.*\) /,""); print "CPU ticks (user/system): " $12 "/" $13}' "/proc/$pid/stat"
    fi
    du -sk "$content"
    ;;
  logs) if [[ -f $log ]]; then tail -c 12000 "$log"; fi ;;
  *) fail 'Unsupported service action' ;;
esac
