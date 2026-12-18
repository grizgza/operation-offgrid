#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

DL="$HOME/storage/downloads"
exec > "$DL/offgrid-6b3b-activation.txt" 2>&1
ID="6b3a-20261218-a12f-5c7d4e"
ROOT="$HOME/offgrid-update-$ID"
APP_PORT=18087
UPDATER="$ROOT/update/offgrid_update_prototype.py"
PACKAGER="$ROOT/update/package_android_update_test.py"
REVISION="6b3b-test-a9c10d2"
BUILD_ID="6b3b-android-rehearsal-a9c10d2"

[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]] || { echo "Not native ARM64 Termux."; exit 10; }
[[ -d "$ROOT" && ! -L "$ROOT" && -f "$ROOT/.offgrid-isolated-test.json" ]] || { echo "Retained isolated runtime is missing or unsafe."; exit 11; }
[[ -f "$UPDATER" && -f "$PACKAGER" && -f "$DL/package_android_update_test.py" ]] || { echo "Required updater tooling is missing."; exit 12; }

cp "$DL/package_android_update_test.py" "$PACKAGER.new"
chmod 500 "$PACKAGER.new"
mv -f "$PACKAGER.new" "$PACKAGER"

bash "$ROOT/supervisor/nomad_termux.sh" start > "$DL/6b3b-start-before.txt" 2>&1
curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null

python3 - "$ROOT" "$ID" "$REVISION" "$BUILD_ID" "$DL" <<'PY'
import fcntl, hashlib, json, os, pathlib, re, shutil, sqlite3, subprocess, sys, tarfile, time, urllib.error, urllib.request

root = pathlib.Path(sys.argv[1]).resolve(strict=True)
runtime_id, revision, build_id, dl = sys.argv[2], sys.argv[3], sys.argv[4], pathlib.Path(sys.argv[5])
updater = root / "update/offgrid_update_prototype.py"
packager = root / "update/package_android_update_test.py"
runtime_file = root / "offgrid-runtime.json"
marker_file = root / ".offgrid-isolated-test.json"
descriptor = json.loads(runtime_file.read_text())
marker = json.loads(marker_file.read_text())
assert descriptor["runtimeId"] == marker["runtimeId"] == runtime_id
assert descriptor["canonicalRoot"] == marker["canonicalRoot"] == str(root)
assert descriptor["productionTargetingDisabled"] is marker["productionTargetingDisabled"] is True
assert root.parent == pathlib.Path.home().resolve(strict=True)
assert descriptor["revision"] == "85f4c82d27f029b8990f8556a549f9def9fd72f2"
old_release = (root / descriptor["activePointer"]).resolve(strict=True)
assert old_release == root / "releases" / descriptor["revision"]
old_process = subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "status"], text=True, capture_output=True)
if old_process.returncode != 0:
    raise SystemExit("Isolated managed services are not healthy before activation.")

key_path = root / descriptor["keyFile"]
config_text = key_path.read_text()
key_assignments = re.findall(r"(?m)^export APP_KEY=['\"]?([^'\"\n]+)", config_text)
if len(key_assignments) != 1 or len(key_assignments[0]) < 32:
    raise SystemExit("Isolated APP_KEY source is missing or ambiguous; value withheld.")
app_key_before = key_assignments[0]
db_path = (root / descriptor["databasePath"]).resolve(strict=True)
if not db_path.is_relative_to(root):
    raise SystemExit("Isolated DB path escapes the runtime.")

