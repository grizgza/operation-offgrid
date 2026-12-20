#!/data/data/com.termux/files/usr/bin/bash
set -eu
out=/storage/emulated/0/Download/offgrid-6c2c-storage-probe.txt
{
  echo "6C.2C.1 storage and runtime probe"
  date -Iseconds
  df -k "$HOME" /storage/emulated/0 /storage/FF72-BBDE 2>&1
  echo "termux_storage_links:"
  ls -ld "$HOME"/storage "$HOME"/storage/* 2>&1 | sed -E 's#(external-[^ ]+ -> ).*#\1<target-redacted>#'
  echo "microSD_app_dir:"
  for path in /storage/FF72-BBDE/Android/data/com.termux/files "$HOME/storage/external-1" "$HOME/storage/external-2"; do
    [ -e "$path" ] && { ls -ld "$path"; readlink -f "$path" 2>/dev/null || true; } || echo "unavailable=$path"
  done
  echo "key_files_modes:"
  for path in "$HOME/offgrid-5j4a-isolated-f41bb00/config/app-key" "$HOME/offgrid-5j4a-isolated-f41bb00/config/runtime.env" "$HOME/offgrid-5j4a-isolated-f41bb00/config/storage-locations.json" "$HOME/offgrid-5j4a-isolated-f41bb00/config/auth"; do
    [ -e "$path" ] && stat -c '%a %s %n' "$path" || echo "absent=$path"
  done
  echo "registry_summary_without_paths:"
  node - "$HOME/offgrid-5j4a-isolated-f41bb00/config/storage-locations.json" <<'NODE'
const fs=require('node:fs');
try {
 const x=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 console.log(`top_level_keys=${Object.keys(x).sort().join(',')}`);
 const a=x.assignments||{};
 for(const [k,v] of Object.entries(a)) console.log(`category=${k} assignment_count=${Array.isArray(v)?v.length:0}`);
 const l=x.knownLocations||x.locations||[];
 console.log(`known_location_count=${Array.isArray(l)?l.length:0}`);
} catch(e) { console.log(`parse_error=${e.name}`); }
NODE
  echo "production_and_iso_db_readonly:"
  release="$HOME/offgrid-5j4a-isolated-f41bb00/releases/f41bb001bf52d0323294116a832ebfe74887face"
  (cd "$release" && node - "$HOME/nomad-m2b/data/nomad.db" "$HOME/offgrid-5j4a-isolated-f41bb00/data/nomad.db" <<'NODE'
const Database=require('better-sqlite3');
for(const path of process.argv.slice(2)){
 let db; try {
  db=new Database(path,{readonly:true,fileMustExist:true});
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(x=>x.name);
  const ledger=tables.includes('adonis_schema')?db.prepare('SELECT COUNT(*) AS n FROM adonis_schema').get().n:'missing';
  console.log(`database=${path.includes('nomad-m2b')?'production':'isolated'} integrity=${db.pragma('integrity_check',{simple:true})} ledger=${ledger} tables=${tables.length}`);
  for(const t of ['native_notes','native_notes_tags','custom_service_cards','kv_store','chat_sessions','chat_messages','native_document_reading_state'])
   if(tables.includes(t)) console.log(`${path.includes('nomad-m2b')?'production':'isolated'}_${t}=${db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n}`);
 }catch(e){console.log(`database=${path.includes('nomad-m2b')?'production':'isolated'} read_error=${e.code||e.name}`)} finally {db?.close()}
}
NODE
  ) 2>&1 || true
  echo "service_processes:"
  for proc in /proc/[0-9]*; do
    [ -r "$proc/comm" ] || continue
    pid=${proc##*/}; name=$(cat "$proc/comm" 2>/dev/null || true)
    case "$name" in node|python|python3|redis-server)
      cwd=$(readlink -f "$proc/cwd" 2>/dev/null || echo inaccessible)
      argv0=$(tr '\000' '\n' < "$proc/cmdline" 2>/dev/null | sed -n '1p')
      case "$cwd $argv0" in *nomad-m2b*|*offgrid-5j4a-isolated-f41bb00*) echo "pid=$pid name=$name cwd=$cwd argv0=$argv0" ;; esac
      ;;
    esac
  done
  echo "end"
} > "$out" 2>&1
ls -l "$out"; wc -l "$out"; head -n 15 "$out"
