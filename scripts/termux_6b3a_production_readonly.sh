#!/data/data/com.termux/files/usr/bin/bash
# Read-only production path/config/ledger inventory. Never prints secret values.
set -euo pipefail
python3 - <<'PY' > "$HOME/storage/downloads/6b3a-production-readonly.txt"
import hashlib,json,os,pathlib,re,sqlite3,subprocess
home=pathlib.Path.home()
cfg=home/'.nomad_env'
allowed={'NOMAD_HOME','NOMAD_ENV_FILE','NOMAD_SUPERVISOR_PATH','NOMAD_STORAGE_PATH','DB_FILENAME','NOMAD_CONFIG_PATH','NOMAD_LOG_PATH','NOMAD_SHARED_FILES_PATH','PORT','REDIS_HOST','REDIS_PORT','HOST','NOMAD_ALLOW_LAN'}
values={}; key_values=[]
if cfg.is_file():
    for line in cfg.read_text(errors='replace').splitlines():
        m=re.match(r"^\s*(?:export\s+)?([A-Z0-9_]+)=(.*)$",line)
        if not m: continue
        name,raw=m.groups(); raw=raw.strip()
        if len(raw)>=2 and raw[0]==raw[-1] and raw[0] in "\"'": raw=raw[1:-1]
        if name in allowed: values[name]=raw
        if name=='APP_KEY': key_values.append(raw)
def expand_path(raw):
    for name,value in sorted({'HOME':str(home),**values}.items(),key=lambda x:-len(x[0])):
        raw=raw.replace('${'+name+'}',value).replace('$'+name,value)
    return pathlib.Path(raw).expanduser()
runtime=expand_path(values.get('NOMAD_HOME',str(home/'nomad-m2b')))
db=expand_path(values.get('DB_FILENAME',str(runtime/'data/nomad.db')))
print('CONFIG_FILE='+str(cfg)+' exists='+str(cfg.is_file()))
print('CONFIG_ASSIGNED_PATHS='+json.dumps({k:v for k,v in values.items() if k not in {'HOST','PORT','REDIS_HOST','REDIS_PORT','NOMAD_ALLOW_LAN'}} ,sort_keys=True))
print('CONFIG_LOCAL_ENDPOINTS='+json.dumps({k:values[k] for k in ('HOST','PORT','REDIS_HOST','REDIS_PORT','NOMAD_ALLOW_LAN') if k in values},sort_keys=True))
print('APP_KEY_file_assignment_count='+str(len(key_values))+' values=withheld')
print('PRODUCTION_RUNTIME='+str(runtime.resolve(strict=False)))
print('PRODUCTION_DB='+str(db.resolve(strict=False))+' exists='+str(db.is_file()))
keyfile=runtime/'config/app-key'
if keyfile.is_file():
    kst=keyfile.stat(); kval=keyfile.read_text(errors='replace').strip()
    print(f'APP_KEY_EFFECTIVE_SOURCE={keyfile}; private_mode={oct(kst.st_mode & 0o777)}; valid_length={len(kval)>=32}; environment_assignment={len(key_values)}; value=withheld')
else: print('APP_KEY_EFFECTIVE_SOURCE=missing persisted config key file')
storage_cfg=runtime/'config/storage-locations.json'
protected_roots=[]
def collect_paths(value):
    if isinstance(value,dict):
        for item in value.values(): collect_paths(item)
    elif isinstance(value,list):
        for item in value: collect_paths(item)
    elif isinstance(value,str) and (value.startswith('/') or value.startswith('~/') or '$HOME' in value):
        expanded=value.replace('${HOME}',str(home)).replace('$HOME',str(home))
        p=pathlib.Path(expanded).expanduser()
        if p.is_absolute(): protected_roots.append(str(p.resolve(strict=False)))
if storage_cfg.is_file():
    storage_data=json.loads(storage_cfg.read_text())
    collect_paths(storage_data)
    assignments=storage_data.get('assignments',{}) if isinstance(storage_data,dict) else {}
    print('PRODUCTION_STORAGE_ASSIGNMENTS='+str(len(assignments))+' categories='+','.join(sorted(assignments.keys()))+'; values withheld')
