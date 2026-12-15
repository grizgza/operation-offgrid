#!/data/data/com.termux/files/usr/bin/bash
# Start an already prepared, disposable assessment. Never points at production data.
set -eu
[ "$#" -eq 3 ] || { echo "Usage: bash termux-start.sh TEST_HOME SD_TEST_DIR ACCESS_FILE"; exit 2; }
d=$(realpath "$1")
sd=$(realpath "$2")
case "$d" in "$HOME"/offgrid-5h1b.??????) ;; *) echo "Invalid test home"; exit 1;; esac
case "$(basename "$sd")" in offgrid-5h1b.??????) ;; *) echo "Invalid SD test directory"; exit 1;; esac
[ -f "$d/.offgrid-5h1b-disposable" ] && [ -f "$sd/.offgrid-5h1b-disposable" ] || {
  echo "Disposable markers required"; exit 1;
}
access=$(realpath "$3")
[ -f "$access" ] || exit 1
[ -x "$d/venv/bin/kolibri" ] && [ -f "$d/poc/gateway.py" ] && [ -f "$d/preview/index.html" ] || exit 1
for file in server.pid gateway.pid; do
  if [ -f "$d/$file" ] && kill -0 "$(cat "$d/$file")" 2>/dev/null; then
    echo "A recorded process is still running; inspect it before starting"; exit 1
  fi
done
export KOLIBRI_HOME="$d/data" KOLIBRI_CONTENT_DIR="$sd/content" KOLIBRI_LISTEN_ADDRESS=127.0.0.2
export KOLIBRI_URL_PATH_PREFIX=/kolibri/ KOLIBRI_ZIP_CONTENT_URL_PATH_PREFIX=/zip-lab/
export KOLIBRI_DISABLE_PING=true PYTHONPATH="$d"
nohup "$d/venv/bin/kolibri" start --settings isolated_settings --foreground --no-input --skip-update --port 18765 --zip-port 18772 > "$d/server.log" 2>&1 </dev/null &
echo $! > "$d/server.pid"
nohup "$d/venv/bin/python" "$d/poc/gateway.py" --preview "$d/preview" --access-file "$access" > "$d/gateway.log" 2>&1 </dev/null &
echo $! > "$d/gateway.pid"
echo "Started disposable processes; inspect their logs and check the listeners."
