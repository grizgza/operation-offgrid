#!/data/data/com.termux/files/usr/bin/bash
set -eu
[ "$#" -eq 1 ] || { echo "Usage: bash termux-stop.sh TEST_HOME"; exit 2; }
d=$(realpath "$1")
case "$d" in "$HOME"/offgrid-5h1b.??????) ;; *) exit 1;; esac
[ -f "$d/.offgrid-5h1b-disposable" ] || exit 1
for pair in "gateway.pid:$d/poc/gateway.py" "server.pid:$d/venv/bin/kolibri"; do
  file=${pair%%:*}; expected=${pair#*:}
  [ -f "$d/$file" ] || continue
  p=$(cat "$d/$file")
  case "$p" in ''|*[!0-9]*) exit 1;; esac
  if [ -r "/proc/$p/cmdline" ]; then
    tr '\0' ' ' < "/proc/$p/cmdline" | grep -F "$expected" >/dev/null || {
      echo "PID mismatch; leaving process untouched"; exit 1;
    }
    kill "$p"
  fi
done
echo "Stop requested. Confirm processes have exited before removing disposable directories."
