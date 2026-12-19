#!/data/data/com.termux/files/usr/bin/bash
# Isolated Android 6B.3C failure and startup-interruption test.
# Leaves the isolated runtime in recovery-required; it never restores it.
set -euo pipefail
DL="$HOME/storage/downloads"
ROOT="$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e"
RUNTIME_ID="6b3a-20261218-a12f-5c7d4e"
OUT="$DL/offgrid-6b3c-failure-rehearsal.txt"
UPDATER_SOURCE="$DL/offgrid_update_prototype_6b3c.py"
UPDATER_SHA="1209ec16c15156f8436f8f84cb9b8f514f63ed9337d85200343ca8b90cf67870"
exec >"$OUT" 2>&1

[[ "$(uname -m)" == "aarch64" && "${PREFIX:-}" == "/data/data/com.termux/files/usr" ]] || { echo "ERROR: native ARM64 Termux required"; exit 10; }
[[ -d "$ROOT" && ! -L "$ROOT" && -f "$ROOT/.offgrid-isolated-test.json" ]] || { echo "ERROR: isolated runtime missing or unsafe"; exit 11; }
[[ -f "$UPDATER_SOURCE" ]] || { echo "ERROR: staged updater missing"; exit 12; }
python3 - "$ROOT" "$RUNTIME_ID" "$DL" "$UPDATER_SOURCE" "$UPDATER_SHA" <<'PY'
import hashlib, json, os, pathlib, re, shutil, sqlite3, subprocess, sys, time, urllib.error, urllib.request

root_arg, runtime_id, downloads_arg, source_arg, expected_updater_sha = sys.argv[1:]
root = pathlib.Path(root_arg).resolve(strict=True)
home = pathlib.Path.home().resolve(strict=True)
downloads = pathlib.Path(downloads_arg).resolve(strict=True)
source = pathlib.Path(source_arg).resolve(strict=True)
assert root == home / "offgrid-update-6b3a-20261218-a12f-5c7d4e"
assert root.parent == home and root.name.startswith("offgrid-update-6b3a-")
assert source.is_relative_to(downloads) and not source.is_symlink()
assert hashlib.sha256(source.read_bytes()).hexdigest() == expected_updater_sha
marker = json.loads((root / ".offgrid-isolated-test.json").read_text())
descriptor_path = root / "offgrid-runtime.json"
descriptor = json.loads(descriptor_path.read_text())
assert marker.get("mode") == "isolated-android-test"
assert marker.get("runtimeId") == descriptor.get("runtimeId") == runtime_id
assert marker.get("canonicalRoot") == descriptor.get("canonicalRoot") == str(root)
assert marker.get("productionTargetingDisabled") is True
assert descriptor.get("productionTargetingDisabled") is True
production = (home / "nomad-m2b").resolve(strict=True)
assert not root.is_relative_to(production) and not production.is_relative_to(root)
assert descriptor.get("revision") == "6b3b-test-a9c10d2"
pointer = root / descriptor["activePointer"]
previous = (root / descriptor["activePointer"]).resolve(strict=True)
expected_previous = root / "releases/6b3b-test-a9c10d2"
assert previous == expected_previous and previous.is_dir()
old_release = root / "releases/85f4c82d27f029b8990f8556a549f9def9fd72f2"
assert old_release.is_dir() and not old_release.is_symlink()
db = (root / descriptor["databasePath"]).resolve(strict=True)
assert db.is_relative_to(root)
key_source = root / descriptor["keyFile"]
assert key_source.is_file() and key_source.stat().st_mode & 0o777 == 0o600
config_files = [root / p for p in descriptor["configFiles"]]
assert all(p.is_file() and p.is_relative_to(root) for p in config_files)
assert all(p.stat().st_mode & 0o777 == 0o600 for p in config_files)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for b in iter(lambda: f.read(1024 * 1024), b""):
            h.update(b)
    return h.hexdigest()

