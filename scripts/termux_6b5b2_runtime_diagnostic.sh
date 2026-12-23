#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
umask 077
ROOT="$HOME/offgrid-update-6b3a-20261223-6b5b2a-39032f8"
OUT="$HOME/storage/downloads/offgrid-6b5b2-runtime-diagnostic.txt"
exec >"$OUT" 2>&1
python3 - "$ROOT" <<'PY'
import json,pathlib,sys
r=pathlib.Path(sys.argv[1]).resolve(strict=True)
m=json.loads((r/'.offgrid-isolated-test.json').read_text())
d=json.loads((r/'offgrid-runtime.json').read_text())
assert m['productionTargetingDisabled'] and m['canonicalRoot']==str(r)
assert d['productionTargetingDisabled'] and d['canonicalRoot']==str(r)
print('IDENTITY=PASS; isolated marker and canonical root match')
print('CONFIG_FIELDS=')
for line in (r/'config/runtime.env').read_text().splitlines():
 if line.startswith('export ') and line.split('=',1)[0][7:] in {'NOMAD_HOME','NOMAD_ENV_FILE','PORT','REDIS_PORT','HOST','DB_FILENAME'}: print(line)
print('RUN_CORE_FILES=')
run=r/'run/core'
if run.exists():
 for p in sorted(run.iterdir()):
  if p.is_file() and p.name.startswith('pid.'):
   try: pid=int(p.read_text().strip())
   except Exception: print(f'{p.name}=invalid');continue
   proc=pathlib.Path('/proc')/str(pid)
   cmd=(proc/'cmdline').read_bytes().replace(b'\0',b' ').decode(errors='replace') if proc.exists() else ''
   print(f'{p.name}=pid:{pid}; live:{bool(cmd)}; matches_isolated_root:{str(r) in cmd}')
  else: print(p.name)
else: print('absent')
PY
for port in 18094 16394; do
  code=$(curl -sS --max-time 2 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/api/health" 2>/dev/null || true)
  echo "ISOLATED_PORT_${port}_HTTP=${code:-unreachable}"
done
for port in 8080 6379; do
  if (echo >/dev/tcp/127.0.0.1/"$port") >/dev/null 2>&1; then echo "EXISTING_PORT_${port}=listening"; else echo "EXISTING_PORT_${port}=not-listening"; fi
done
