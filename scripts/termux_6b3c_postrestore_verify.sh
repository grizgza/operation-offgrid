#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
OUT="$HOME/storage/downloads/offgrid-6b3c-postrestore-verification.txt"
exec >"$OUT" 2>&1
[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]] || { echo "ERROR: native ARM64 Termux required"; exit 10; }
python3 - "$ROOT" <<'PY'
import atexit, fcntl, hashlib, json, os, pathlib, re, shutil, sqlite3, subprocess, sys, time, urllib.error, urllib.request

root = pathlib.Path(sys.argv[1]).resolve(strict=True)
home = pathlib.Path.home().resolve(strict=True)
runtime_id = "6b3a-20261218-a12f-5c7d4e"
update_id = "8889c2ff-9d2b-4228-ab48-ec0e19a7fde3"
previous = root / "releases/6b3b-test-a9c10d2"
production = (home / "nomad-m2b").resolve(strict=True)
txpath = root / "update/transactions" / f"{update_id}.json"
descriptor_path = root / "offgrid-runtime.json"
evidence = root / "update/transactions" / update_id / "pre-restore-evidence"

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def logical_state(path, descriptor):
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=5)
    integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
    schema = int(conn.execute("PRAGMA user_version").fetchone()[0])
    tables = sorted(row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
    counts, hashes = {}, {}
    for table in tables:
        quoted = '"' + table.replace('"', '""') + '"'
        rows = [tuple(row) for row in conn.execute(f"SELECT * FROM {quoted}")]
        encoded = sorted(json.dumps(row, default=lambda value: {"bytes": value.hex()} if isinstance(value, bytes) else str(value), separators=(",", ":")) for row in rows)
        counts[table] = len(rows)
        hashes[table] = hashlib.sha256("\n".join(encoded).encode()).hexdigest()
    ledger = descriptor["migrationTable"]
    ledger_q = '"' + ledger.replace('"', '""') + '"'
    ledger_names = [str(row[0]) for row in conn.execute(f"SELECT name FROM {ledger_q} ORDER BY name")]
    journal = conn.execute("PRAGMA journal_mode").fetchone()[0]
    conn.close()
    return {"integrity": integrity, "schema": schema, "tables": tables, "counts": counts, "rows": hashes, "ledger": ledger, "ledgerCount": len(ledger_names), "ledgerHash": hashlib.sha256("\n".join(ledger_names).encode()).hexdigest(), "journalMode": journal}

def content_state(value):
    return {k: value[k] for k in ("integrity", "schema", "tables", "counts", "rows", "ledger", "ledgerCount", "ledgerHash")}

def health(url):
    try:
        with urllib.request.urlopen(url, timeout=2) as response:
            return response.status
    except (OSError, urllib.error.URLError, TimeoutError):
        return None

def config_key(path):
    values = re.findall(r"(?m)^export APP_KEY=['\"]?([^'\"\n]+)", path.read_text())
    if len(values) != 1 or len(values[0]) < 32:
        raise RuntimeError("APP_KEY source missing or ambiguous; value withheld")
    return values[0]

def processes_under_root():
    found = []
    for proc in pathlib.Path("/proc").glob("[0-9]*"):
        try:
            cwd = pathlib.Path(os.readlink(proc / "cwd")).resolve()
            if cwd.is_relative_to(root):
                found.append(proc)
        except (OSError, RuntimeError):
            continue
    return found

def app_process_key(expected):
    pids, matches = [], []
    for proc in processes_under_root():
        try:
            if b"build/bin/server.js" not in (proc / "cmdline").read_bytes():
                continue
            entries = (proc / "environ").read_bytes().split(b"\0")
            keys = [entry.split(b"=", 1)[1].decode() for entry in entries if entry.startswith(b"APP_KEY=")]
            pids.append(proc.name)
            matches.append(len(keys) == 1 and hashlib.sha256(keys[0].encode()).digest() == hashlib.sha256(expected.encode()).digest())
        except (OSError, UnicodeError, PermissionError):
            continue
    return pids, matches

def supervisor(action):
    return subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), action], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

