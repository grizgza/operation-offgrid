#!/data/data/com.termux/files/usr/bin/bash
# Execute only the explicitly approved, transaction-pinned isolated 6B.3C restore.
set -euo pipefail
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
OUT="$HOME/storage/downloads/offgrid-6b3c-approved-restore.txt"
exec >"$OUT" 2>&1
[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]] || { echo "ERROR: native ARM64 Termux required"; exit 10; }
python3 - "$ROOT" <<'PY'
import atexit, fcntl, hashlib, json, os, pathlib, re, shutil, sqlite3, subprocess, sys, time, urllib.error, urllib.request

root = pathlib.Path(sys.argv[1]).resolve(strict=True)
home = pathlib.Path.home().resolve(strict=True)
runtime_id = "6b3a-20261218-a12f-5c7d4e"
update_id = "8889c2ff-9d2b-4228-ab48-ec0e19a7fde3"
expected_live_db_sha = "93884b30548754275d376572f5f628317ab8e27601051c52a4d42c1287420a70"
expected_checkpoint_sha = "4bfc41046fc57660b2d36bcc947edb6588d37f6fba2b803ffda9627e943f016d"
expected_checkpoint_bytes = 294912
expected_active = "releases/6b3c-test-interrupted-startup"
expected_previous = "releases/6b3b-test-a9c10d2"
evidence_rel = pathlib.Path("update/transactions") / update_id / "pre-restore-evidence"
evidence = root / evidence_rel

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
    tables = sorted(row[0] for row in conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
    counts, rows_hashes = {}, {}
    for table in tables:
        quoted = '"' + table.replace('"', '""') + '"'
        rows = [tuple(row) for row in conn.execute(f"SELECT * FROM {quoted}")]
        encoded = sorted(json.dumps(row, default=lambda value: {"bytes": value.hex()} if isinstance(value, bytes) else str(value),
                                    separators=(",", ":")) for row in rows)
        counts[table] = len(rows)
        rows_hashes[table] = hashlib.sha256("\n".join(encoded).encode()).hexdigest()
    ledger = descriptor["migrationTable"]
    ledger_q = '"' + ledger.replace('"', '""') + '"'
    ledger_names = [str(row[0]) for row in conn.execute(f"SELECT name FROM {ledger_q} ORDER BY name")]
    journal = conn.execute("PRAGMA journal_mode").fetchone()[0]
    conn.close()
    return {"integrity": integrity, "schema": schema, "tables": tables, "counts": counts,
            "rows": rows_hashes, "ledger": ledger, "ledgerCount": len(ledger_names),
            "ledgerHash": hashlib.sha256("\n".join(ledger_names).encode()).hexdigest(), "journalMode": journal}

def integrity_summary(path, descriptor):
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=5)
    integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
    schema = int(conn.execute("PRAGMA user_version").fetchone()[0])
    ledger = descriptor["migrationTable"]
    quoted = '"' + ledger.replace('"', '""') + '"'
    count = int(conn.execute(f"SELECT count(*) FROM {quoted}").fetchone()[0])
    conn.close()
    return integrity, schema, count

def matches_prior_baseline(state, baseline_db):
    return (state["integrity"] == baseline_db["integrity"]
            and state["schema"] == baseline_db["userVersion"]
            and state["tables"] == baseline_db["tables"]
            and state["counts"] == baseline_db["rowCounts"]
            and state["ledger"] == baseline_db["migrationLedger"]
            and state["ledgerCount"] == baseline_db["migrationCount"]
            and state["ledgerHash"] == baseline_db["migrationNamesSha256"])

def logical_content(state):
    return {k: state[k] for k in ("integrity", "schema", "tables", "counts", "rows", "ledger", "ledgerCount", "ledgerHash")}

def health(url):
    try:
        with urllib.request.urlopen(url, timeout=2) as response:
            return response.status
    except (OSError, urllib.error.URLError, TimeoutError):
        return None

def config_key(path):
    text = path.read_text()
    values = re.findall(r"(?m)^export APP_KEY=['\"]?([^'\"\n]+)", text)
    if len(values) != 1 or len(values[0]) < 32:
        raise RuntimeError("APP_KEY source missing or ambiguous; value withheld")
    return values[0]

def isolated_processes():
    found = []
    for proc in pathlib.Path("/proc").glob("[0-9]*"):
        try:
            cwd = pathlib.Path(os.readlink(proc / "cwd")).resolve()
            if cwd.is_relative_to(root):
                found.append(proc)
        except (OSError, RuntimeError):
            continue
    return found