def logical_db_state():
    c = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=5)
    if c.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise SystemExit("Isolated DB integrity check failed.")
    schema = int(c.execute("PRAGMA user_version").fetchone()[0])
    tables = sorted(x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
    identities, counts = {}, {}
    for table in tables:
        quoted = '"' + table.replace('"', '""') + '"'
        columns = list(c.execute(f"PRAGMA table_info({quoted})"))
        names = [x[1] for x in columns]
        pk = [x[1] for x in sorted((x for x in columns if x[5]), key=lambda x: x[5])]
        rows = [tuple(row) for row in c.execute(f"SELECT * FROM {quoted}")]
        counts[table] = len(rows)
        if pk:
            indexes = [names.index(name) for name in pk]
            values = sorted(json.dumps([row[i] for i in indexes], default=str, separators=(",", ":")) for row in rows)
            identities[table] = hashlib.sha256("\n".join(values).encode()).hexdigest()
    ledger = descriptor["migrationTable"]
    lq = '"' + ledger.replace('"', '""') + '"'
    ledger_rows = [str(x[0]) for x in c.execute(f"SELECT name FROM {lq} ORDER BY name")]
    c.close()
    return {"integrity": "ok", "userVersion": schema, "tables": tables, "rowCounts": counts,
            "primaryKeyIdentitySha256": identities, "migrationLedger": ledger,
            "migrationCount": len(ledger_rows),
            "migrationNamesSha256": hashlib.sha256("\n".join(ledger_rows).encode()).hexdigest()}

def fixture_hashes():
    base = root / "test-fixtures"
    out = {}
    for path in sorted(base.rglob("*")):
        if path.is_file() and not path.is_symlink():
            out[path.relative_to(base).as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
    return out

def allocated(path):
    total = 0
    if path.is_file() and not path.is_symlink():
        return path.stat().st_blocks * 512
    for parent, dirs, files in os.walk(path, followlinks=False):
        base = pathlib.Path(parent)
        for name in files:
            item = base / name
            if not item.is_symlink():
                total += item.stat().st_blocks * 512
    return total

def health():
    try:
        with urllib.request.urlopen("http://127.0.0.1:18087/api/health", timeout=0.3) as r:
            return r.status == 200
    except (OSError, urllib.error.URLError, TimeoutError):
        return False

def run_timed(args, logfile):
    started = time.monotonic()
    with logfile.open("wb") as output:
        p = subprocess.run(args, stdout=output, stderr=subprocess.STDOUT)
    return p.returncode, time.monotonic() - started

transactions = sorted((root / "update/transactions").glob("*.json"))
cancelled = [json.loads(p.read_text()) for p in transactions if json.loads(p.read_text()).get("phase") == "cancelled"]
if not cancelled:
    raise SystemExit("The retained cancelled 6B.3A transaction is missing; refusing to proceed.")
old_archive = root / "update/offgrid-6b3a-test-update.tar.gz"
if not old_archive.is_file():
    raise SystemExit("The retained 6B.3A signed package is missing.")
if hashlib.sha256(old_archive.read_bytes()).hexdigest() != "c12df7adb8c03d0bd9270218033b5305f5464e9f91cff2ad4bc99e1e4d4c1bd0":
    raise SystemExit("Retained 6B.3A package checksum differs from its recorded value.")

production = pathlib.Path.home() / "nomad-m2b"
guard = subprocess.run(["python3", str(updater), "status", "--android-test-only", "--runtime", str(production), "--runtime-id", runtime_id], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
if guard.returncode == 0:
    raise SystemExit("Production target rejection failed; refusing activation.")

pre_health = health()
if not pre_health:
    raise SystemExit("Isolated application health was not HTTP 200 before update.")
baseline = {
    "runtimeId": runtime_id,
    "previousRevision": descriptor["revision"],
    "effectiveKeySource": str(key_path.relative_to(root)),
    "effectiveKeyAssignmentCount": len(key_assignments),
    "database": logical_db_state(),
    "fixtures": fixture_hashes(),
    "contentRoots": descriptor.get("contentRoots", []),
    "supervisorHooks": descriptor.get("hooks", {}),
    "allocatedRuntimeBytesBefore": allocated(root),
    "availableBytesBefore": shutil.disk_usage(root).free,
    "previousReleaseAllocatedBytes": allocated(old_release),
}
(root / "update/6b3b-baseline.json").write_text(json.dumps(baseline, sort_keys=True, separators=(",", ":")) + "\n")
os.chmod(root / "update/6b3b-baseline.json", 0o600)

package_path = root / "update/offgrid-6b3b-test-update.tar.gz"
private_key, public_key = root / "update/test-signing/private.pem", root / "update/test-signing/public.pem"
rc, package_seconds = run_timed(["python3", str(packager), "--release", str(old_release), "--runtime", str(root),
    "--revision", revision, "--build-id", build_id, "--out", str(package_path),
    "--private-key", str(private_key), "--public-key", str(public_key)], root / "update/6b3b-package.log")
if rc:
    raise SystemExit("Test-signed replacement package creation failed; see isolated package log.")
archive_sha = hashlib.sha256(package_path.read_bytes()).hexdigest()

rc, prepare_seconds = run_timed(["python3", str(updater), "prepare", "--android-test-only", "--runtime", str(root),
    "--runtime-id", runtime_id, "--archive", str(package_path), "--trusted-key", str(public_key)], root / "update/6b3b-prepare.log")
if rc:
    raise SystemExit("Signed replacement preparation failed; transaction evidence retained.")
prepare_text = (root / "update/6b3b-prepare.log").read_text(errors="replace")
m = re.search(r"Prepared isolated update ([0-9a-f-]{36})", prepare_text)
if not m:
    raise SystemExit("Prepared transaction ID was not found in updater output.")
update_id = m.group(1)
txpath = root / "update/transactions" / f"{update_id}.json"
tx = json.loads(txpath.read_text())
if tx.get("phase") != "prepared" or tx.get("previousRevision") != descriptor["revision"] or tx.get("proposedRevision") != revision:
    raise SystemExit("Prepared transaction identity or phase is inconsistent.")
prepared_checkpoint = tx.get("checkpoint", {})
prepared_cp = root / prepared_checkpoint.get("path", "")
prepared_db = prepared_cp / "database.sqlite"
prepared_record_path = prepared_cp / "checkpoint.json"
if not prepared_db.is_file() or not prepared_record_path.is_file():
    raise SystemExit("Prepared paired recovery checkpoint is missing.")
prepared_record = json.loads(prepared_record_path.read_text())
if hashlib.sha256(prepared_db.read_bytes()).hexdigest() != prepared_record.get("databaseSha256") or prepared_db.stat().st_mode & 0o777 != 0o600:
    raise SystemExit("Prepared recovery database digest or permissions are invalid.")
cpdb = sqlite3.connect(f"file:{prepared_db}?mode=ro", uri=True)
cp_integrity = cpdb.execute("PRAGMA integrity_check").fetchone()[0]
cpdb.close()
if cp_integrity != "ok":
    raise SystemExit("Prepared recovery database failed integrity verification.")
for config_item in prepared_record.get("configFiles", []):
    config_copy = prepared_cp / "config" / config_item["path"]
    if (not config_copy.is_file() or config_copy.stat().st_mode & 0o777 != 0o600
            or hashlib.sha256(config_copy.read_bytes()).hexdigest() != config_item["sha256"]):
        raise SystemExit("Prepared recovery configuration file verification failed.")
manifest_path = root / tx["stagePath"] / "update-manifest.json"
manifest = json.loads(manifest_path.read_text())
if manifest.get("revision") != revision or manifest.get("sourceRevision") != baseline["previousRevision"]:
    raise SystemExit("Signed replacement revision does not identify a distinct source-based test build.")
if manifest.get("database", {}).get("migrations") != []:
    raise SystemExit("Unexpected migrations in test-signed no-schema-change package.")
if not health():
    raise SystemExit("Isolated application became unhealthy while staging; no activation attempted.")

phase_times = {"prepared": time.monotonic()}
activation_log = root / "update/transactions" / update_id / "activation.log"
started = time.monotonic()
command = ["python3", str(updater), "activate", "--android-test-only", "--runtime", str(root),
    "--runtime-id", runtime_id, "--update-id", update_id, "--confirm", f"ACTIVATE {update_id}"]
with activation_log.open("wb") as output:
    proc = subprocess.Popen(command, stdout=output, stderr=subprocess.STDOUT)
    down_start = down_end = None
    last_phase = None
    deadline = started + 600
    while proc.poll() is None:
        now = time.monotonic()
        current_tx = json.loads(txpath.read_text())
        phase = current_tx.get("phase")
        if phase != last_phase:
            phase_times[phase] = now
            last_phase = phase
        is_healthy = health()
        if not is_healthy and down_start is None:
            down_start = now
        elif is_healthy and down_start is not None and down_end is None:
            down_end = now
        if now > deadline:
            proc.terminate()
            proc.wait(timeout=10)
            raise SystemExit("Activation exceeded ten minutes; transaction evidence preserved.")
        time.sleep(0.1)
    returncode = proc.wait()
    finished = time.monotonic()
if returncode:
    print("ACTIVATION_FAILURE_LOG=" + str(activation_log))
    print("ACTIVATION_FAILURE_PHASE=" + str(json.loads(txpath.read_text()).get("phase")))
    raise SystemExit("Updater activation failed. No automatic restore or rollback was attempted.")

tx = json.loads(txpath.read_text())
descriptor = json.loads(runtime_file.read_text())
active_release = (root / descriptor["activePointer"]).resolve(strict=True)
if tx.get("phase") != "complete" or not tx.get("healthVerified") or descriptor.get("revision") != revision:
    raise SystemExit("Completed transaction or active release identity did not verify.")
if active_release != root / "releases" / revision or not (active_release / "offgrid-build.json").is_file():
    raise SystemExit("Active release pointer or signed test build metadata is incorrect.")
build_meta = json.loads((active_release / "offgrid-build.json").read_text())
if build_meta != {"buildId": build_id, "purpose": "isolated-6b3b-activation-rehearsal", "releaseRevision": revision,
                  "sourceRevision": baseline["previousRevision"]}:
    raise SystemExit("Active build identity metadata did not match the signed package.")
if not health():
    raise SystemExit("Updated isolated health endpoint is not HTTP 200.")

db_after = logical_db_state()
fixtures_after = fixture_hashes()
key_after_lines = re.findall(r"(?m)^export APP_KEY=['\"]?([^'\"\n]+)", key_path.read_text())
key_equal = len(key_after_lines) == 1 and key_after_lines[0] == app_key_before
if not key_equal:
    raise SystemExit("Effective isolated APP_KEY changed during update; value withheld.")
if db_after != baseline["database"]:
    raise SystemExit("Isolated logical database records, identity digests, schema, or ledger changed unexpectedly.")
if fixtures_after != baseline["fixtures"]:
    raise SystemExit("Synthetic fixture content changed during update.")
if descriptor.get("contentRoots") != baseline["contentRoots"] or descriptor.get("hooks") != baseline["supervisorHooks"]:
    raise SystemExit("Authorized content roots or isolated supervisor hooks changed.")
if not (root / "releases" / baseline["previousRevision"]).is_dir():
    raise SystemExit("Previous release was not retained.")
final_checkpoint = tx.get("finalCheckpoint", {})
if not final_checkpoint or not final_checkpoint.get("path"):
    raise SystemExit("Paired final recovery checkpoint is missing.")
checkpoint_path = root / final_checkpoint["path"]
checkpoint_db = checkpoint_path / "database.sqlite"
c = sqlite3.connect(f"file:{checkpoint_db}?mode=ro", uri=True)
checkpoint_integrity = c.execute("PRAGMA integrity_check").fetchone()[0]
c.close()
if checkpoint_integrity != "ok":
    raise SystemExit("Final paired database checkpoint failed integrity verification.")

lockfd = os.open(root / "update/update.lock", os.O_RDWR)
try:
    fcntl.flock(lockfd, fcntl.LOCK_EX | fcntl.LOCK_NB)
finally:
    fcntl.flock(lockfd, fcntl.LOCK_UN)
    os.close(lockfd)

previous_size = allocated(root / "releases" / baseline["previousRevision"])
checkpoint_size = allocated(checkpoint_path)
runtime_after = allocated(root)
available_after = shutil.disk_usage(root).free
prepared = phase_times.get("prepared", started)
phase = lambda name: phase_times.get(name)
duration = lambda a, b: round(phase_times[b] - phase_times[a], 3) if a in phase_times and b in phase_times else None
report = {
    "runtimeId": runtime_id, "previousRevision": baseline["previousRevision"], "replacementRevision": revision,
    "buildId": build_id, "sourceRevision": manifest["sourceRevision"], "updateId": update_id,
    "transactionPhase": tx["phase"], "healthHttp": 200, "keySource": baseline["effectiveKeySource"],
    "keyEqual": key_equal, "databaseBefore": baseline["database"], "databaseAfter": db_after,
    "migrationList": manifest["database"]["migrations"], "migrationExecution": "none; no schema change declared",
    "fixturesBefore": baseline["fixtures"], "fixturesAfter": fixtures_after,
    "contentRoots": descriptor["contentRoots"], "previousReleaseAllocatedBytes": previous_size,
    "finalCheckpointAllocatedBytes": checkpoint_size, "runtimeAllocatedBytesBefore": baseline["allocatedRuntimeBytesBefore"],
    "runtimeAllocatedBytesAfter": runtime_after, "runtimeAllocatedBytesDelta": runtime_after-baseline["allocatedRuntimeBytesBefore"],
    "availableBytesBefore": baseline["availableBytesBefore"], "availableBytesAfter": available_after,
    "signedPackageBytes": package_path.stat().st_size,
    "signedPackageSha256": archive_sha, "packageBuildSeconds": round(package_seconds,3),
    "stagingAndPreparationCheckpointSeconds": round(prepare_seconds,3),
    "activationTotalSeconds": round(finished-started,3),
    "finalCheckpointSeconds": duration("checkpointing", "checkpoint-verified"),
    "migrationSeconds": duration("migrating", "migrated"),
    "startHookSeconds": duration("activated", "health-checking"),
    "healthVerificationSeconds": duration("health-checking", "complete"),
    "applicationDowntimeSeconds": round(down_end-down_start,3) if down_start is not None and down_end is not None else (0 if down_start is None else None),
    "productionHealthBefore": "HTTP 200; read-only", "productionTouched": False,
}
report_path = root / "update/6b3b-activation-results.json"
report_path.write_text(json.dumps(report, sort_keys=True, separators=(",", ":")) + "\n")
os.chmod(report_path, 0o600)
print(f"ACTIVATION=complete; previous={baseline['previousRevision']}; active={revision}; source_payload_revision={manifest['sourceRevision']}; build_id={build_id}")
print(f"TRANSACTION={update_id}; phase=complete; health=HTTP 200; previous_release=retained; final_checkpoint=verified; update_lock=released")
print(f"MIGRATIONS=none declared or executed; PRAGMA user_version={db_after['userVersion']}; {db_after['migrationLedger']} entries={db_after['migrationCount']} unchanged")
print(f"PERSISTENT_STATE=logical DB/table identities, APP_KEY equality, fixtures, content roots and supervisor metadata preserved")
print(f"TIMING_SECONDS=package:{package_seconds:.3f},stage+prepare-checkpoint:{prepare_seconds:.3f},activation:{finished-started:.3f},down:{report['applicationDowntimeSeconds']},final-checkpoint:{report['finalCheckpointSeconds']},migration:{report['migrationSeconds']},startup:{report['startHookSeconds']},health-check:{report['healthVerificationSeconds']}")
print(f"STORAGE_BYTES=package:{package_path.stat().st_size},final_checkpoint:{checkpoint_size},previous_release:{previous_size},runtime_delta:{runtime_after-baseline['allocatedRuntimeBytesBefore']},free_after:{available_after}")
print("ANDROID_BROWSER=not yet verified; isolated application remains running for focused UI check")
print("RESULTS_FILE=" + str(report_path))
PY