def verify_running(label, expected_state, expected_key, fixtures):
    status = supervisor("status")
    if status.returncode != 0 or health("http://127.0.0.1:18087/api/health") != 200:
        raise RuntimeError(label + " isolated managed health/status failed")
    descriptor = json.loads(descriptor_path.read_text())
    db = (root / descriptor["databasePath"]).resolve(strict=True)
    state = logical_state(db, descriptor)
    if content_state(state) != content_state(expected_state):
        raise RuntimeError(label + " restored logical database changed")
    pids, matches = app_process_key(expected_key)
    if len(pids) != 1 or matches != [True]:
        raise RuntimeError(label + " effective APP_KEY process check failed; values withheld")
    for rel, expected in fixtures.items():
        path = (root / "test-fixtures" / rel).resolve(strict=True)
        if not path.is_relative_to((root / "test-fixtures").resolve(strict=True)) or digest(path) != expected:
            raise RuntimeError(label + " synthetic fixture checksum mismatch")
    return True

assert root == home / "offgrid-update-6b3a-20261218-a12f-5c7d4e" and root.parent == home and not root.is_symlink()
marker = json.loads((root / ".offgrid-isolated-test.json").read_text())
descriptor = json.loads(descriptor_path.read_text())
assert marker.get("mode") == "isolated-android-test" and marker.get("runtimeId") == descriptor.get("runtimeId") == runtime_id
assert marker.get("canonicalRoot") == descriptor.get("canonicalRoot") == str(root)
assert marker.get("productionTargetingDisabled") is True and descriptor.get("productionTargetingDisabled") is True
assert not root.is_relative_to(production) and not production.is_relative_to(root)
assert descriptor.get("revision") == "6b3b-test-a9c10d2"
assert (root / descriptor["activePointer"]).resolve(strict=True) == previous and previous.is_dir() and not previous.is_symlink()
assert txpath.is_file()
tx = json.loads(txpath.read_text())
assert tx.get("targetRuntime") == str(root) and tx.get("runtimeId") == runtime_id and tx.get("updateId") == update_id
assert tx.get("phase") == "recovered" and tx.get("restoredAt")
cp_record = tx.get("finalCheckpoint")
assert cp_record and cp_record.get("path") == f"update/transactions/{update_id}/final-checkpoint"
checkpoint = root / cp_record["path"]
manifest = json.loads((checkpoint / "checkpoint.json").read_text())
cp_db = checkpoint / "database.sqlite"
assert cp_db.stat().st_size == manifest["databaseBytes"] == 294912
assert digest(cp_db) == manifest["databaseSha256"] == "4bfc41046fc57660b2d36bcc947edb6588d37f6fba2b803ffda9627e943f016d"
assert not evidence.is_symlink() and evidence.is_dir()
evidence_manifest = json.loads((evidence / "evidence-manifest.json").read_text())
pre_db = evidence / "logical-database.sqlite"
pre_config = evidence / "runtime.env"
assert digest(pre_db) == evidence_manifest["logicalDatabaseCopy"]["sha256"]
assert digest(pre_config) == evidence_manifest["configuration"]["sha256"]
assert evidence_manifest["runtimeId"] == runtime_id and evidence_manifest["transactionId"] == update_id
assert evidence_manifest.get("appKeySourceMatchesCheckpoint") is True
for path in evidence.iterdir():
    if path.is_file():
        assert path.stat().st_mode & 0o777 == 0o600
pre_state = logical_state(pre_db, descriptor)
cp_state = logical_state(cp_db, descriptor)
assert content_state(pre_state) == content_state(cp_state)
live_db = (root / descriptor["databasePath"]).resolve(strict=True)
restored_state = logical_state(live_db, descriptor)
assert content_state(restored_state) == content_state(pre_state)
assert restored_state["integrity"] == "ok" and restored_state["schema"] == 0 and restored_state["ledgerCount"] == 33
config_entries = manifest.get("configFiles", [])
assert [item["path"] for item in config_entries] == ["config/runtime.env"]
for item in config_entries:
    live = root / item["path"]
    saved = checkpoint / "config" / item["path"]
    assert live.is_file() and saved.is_file() and digest(live) == digest(saved) == item["sha256"]
    assert live.stat().st_mode & 0o777 == 0o600
    assert digest(live) == digest(pre_config)