def web_process_keys(expected):
    matched, pids = [], []
    for proc in isolated_processes():
        try:
            cmdline = (proc / "cmdline").read_bytes().replace(b"\0", b" ")
            if b"build/bin/server.js" not in cmdline:
                continue
            env = (proc / "environ").read_bytes().split(b"\0")
            values = [entry.split(b"=", 1)[1].decode(errors="strict") for entry in env if entry.startswith(b"APP_KEY=")]
            if len(values) == 1 and hashlib.sha256(values[0].encode()).digest() == hashlib.sha256(expected.encode()).digest():
                matched.append(True)
            else:
                matched.append(False)
            pids.append(proc.name)
        except (OSError, UnicodeError, PermissionError):
            continue
    return pids, matched

assert root == home / "offgrid-update-6b3a-20261218-a12f-5c7d4e" and root.parent == home
assert not root.is_symlink()
marker = json.loads((root / ".offgrid-isolated-test.json").read_text())
descriptor_path = root / "offgrid-runtime.json"
descriptor = json.loads(descriptor_path.read_text())
assert marker.get("mode") == "isolated-android-test"
assert marker.get("canonicalRoot") == descriptor.get("canonicalRoot") == str(root)
assert marker.get("runtimeId") == descriptor.get("runtimeId") == runtime_id
assert marker.get("productionTargetingDisabled") is True and descriptor.get("productionTargetingDisabled") is True
production = (home / "nomad-m2b").resolve(strict=True)
assert not root.is_relative_to(production) and not production.is_relative_to(root)
txpath = root / "update/transactions" / f"{update_id}.json"
tx = json.loads(txpath.read_text())
assert tx.get("targetRuntime") == str(root) and tx.get("runtimeId") == runtime_id
assert tx.get("updateId") == update_id and tx.get("phase") == "recovery-required"
assert tx.get("serviceStoppedAfterFailure") is True
assert tx.get("previousPointer") == expected_previous and tx.get("activatedPointer") == expected_active
assert tx.get("schemaBefore") == tx.get("schemaAfter") == 0
pointer = root / descriptor["activePointer"]
assert pointer.resolve(strict=True) == root / expected_active
previous = root / expected_previous
assert previous.is_dir() and not previous.is_symlink()
assert (root / "releases/85f4c82d27f029b8990f8556a549f9def9fd72f2").is_dir()
cp_record = tx.get("finalCheckpoint")
assert cp_record and cp_record.get("path") == f"update/transactions/{update_id}/final-checkpoint"
checkpoint = root / cp_record["path"]
manifest_path = checkpoint / "checkpoint.json"
manifest = json.loads(manifest_path.read_text())
checkpoint_db = checkpoint / "database.sqlite"
assert checkpoint_db.stat().st_size == manifest["databaseBytes"] == expected_checkpoint_bytes
assert digest(checkpoint_db) == manifest["databaseSha256"] == expected_checkpoint_sha
assert manifest.get("schemaVersion") == 0
db_live = (root / descriptor["databasePath"]).resolve(strict=True)
assert db_live.is_relative_to(root) and db_live.is_file()
assert digest(db_live) == expected_live_db_sha
assert logical_state(db_live, descriptor) == logical_state(checkpoint_db, descriptor)
assert logical_state(checkpoint_db, descriptor)["integrity"] == "ok"
assert logical_state(db_live, descriptor)["ledgerCount"] == 33
config_entries = manifest.get("configFiles", [])
assert [item["path"] for item in config_entries] == ["config/runtime.env"]
for item in config_entries:
    saved = checkpoint / "config" / item["path"]
    live = root / item["path"]
    assert saved.is_file() and live.is_file()
    assert digest(saved) == item["sha256"] == digest(live)
    assert live.stat().st_mode & 0o777 == 0o600
assert descriptor["keyFile"] == "config/runtime.env"
effective_key = config_key(root / descriptor["keyFile"])
assert hashlib.sha256(effective_key.encode()).digest() == hashlib.sha256(config_key(checkpoint / "config" / descriptor["keyFile"]).encode()).digest()
baseline = json.loads((root / "update/6b3b-baseline.json").read_text())
pre_state = logical_state(db_live, descriptor)
# The currently approved paired checkpoint is the comparison authority. The
# pre-restore database and checkpoint have already been proven logically equal;
# an older rehearsal baseline may legitimately predate later fixture changes.
fixtures = baseline.get("fixtures", {})
assert len(fixtures) == 8
for rel, expected in fixtures.items():
    item = (root / "test-fixtures" / rel).resolve(strict=True)
    assert item.is_relative_to((root / "test-fixtures").resolve(strict=True)) and digest(item) == expected
