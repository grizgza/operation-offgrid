#!/data/data/com.termux/files/usr/bin/bash
set -eu
OUT=/storage/emulated/0/Download/offgrid-6c2c-kolibri-probe.txt
PROD="$HOME/nomad-m2b"
PY="$PROD/kolibri/venv-c47d85ef-3e88-463f-a44c-7f5be92624a8/bin/python"
TEST_HOME="$HOME/offgrid-6c2c1-kolibri-probe3"
if [ -e "$TEST_HOME" ]; then echo 'Probe root exists; refusing to reuse'; exit 1; fi
mkdir -p "$TEST_HOME"
{
  echo "6C.2C.1 isolated Kolibri CLI probe"
  date -Iseconds
  echo "python=$PY"
  "$PY" -m pip show kolibri 2>/dev/null | grep -E '^(Name|Version):' || true
  echo "production_db_read=not-performed"
  echo "probe_home=$TEST_HOME"
  set +e
  KOLIBRI_HOME="$TEST_HOME" "$PY" -m kolibri manage help > "$TEST_HOME/manage-help.txt" 2>&1
  help_status=$?
  set -e
  echo "manage_help_exit=$help_status"
  echo "supported_backup_commands:"
  for command in dbbackup dbrestore createsuperuser; do
    set +e
    KOLIBRI_HOME="$TEST_HOME" "$PY" -m kolibri manage help "$command" > "$TEST_HOME/help-$command.txt" 2>&1
    status=$?
    set -e
    echo "command=$command exit=$status"
    grep -E -i 'usage:|error:|not recognized|unknown command|database|dump|restore|username|password|facility' "$TEST_HOME/help-$command.txt" | head -n 12 || true
  done
  echo "isolated_db_table_summary:"
  python - "$TEST_HOME/db.sqlite3" <<'PY'
import sqlite3, sys
db=sqlite3.connect(f'file:{sys.argv[1]}?mode=ro', uri=True)
tables=[row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]
for group, terms in [('auth',('auth','facility','user')),('logger',('logger','content')),('device',('device','facility'))]:
 selected=[name for name in tables if any(term in name.lower() for term in terms)]
 print(f'{group}_table_count={len(selected)}')
 for name in selected:
  if name.startswith('django_') or name.endswith('_history'): continue
  try: print(f'{group}_rows={name}:{db.execute("SELECT COUNT(*) FROM \""+name+"\"").fetchone()[0]}')
  except sqlite3.Error: pass
db.close()
PY
  echo "probe_home_size_kib=$(du -sk "$TEST_HOME" 2>/dev/null | awk '{print $1}')"
} > "$OUT" 2>&1
ls -l "$OUT"; wc -l "$OUT"; head -n 25 "$OUT"