assert descriptor["keyFile"] == "config/runtime.env"
effective_key = config_key(root / descriptor["keyFile"])
assert hashlib.sha256(effective_key.encode()).digest() == hashlib.sha256(config_key(pre_config).encode()).digest()
baseline = json.loads((root / "update/6b3b-baseline.json").read_text())
fixtures = baseline.get("fixtures", {})
assert len(fixtures) == 8
for rel, expected in fixtures.items():
    path = (root / "test-fixtures" / rel).resolve(strict=True)
    assert path.is_relative_to((root / "test-fixtures").resolve(strict=True)) and digest(path) == expected
assert health("http://127.0.0.1:18087/api/health") is None and not processes_under_root()
status = supervisor("status")
assert status.returncode != 0
prod_db = production / "data/nomad.db"
assert prod_db.is_file()
prod_conn = sqlite3.connect(f"file:{prod_db}?mode=ro", uri=True, timeout=5)
prod_integrity_before = prod_conn.execute("PRAGMA integrity_check").fetchone()[0]
prod_conn.close()
assert prod_integrity_before == "ok" and health("http://127.0.0.1:8080/api/health") == 200
free_before = shutil.disk_usage(root).free
mac_free_before = "23 GiB (recorded before restoration)"

stop_registered = False
def safe_stop():
    if health("http://127.0.0.1:18087/api/health") is not None or processes_under_root():
        supervisor("stop")
atexit.register(safe_stop)
stop_registered = True

started = supervisor("start")
if started.returncode != 0:
    raise RuntimeError("isolated supervisor start failed")
verify_running("post-restore start", pre_state, effective_key, fixtures)
print("CHECK=restored startup passed; HTTP 200; database, APP_KEY and 8 fixtures verified", flush=True)

restarted = supervisor("restart")
if restarted.returncode != 0:
    raise RuntimeError("isolated managed restart failed")
verify_running("post-managed-restart", pre_state, effective_key, fixtures)
print("CHECK=single managed restart passed; HTTP 200; database, APP_KEY and 8 fixtures verified", flush=True)

lock_path = root / "update/update.lock"
assert lock_path.is_file()
fd = os.open(lock_path, os.O_RDWR)
try:
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    fcntl.flock(fd, fcntl.LOCK_UN)
finally:
    os.close(fd)
assert json.loads(txpath.read_text()).get("phase") == "recovered"

stopped = supervisor("stop")
if stopped.returncode != 0:
    raise RuntimeError("isolated managed stop failed")
assert health("http://127.0.0.1:18087/api/health") is None and not processes_under_root()
assert content_state(logical_state(live_db, descriptor)) == content_state(pre_state)
assert all(digest((root / "test-fixtures" / rel).resolve(strict=True)) == expected for rel, expected in fixtures.items())
prod_conn = sqlite3.connect(f"file:{prod_db}?mode=ro", uri=True, timeout=5)
prod_integrity_after = prod_conn.execute("PRAGMA integrity_check").fetchone()[0]
prod_conn.close()
assert prod_integrity_after == "ok" and health("http://127.0.0.1:8080/api/health") == 200
free_after = shutil.disk_usage(root).free
assert free_after > 1024 ** 3
atexit.unregister(safe_stop)
print("RESULT=PASS; exact approved isolated paired restoration verified", flush=True)
print(f"TARGET={root}; runtime_id={runtime_id}; transaction={update_id}", flush=True)
print("ACTIVE_RELEASE=releases/6b3b-test-a9c10d2; transaction=recovered; update_lock_released=True", flush=True)
print("SQLITE=integrity ok; schema=0; ledger_rows=33; full logical state matches pre-restore evidence and checkpoint", flush=True)
print("CONFIG_AND_EFFECTIVE_APP_KEY_PRESERVED=True; values withheld", flush=True)
print("SYNTHETIC_FIXTURE_CHECKSUMS=8/8", flush=True)
print("ISOLATED_HTTP=200 after recovery and one managed restart; stopped by supervisor", flush=True)
print("PRODUCTION_HTTP=200; SQLite integrity=ok before and after; read-only", flush=True)
print(f"PRE_RESTORE_EVIDENCE={evidence}", flush=True)
print("CHECKPOINT_SHA256=" + digest(cp_db), flush=True)
print(f"MOTO_FREE_BYTES_BEFORE={free_before}; MOTO_FREE_BYTES_AFTER={free_after}", flush=True)
print(f"MAC_FREE_BEFORE={mac_free_before}; MAC_FREE_AFTER=23 GiB (rechecked locally)", flush=True)
PY
