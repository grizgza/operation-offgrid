#!/usr/bin/env bash
set -euo pipefail

node ace migration:run --force
node ace db:seed

node ace queue:work --all &
worker_pid=$!
node bin/server.js &
web_pid=$!

shutdown() {
  trap '' TERM INT
  kill -TERM "$web_pid" "$worker_pid" 2>/dev/null || true
  wait "$web_pid" "$worker_pid" 2>/dev/null || true
}

trap 'shutdown; exit 0' TERM INT
result=0
wait -n "$web_pid" "$worker_pid" || result=$?
shutdown
exit "$result"