def db_state(path):
    c = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=5)
    integrity = c.execute("PRAGMA integrity_check").fetchone()[0]
    version = int(c.execute("PRAGMA user_version").fetchone()[0])
    ledger = descriptor["migrationTable"]
    tables = {x[0] for x in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    rows = c.execute('SELECT count(*) FROM "' + ledger.replace('"', '""') + '"').fetchone()[0] if ledger in tables else -1
    c.close()
    return integrity, version, rows

def health(url):
    try:
        with urllib.request.urlopen(url, timeout=1) as response:
            return response.status
    except (OSError, urllib.error.URLError, TimeoutError):
        return None

def isolated_processes():
    found = []
    for proc in pathlib.Path("/proc").glob("[0-9]*"):
        try:
            cwd = pathlib.Path(os.readlink(proc / "cwd")).resolve()
            if cwd.is_relative_to(root):
                found.append(proc.name)
        except (OSError, RuntimeError):
            continue
    return found

assert db_state(db)[0] == "ok"
initial_status = subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "status"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
assert health("http://127.0.0.1:18087/api/health") is None
assert initial_status.returncode != 0 and not isolated_processes()
baseline_txid = "26a0ef2f-dd82-4ac8-944d-88ed58f57213"
baseline_tx = json.loads((root / "update/transactions" / (baseline_txid + ".json")).read_text())
assert baseline_tx.get("phase") == "complete" and baseline_tx.get("healthVerified") is True
baseline_cp = root / baseline_tx["finalCheckpoint"]["path"]
baseline_cp_record = json.loads((baseline_cp / "checkpoint.json").read_text())
baseline_cp_db = baseline_cp / "database.sqlite"
assert baseline_cp_db.stat().st_size == baseline_cp_record["databaseBytes"]
assert digest(baseline_cp_db) == baseline_cp_record["databaseSha256"]
assert db_state(baseline_cp_db) == ("ok", baseline_cp_record["schemaVersion"], 33)

updater = root / "update/offgrid_update_prototype_6b3c.py"
if updater.exists():
    assert updater.is_file() and not updater.is_symlink()
    assert hashlib.sha256(updater.read_bytes()).hexdigest() == expected_updater_sha
else:
    shutil.copyfile(source, updater)
    os.chmod(updater, 0o500)
packager = root / "update/package_android_update_test.py"
assert packager.is_file() and not packager.is_symlink()
private_key = root / "update/test-signing/private.pem"
public_key = root / "update/test-signing/public.pem"
assert private_key.is_file() and public_key.is_file()
assert private_key.stat().st_mode & 0o777 == 0o600

def release_fingerprint(release):
    result = {}
    for parent, dirs, names in os.walk(release, followlinks=False):
        base = pathlib.Path(parent)
        dirs[:] = sorted(d for d in dirs if not (base / d).is_symlink())
        for name in sorted(names):
            item = base / name
            rel = item.relative_to(release).as_posix()
            if rel in {"offgrid-build.json", "update-manifest.json"}:
                continue
            if item.is_symlink():
                result[rel] = ("link", os.readlink(item))
            elif item.is_file():
                result[rel] = ("file", digest(item))
    return result

# The active and retained releases should describe the same application
# payload. If not, report filenames only and stop before packaging/activation.
active_fingerprint = release_fingerprint(previous)
old_fingerprint = release_fingerprint(old_release)
differences = sorted(set(active_fingerprint) ^ set(old_fingerprint) |
                     {p for p in active_fingerprint.keys() & old_fingerprint.keys()
                      if active_fingerprint[p] != old_fingerprint[p]})
if differences:
    print("PAYLOAD_DIFFERENCE_COUNT=" + str(len(differences)), flush=True)
    for path in differences[:40]:
        print("PAYLOAD_DIFFERENCE_PATH=" + path, flush=True)
    raise SystemExit("ERROR: retained release payload differs; no package or transaction created")

# Keep output free of secret contents: only compare fingerprints in memory.
before_db_sha = digest(db)
before_configs = {str(p.relative_to(root)): digest(p) for p in config_files}
before_key_sha = digest(key_source)
before_disk = shutil.disk_usage(root).free
prod_health_before = health("http://127.0.0.1:8080/api/health")
prod_db = home / "nomad-m2b/data/nomad.db"
assert prod_db.is_file() and db_state(prod_db)[0] == "ok"
assert prod_health_before == 200

txdir = root / "update/transactions"
transactions_before = {p.stem for p in txdir.glob("*.json")}
archive = root / "update/offgrid-6b3c-interruption-test.tar.gz"
revision = "6b3c-test-interrupted-startup"
build_id = "6b3c-android-failure-rehearsal"
pack = ["python3", str(packager), "--release", str(old_release), "--runtime", str(root),
        "--revision", revision, "--build-id", build_id, "--out", str(archive),
        "--private-key", str(private_key), "--public-key", str(public_key)]
with (root / "update/6b3c-package.log").open("wb") as log:
    result = subprocess.run(pack, stdout=log, stderr=subprocess.STDOUT)
if result.returncode:
    raise SystemExit("ERROR: isolated signed package build failed; see private-runtime package log")
assert archive.is_file() and archive.stat().st_size > 0

def run_updater(args, log_name):
    with (root / "update" / log_name).open("wb") as log:
        result = subprocess.run(["python3", str(updater), *args], stdout=log, stderr=subprocess.STDOUT)
    return result.returncode

common = ["--android-test-only", "--runtime", str(root), "--runtime-id", runtime_id]
prepare_args = ["prepare", *common, "--archive", str(archive), "--trusted-key", str(public_key)]
rc = run_updater([*prepare_args, "--test-interrupt-after", "prepare-after-extraction"], "6b3c-failed-prepare.log")
if rc == 0:
    raise SystemExit("ERROR: injected post-extraction interruption unexpectedly succeeded")
txids_after_prepare = {p.stem for p in txdir.glob("*.json")} - transactions_before
assert len(txids_after_prepare) == 1
prepare_id = next(iter(txids_after_prepare))
prepare_tx = json.loads((txdir / (prepare_id + ".json")).read_text())
assert prepare_tx.get("phase") == "failed-preparation"
assert (root / descriptor["activePointer"]).resolve(strict=True) == expected_previous
assert digest(db) == before_db_sha
assert {str(p.relative_to(root)): digest(p) for p in config_files} == before_configs
assert digest(key_source) == before_key_sha
assert db_state(db)[0] == "ok"

# A second, separately journaled transaction tests stop -> checkpoint -> switch ->
# managed start -> injected interruption -> the corrective managed stop hook.
if run_updater(prepare_args, "6b3c-prepare.log") != 0:
    raise SystemExit("ERROR: isolated normal preparation failed; no activation attempted")
new_txids = {p.stem for p in txdir.glob("*.json")} - transactions_before - {prepare_id}
assert len(new_txids) == 1
update_id = next(iter(new_txids))
txpath = txdir / (update_id + ".json")
tx = json.loads(txpath.read_text())
assert tx.get("phase") == "prepared"
assert tx.get("previousRevision") == descriptor["revision"]
assert tx.get("proposedRevision") == revision
prepared_cp_record = tx.get("checkpoint")
assert prepared_cp_record is not None
prepared_cp = root / prepared_cp_record["path"]
assert prepared_cp.is_dir() and prepared_cp.is_relative_to(root)
prepared_record = json.loads((prepared_cp / "checkpoint.json").read_text())
prepared_db = prepared_cp / "database.sqlite"
assert prepared_db.stat().st_size == prepared_record["databaseBytes"]
assert digest(prepared_db) == prepared_record["databaseSha256"]
assert db_state(prepared_db) == ("ok", prepared_record["schemaVersion"], 33)
for entry in prepared_record["configFiles"]:
    saved = prepared_cp / "config" / entry["path"]
    assert saved.is_file() and digest(saved) == entry["sha256"]

activate = ["activate", *common, "--update-id", update_id, "--confirm", "ACTIVATE " + update_id,
           "--test-interrupt-after", "activate-after-start"]
rc = run_updater(activate, "6b3c-interrupted-startup.log")
if rc == 0:
    raise SystemExit("ERROR: injected post-start interruption unexpectedly completed")
tx = json.loads(txpath.read_text())
descriptor_after = json.loads(descriptor_path.read_text())
active_after = pointer.resolve(strict=True)
assert tx.get("phase") == "recovery-required"
assert tx.get("serviceStoppedAfterFailure") is True
assert tx.get("activatedPointer") == str(active_after.relative_to(root))
assert tx.get("previousPointer") == "releases/6b3b-test-a9c10d2"
assert active_after == root / "releases" / revision
assert descriptor_after.get("revision") == "6b3b-test-a9c10d2"
assert db_state(db)[0] == "ok" and db_state(db)[1] == 0 and db_state(db)[2] == 33
assert digest(db) == before_db_sha
assert {str(p.relative_to(root)): digest(p) for p in config_files} == before_configs
assert digest(key_source) == before_key_sha
assert health("http://127.0.0.1:18087/api/health") is None
stop = subprocess.run(["bash", str(root / "supervisor/nomad_termux.sh"), "status"],
                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
assert stop.returncode != 0 and not isolated_processes()
assert old_release.is_dir() and active_after.is_dir()
final_cp_record = tx.get("finalCheckpoint")
assert final_cp_record is not None
final_cp = root / final_cp_record["path"]
final_record = json.loads((final_cp / "checkpoint.json").read_text())
final_db = final_cp / "database.sqlite"
assert final_db.stat().st_size == final_record["databaseBytes"]
assert digest(final_db) == final_record["databaseSha256"]
assert db_state(final_db) == ("ok", final_record["schemaVersion"], 33)
for entry in final_record["configFiles"]:
    saved = final_cp / "config" / entry["path"]
    assert saved.is_file() and digest(saved) == entry["sha256"]

# Read-only production post-check; no production service command is invoked.
assert db_state(prod_db)[0] == "ok" and health("http://127.0.0.1:8080/api/health") == 200
after_disk = shutil.disk_usage(root).free
print("RESULT=PASS; physical Termux failure/interruption tests completed")
print("TARGET_ROOT=" + str(root))
print("RUNTIME_ID=" + runtime_id)
print("PREPARE_FAILURE=failed-preparation; active release, database, config and key source unchanged")
print("ACTIVATION_INTERRUPTION=recovery-required; injected after managed start")
print("MANAGED_STOP_CORRECTION=" + str(tx.get("serviceStoppedAfterFailure")))
print("ISOLATED_HEALTH_AFTER=unavailable; supervisor_status=stopped")
print("ACTIVE_POINTER_NOW=" + str(active_after.relative_to(root)))
print("PREVIOUS_RELEASE=" + tx["previousPointer"] + "; present=True")
print("TRANSACTION_ID=" + update_id)
print("PREPARE_FAILURE_TRANSACTION_ID=" + prepare_id)
print("PAIRED_FINAL_CHECKPOINT=" + final_record["database"] + "; hash/size/schema/integrity/config verified")
print("DATABASE_AND_CONFIG_MATCH_PRETEST=True; secret values withheld")
print("PRODUCTION_HEALTH_HTTP=200; PRODUCTION_DB_INTEGRITY=ok; read-only")
print("MOTO_FREE_BYTES_BEFORE=" + str(before_disk))
print("MOTO_FREE_BYTES_AFTER=" + str(after_disk))
print("PACKAGE_BYTES=" + str(archive.stat().st_size))
print("RESTORE_NOT_PERFORMED=True")
print("RESTORATION_TARGET=isolated only; " + str(root))
print("RESTORATION_COMMAND=python3 " + str(updater) + " recover --android-test-only --runtime " + str(root) +
      " --runtime-id " + runtime_id + " --update-id " + update_id + " --confirm-restore 'RESTORE " + update_id + "'")
PY