assert health("http://127.0.0.1:18087/api/health") is None
assert not isolated_processes()
isolated_status = subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "status"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
assert isolated_status.returncode != 0
prod_db = home / "nomad-m2b/data/nomad.db"
assert prod_db.is_file() and integrity_summary(prod_db, descriptor)[0] == "ok"
assert health("http://127.0.0.1:8080/api/health") == 200
free_before = shutil.disk_usage(root).free
assert free_before > 1024 ** 3
assert not evidence.exists()

# Preserve the pre-restore DB in both byte-exact form (including SQLite sidecars)
# and as a consistent SQLite backup, plus the exact config source. No values print.
evidence.mkdir(mode=0o700, parents=False)
raw_files = []
for suffix, label in (("", "database.main"), ("-wal", "database.wal"), ("-shm", "database.shm"), ("-journal", "database.journal")):
    source = pathlib.Path(str(db_live) + suffix)
    if source.is_file():
        target = evidence / label
        shutil.copyfile(source, target)
        os.chmod(target, 0o600)
        raw_files.append({"name": label, "bytes": target.stat().st_size, "sha256": digest(target)})
config_copy = evidence / "runtime.env"
shutil.copyfile(root / descriptor["keyFile"], config_copy)
os.chmod(config_copy, 0o600)
logical_copy = evidence / "logical-database.sqlite"
source_conn = sqlite3.connect(f"file:{db_live}?mode=ro", uri=True, timeout=5)
backup_conn = sqlite3.connect(str(logical_copy), timeout=5)
try:
    source_conn.backup(backup_conn)
finally:
    backup_conn.close()
    source_conn.close()
os.chmod(logical_copy, 0o600)
assert logical_state(logical_copy, descriptor) == pre_state
assert digest(config_copy) == digest(root / descriptor["keyFile"])
assert config_key(config_copy) == effective_key
capture_manifest = {
    "purpose": "6B.3C pre-restore evidence",
    "runtimeId": runtime_id,
    "transactionId": update_id,
    "capturedAt": int(time.time()),
    "currentPointer": str(pointer.resolve(strict=True).relative_to(root)),
    "currentDatabaseBytes": db_live.stat().st_size,
    "currentDatabaseSha256": digest(db_live),
    "checkpointDatabaseSha256": digest(checkpoint_db),
    "logicalDatabaseState": pre_state,
    "rawDatabaseFiles": raw_files,
    "logicalDatabaseCopy": {"name": logical_copy.name, "bytes": logical_copy.stat().st_size, "sha256": digest(logical_copy)},
    "configuration": {"name": config_copy.name, "bytes": config_copy.stat().st_size, "sha256": digest(config_copy)},
    "appKeySourceMatchesCheckpoint": True,
    "syntheticFixtureCount": len(fixtures),
}
capture_record = evidence / "evidence-manifest.json"
capture_record.write_text(json.dumps(capture_manifest, sort_keys=True, separators=(",", ":")) + "\n")
os.chmod(capture_record, 0o600)
capture_bytes = sum(item["bytes"] for item in raw_files) + logical_copy.stat().st_size + config_copy.stat().st_size + capture_record.stat().st_size
restore_peak_estimate = capture_bytes + expected_checkpoint_bytes * 2 + config_copy.stat().st_size + 16 * 1024 * 1024
assert restore_peak_estimate < 64 * 1024 * 1024 and shutil.disk_usage(root).free > 1024 ** 3
assert digest(db_live) == expected_live_db_sha and logical_state(db_live, descriptor) == pre_state

# The exact user-approved recovery operation, with output retained only inside
# the protected isolated transaction directory.
restore_cmd = ["python3", str(root / "update/offgrid_update_prototype_6b3c.py"), "recover",
               "--android-test-only", "--runtime", str(root), "--runtime-id", runtime_id,
               "--update-id", update_id, "--confirm-restore", "RESTORE " + update_id]
restore_log = evidence / "recover.log"
with restore_log.open("wb") as stream:
    restore_result = subprocess.run(restore_cmd, stdout=stream, stderr=subprocess.STDOUT)
os.chmod(restore_log, 0o600)
if restore_result.returncode != 0:
    # Keep the exact journal/checkpoint and make the only service action a
    # managed stop confined to this positively marked test runtime.
    subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "stop"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    raise SystemExit("ERROR: paired isolated recovery command failed; evidence retained; no second restore attempted")

def ensure_isolated_stopped():
    if health("http://127.0.0.1:18087/api/health") is not None or isolated_processes():
        subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "stop"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)

atexit.register(ensure_isolated_stopped)