print(f'PRODUCTION_STORAGE_CONFIG={storage_cfg}; exists={storage_cfg.is_file()}; protected path entries={len(set(protected_roots))}; values=withheld')
test_root=home/'offgrid-update-6b3a-20261218-a12f-5c7d4e'
marker_path=test_root/'.offgrid-isolated-test.json'
if marker_path.is_file():
    marker=json.loads(marker_path.read_text()); marker['protectedPaths']=sorted(set(marker.get('protectedPaths',[]))|set(protected_roots))
    marker_path.write_text(json.dumps(marker,sort_keys=True,separators=(',',':'))+'\n'); os.chmod(marker_path,0o600)
    print(f'ISOLATED_MARKER=refreshed with {len(marker["protectedPaths"])} canonical protected production paths; none emitted')
else: print('ISOLATED_MARKER=not present for protected-root augmentation')
if db.is_file():
    c=sqlite3.connect(f'file:{db.resolve()}?mode=ro',uri=True,timeout=5)
    integrity=c.execute('pragma integrity_check').fetchone()[0]
    tables={x[0] for x in c.execute("select name from sqlite_master where type='table'")}
    ledger=next((t for t in ('adonis_schema','schema_migrations') if t in tables),None)
    if ledger:
        cols=[r[1] for r in c.execute(f'pragma table_info("{ledger}")')]
        ident=next((x for x in ('name','migration','id') if x in cols),None)
        entries=[str(x[0]) for x in c.execute(f'select "{ident}" from "{ledger}" order by "{ident}"')] if ident else []
        print(f'PRODUCTION_SQLITE=integrity:{integrity}; user_version:{c.execute("pragma user_version").fetchone()[0]}; migration_ledger:{ledger}; ledger_entries:{len(entries)}; ledger_sha256:{hashlib.sha256(chr(10).join(entries).encode()).hexdigest()}')
    else: print('PRODUCTION_SQLITE=integrity:'+str(integrity)+'; migration_ledger=unrecognized')
    print('PRODUCTION_TABLES='+','.join(sorted(tables)))
    c.close()
else: print('PRODUCTION_SQLITE=unavailable; no DB opened')

matches=[]; process_key_match=False; process_key_count=0; app_cwd=None
for p in pathlib.Path('/proc').iterdir():
    if not p.name.isdigit(): continue
    try:
        cmd=(p/'cmdline').read_bytes().replace(b'\0',b' ').decode(errors='ignore')
        if 'build/bin/server.js' not in cmd: continue
        cwd=os.readlink(p/'cwd')
        if 'nomad' not in cwd.lower() and str(runtime) not in cwd: continue
        matches.append((p.name,cwd))
        raw=(p/'environ').read_bytes().split(b'\0')
        env={x.split(b'=',1)[0].decode(errors='ignore'):x.split(b'=',1)[1].decode(errors='ignore') for x in raw if b'=' in x}
        app_cwd=cwd
        if env.get('APP_KEY'): process_key_count+=1
        if len(key_values)==1 and env.get('APP_KEY')==key_values[0]: process_key_match=True
    except (OSError,PermissionError): pass
print('PRODUCTION_SERVER_PROCESSES='+str(len(matches)))
if app_cwd: print('PRODUCTION_SERVER_CWD='+app_cwd)
print('APP_KEY_PROCESS_ENV_COUNT='+str(process_key_count)+' matches_config_file='+str(process_key_match)+'; values=withheld')
try:
    print('TERMUX_NODE='+subprocess.check_output(['node','-p','process.versions.node+" ABI "+process.versions.modules'],text=True).strip())
except Exception: print('TERMUX_NODE=unavailable')
if app_cwd:
    try: print('PRODUCTION_SOURCE_REVISION='+subprocess.check_output(['git','-C',app_cwd,'rev-parse','HEAD'],text=True,stderr=subprocess.DEVNULL).strip())
    except Exception: print('PRODUCTION_SOURCE_REVISION=not-readable-from-checkout')
try:
    r=subprocess.run(['curl','-sS','-o','/dev/null','-w','%{http_code}','--max-time','3','http://127.0.0.1:8080/api/health'],capture_output=True,text=True)
    print('PRODUCTION_HEALTH_HTTP='+r.stdout.strip() if r.returncode==0 else 'PRODUCTION_HEALTH=unavailable')
except Exception: print('PRODUCTION_HEALTH=unavailable')
PY
cat "$HOME/storage/downloads/6b3a-production-readonly.txt"