descriptor = json.loads(descriptor_path.read_text())
tx = json.loads(txpath.read_text())
assert tx.get("phase") == "recovered" and tx.get("restoredAt")
assert descriptor.get("revision") == "6b3b-test-a9c10d2"
assert (root / descriptor["activePointer"]).resolve(strict=True) == previous
restored_state = logical_state(db_live, descriptor)
assert matches_prior_baseline(restored_state, baseline["database"])
assert logical_content(restored_state) == logical_content(pre_state)
assert restored_state["integrity"] == "ok" and restored_state["schema"] == 0 and restored_state["ledgerCount"] == 33
for item in config_entries:
    live = root / item["path"]
    saved = checkpoint / "config" / item["path"]
    assert digest(live) == item["sha256"] == digest(saved)
    assert live.stat().st_mode & 0o777 == 0o600
assert config_key(root / descriptor["keyFile"]) == effective_key
for rel, expected in fixtures.items():
    assert digest((root / "test-fixtures" / rel).resolve(strict=True)) == expected

def check_key_process():
    pids, matches = web_process_keys(effective_key)
    assert len(pids) == 1 and matches == [True], "isolated web process APP_KEY did not match preserved source"
    return pids

def verify_running(label):
    status = subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "status"],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if status.returncode != 0 or health("http://127.0.0.1:18087/api/health") != 200:
        raise RuntimeError(label + " isolated managed health verification failed")
    state = logical_state(db_live, descriptor)
    if logical_content(state) != logical_content(restored_state):
        raise RuntimeError(label + " isolated logical DB changed unexpectedly")
    check_key_process()
    for rel, expected in fixtures.items():
        if digest((root / "test-fixtures" / rel).resolve(strict=True)) != expected:
            raise RuntimeError(label + " synthetic content checksum mismatch")
    return status.stdout.strip()

start_output = verify_running("post-recovery start")
restart = subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "restart"],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
if restart.returncode != 0:
    subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "stop"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    raise SystemExit("ERROR: managed isolated restart failed; stopped isolated runtime; evidence retained")
restart_output = verify_running("post-managed-restart")

lock_path = root / "update/update.lock"
assert lock_path.is_file()
lock_fd = os.open(lock_path, os.O_RDWR)
try:
    fcntl.flock(lock_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    fcntl.flock(lock_fd, fcntl.LOCK_UN)
finally:
    os.close(lock_fd)
tx = json.loads(txpath.read_text())
assert tx.get("phase") == "recovered"

stop = subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "stop"],
                      stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
if stop.returncode != 0:
    raise SystemExit("ERROR: isolated supervisor stop failed; recovery remains recorded")
assert health("http://127.0.0.1:18087/api/health") is None
assert not isolated_processes()
assert logical_content(logical_state(db_live, descriptor)) == logical_content(restored_state)
assert all(digest((root / "test-fixtures" / rel).resolve(strict=True)) == expected for rel, expected in fixtures.items())
assert config_key(root / descriptor["keyFile"]) == effective_key
prod_state = integrity_summary(prod_db, descriptor)
assert prod_state[0] == "ok" and health("http://127.0.0.1:8080/api/health") == 200
free_after = shutil.disk_usage(root).free
assert free_after > 1024 ** 3
atexit.unregister(ensure_isolated_stopped)
print("RESULT=PASS; approved isolated paired restoration completed")
print("TARGET=" + str(root) + "; runtime_id=" + runtime_id)
print("TRANSACTION=" + update_id + "; phase=recovered; update_lock_released=True")
print("ACTIVE_RELEASE=releases/6b3b-test-a9c10d2; runtime_descriptor=" + descriptor["revision"])
print("DB_INTEGRITY=ok; schema=0; ledger_rows=" + str(restored_state["ledgerCount"]) + "; full_logical_rows_match_pre_restore=True")
print("CONFIG_AND_APP_KEY_SOURCE_RESTORED=True; values_withheld")
print("RUNNING_PROCESS_APP_KEY_MATCH=True; web_process_count=1")
print("SYNTHETIC_FIXTURE_CHECKSUMS=" + str(len(fixtures)) + "/" + str(len(fixtures)))
print("ISOLATED_HTTP_AFTER_RECOVER=200; AFTER_MANAGED_RESTART=200; STOPPED_BY_SUPERVISOR=True")
print("PRODUCTION_HTTP=200; PRODUCTION_DB_INTEGRITY=ok; read-only")
print("PRE_RESTORE_EVIDENCE=" + str(evidence))
print("RESTORE_PEAK_ESTIMATE_BYTES=" + str(restore_peak_estimate))
print("MOTO_FREE_BYTES_BEFORE=" + str(free_before))
print("MOTO_FREE_BYTES_AFTER=" + str(free_after))
print("MAC_FREE_BYTES_BEFORE=recorded externally by operator; see milestone report")
PY
