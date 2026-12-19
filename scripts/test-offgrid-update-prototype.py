#!/usr/bin/env python3
"""Disposable integration tests for install/offgrid_update_prototype.py."""
from __future__ import annotations

import hashlib
import fcntl
import json
import os
from pathlib import Path
import shutil
import signal
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request
import uuid


REPO = Path(__file__).resolve().parents[1]
UPDATER = REPO / "install/offgrid_update_prototype.py"
TMP = Path(tempfile.mkdtemp(prefix="offgrid-6b2-test-"))
os.chmod(TMP, 0o700)
KEY = TMP / "fixture-ed25519-private.pem"
PUB = TMP / "fixture-ed25519-public.pem"
OPENSSL = os.environ.get("OFFGRID_OPENSSL", shutil.which("openssl") or "openssl")
BROWSER_AUTHORIZATION_ID = "a" * 32
BROWSER_SESSION_HASH = "b" * 64
passed = 0
CREATED_RUNTIMES: list[Path] = []


def run(args: list[str], expected: int = 0, lock_fd: int | None = None) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run([sys.executable, str(UPDATER), *args], text=True, capture_output=True, pass_fds=(() if lock_fd is None else (lock_fd,)))
    if (proc.returncode == 0) != (expected == 0):
        raise AssertionError(f"command status {proc.returncode}, expected {expected}\nstdout={proc.stdout}\nstderr={proc.stderr}")
    return proc


def check(name: str, fn) -> None:
    global passed
    fn()
    passed += 1
    print(f"PASS {name}")


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def canonical(obj) -> bytes:
    return (json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n").encode()


def sign(manifest_bytes: bytes, output: Path) -> Path:
    raw = TMP / f"manifest-{uuid.uuid4()}.json"
    sig = TMP / f"signature-{uuid.uuid4()}.bin"
    raw.write_bytes(manifest_bytes)
    subprocess.run([OPENSSL, "pkeyutl", "-sign", "-inkey", str(KEY), "-rawin", "-in", str(raw), "-out", str(sig)], check=True, capture_output=True)
    return sig


def make_package(runtime: Path, revision: str = "new-release", install_type: str | None = None,
                 platform: str = "android", node_abi: int = 137, required_bytes: int | None = None,
                 bad_health: bool = False, bad_signature: bool = False,
                 native_modules: list[str] | None = None, unsafe_member: bool = False,
                 symlink_target: str | None = None, migration_failure: bool = False) -> Path:
    descriptor = json.loads((runtime / "offgrid-runtime.json").read_text())
    build = TMP / f"build-{uuid.uuid4()}"
    release = build / "payload"
    (release / "build").mkdir(parents=True)
    (release / "build/server.txt").write_text(f"release={revision}\n")
    (release / "health_server.py").write_text(
        "import http.server,sys\n"
        "class H(http.server.BaseHTTPRequestHandler):\n"
        " def do_GET(self):\n"
        "  self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{\\\"status\\\":\\\"ok\\\"}')\n"
        " def log_message(self,*a): pass\n"
        "http.server.HTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()\n")
    if bad_health:
        (release / "fail-health").write_text("intentional disposable test fault\n")
    migration = release / "migrations/002.sql"
    migration.parent.mkdir()
    migration.write_text(
        "BEGIN IMMEDIATE;\n"
        "CREATE TABLE IF NOT EXISTS update_fixture_marker (value TEXT NOT NULL);\n"
        "INSERT INTO update_fixture_marker(value) VALUES ('migration-002');\n"
        + ("THIS IS AN INVALID MIGRATION STATEMENT;\n" if migration_failure else "")
        + "INSERT INTO schema_migrations(id) VALUES ('002-add-marker');\n"
        "PRAGMA user_version=2;\nCOMMIT;\n")
    file_entries = []
    symlink_entries = []
    for path in sorted(p for p in release.rglob("*") if p.is_file()):
        file_entries.append({"path": path.relative_to(release).as_posix(), "size": path.stat().st_size, "sha256": digest(path)})
    with tarfile.open(build / "payload.tar.gz", "w:gz") as tar:
        for path in sorted(p for p in release.rglob("*") if p.is_file()):
            tar.add(path, arcname=path.relative_to(release).as_posix(), recursive=False)
        if unsafe_member:
            content = b"must not escape stage"
            info = tarfile.TarInfo("../escape-fixture.txt")
            info.size = len(content)
            import io
            tar.addfile(info, io.BytesIO(content))
            file_entries.append({"path": "../escape-fixture.txt", "size": len(content), "sha256": hashlib.sha256(content).hexdigest()})
    payload = build / "payload.tar.gz"
    if symlink_target is not None:
        (release / "bin").mkdir(parents=True, exist_ok=True)
        os.symlink(symlink_target, release / "bin/server-link")
        symlink_entries.append({"path": "bin/server-link", "target": symlink_target})
    with tarfile.open(payload, "w:gz") as tar:
        for path in sorted(release.rglob("*")):
            if path.is_file() or path.is_symlink():
                tar.add(path, arcname=path.relative_to(release).as_posix(), recursive=False)
    # Re-sign package bytes after the optional symlink is incorporated.
    # The regular-file inventory intentionally excludes symlink targets.
    requirements = {"platform": platform, "architecture": "arm64", "nodeMajor": 24, "nodeAbi": node_abi}
    manifest = {
        "format": 1, "version": "6b2-test", "revision": revision, "sourceRevision": "test-source-revision",
        "platform": platform, "architecture": "arm64", "nodeMajor": 24, "nodeAbi": node_abi,
        "packageFormat": 1, "requiredRuntime": requirements,
        "supportedFrom": [{"installType": install_type or descriptor["installType"], "revision": descriptor["revision"]}],
        "database": {"schemaFrom": 1, "schemaTo": 2, "migrations": [{"id": "002-add-marker", "from": 1, "to": 2, "path": "migrations/002.sql"}]},
        "package": {"format": 1, "sha256": digest(payload), "bytes": payload.stat().st_size, "files": file_entries,
                    "symlinks": symlink_entries},
        "storage": {"requiredBytes": required_bytes if required_bytes is not None else payload.stat().st_size + 1024 * 1024,
                    "safetyMarginBytes": 512 * 1024},
        "nativeModules": native_modules or [], "optionalServices": {"kolibri": "preserve", "llama": "preserve"},
        "releaseProvenance": {"kind": "disposable-test-signature", "keyId": "test-only"},
    }
    manifest_bytes = canonical(manifest)
    sig = sign(manifest_bytes, build / "signature.bin")
    if bad_signature:
        signature_bytes = bytearray(sig.read_bytes())
        signature_bytes[0] ^= 1
        sig.write_bytes(signature_bytes)
    archive = build / "update.tar.gz"
    with tarfile.open(archive, "w:gz") as outer:
        for name, path in (("manifest.json", None), ("manifest.sig", sig), ("payload.tar.gz", payload)):
            if path is None:
                tmp = build / "manifest.json"
                tmp.write_bytes(manifest_bytes)
                path = tmp
            outer.add(path, arcname=name, recursive=False)
    shutil.rmtree(build / "payload")
    return archive


def create_runtime(install_type: str, port: int, key_present: bool = True, bad_health: bool = False) -> Path:
    root = TMP / f"runtime-{install_type}-{uuid.uuid4()}"
    root.mkdir(mode=0o700)
    for rel in ("config", "data", "run", "logs", "update", "services/kolibri", "authorized-content", "redis", "hooks", "source", "releases"):
        (root / rel).mkdir(parents=True, exist_ok=True)
    key = "fixture-only-not-a-production-secret-value-32chars" if key_present else ""
    env = f"export NODE_ENV='production'\nexport APP_KEY='{key}'\nexport PORT='{port}'\n"
    (root / "config/runtime.env").write_text(env)
    os.chmod(root / "config/runtime.env", 0o600)
    db = sqlite3.connect(root / "data/nomad.db")
    db.execute("CREATE TABLE schema_migrations (id TEXT PRIMARY KEY)")
    db.execute("INSERT INTO schema_migrations(id) VALUES ('001-init')")
    db.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT)")
    db.execute("INSERT INTO notes(body) VALUES ('fixture user content')")
    db.execute("PRAGMA user_version=1")
    db.commit()
    db.close()
    (root / "services/kolibri/service.json").write_text('{"fixture":"preserve"}\n')
    (root / "authorized-content/do-not-change.txt").write_text("synthetic content fixture\n")
    (root / "redis/appendonly.aof").write_text("fixture redis data\n")
    (root / "run/port").write_text(str(port))
    old = root / ("source/old-source" if install_type == "source" else "releases/old-prebuilt")
    old.mkdir(parents=True)
    (old / "health_server.py").write_text(
        "import http.server,sys\nclass H(http.server.BaseHTTPRequestHandler):\n def do_GET(self):\n  self.send_response(200);self.end_headers();self.wfile.write(b'old-ok')\n def log_message(self,*a):pass\nhttp.server.HTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()\n")
    pointer = "source/active" if install_type == "source" else "current"
    os.symlink(os.path.relpath(old, (root / pointer).parent), root / pointer)
    descriptor = {"format": 1, "fixtureOnly": True, "installType": install_type,
                  "revision": "old-source" if install_type == "source" else "old-prebuilt",
                  "activePointer": pointer, "configPath": "config/runtime.env", "databasePath": "data/nomad.db",
                  "keyFile": "config/runtime.env", "configFiles": ["config/runtime.env"],
                  "migrationTable": "schema_migrations", "schemaVersion": 1,
                  "platform": "android", "architecture": "arm64", "nodeMajor": 24, "nodeAbi": 137,
                  "hooks": {"stop": "hooks/stop.py", "start": "hooks/start.py", "health": "hooks/health.py"},
                  "syntheticHealthFailure": bad_health}
    (root / "offgrid-runtime.json").write_text(json.dumps(descriptor, sort_keys=True) + "\n")
    start = root / "hooks/start.py"
    start.write_text("#!/usr/bin/env python3\nimport json,subprocess,sys\nfrom pathlib import Path\nr=Path(__file__).resolve().parents[1]\nd=json.loads((r/'offgrid-runtime.json').read_text())\ntarget=(r/d['activePointer']).resolve()\npidfile=r/'run/server.pid'\nif pidfile.exists():\n try:\n  import os;os.kill(int(pidfile.read_text()),0);raise SystemExit(0)\n except ProcessLookupError:pidfile.unlink()\np=subprocess.Popen([sys.executable,str(target/'health_server.py'),(r/'run/port').read_text()],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)\npidfile.write_text(str(p.pid))\n")
    stop = root / "hooks/stop.py"
    stop.write_text("#!/usr/bin/env python3\nimport os,signal,time\nfrom pathlib import Path\nr=Path(__file__).resolve().parents[1]; f=r/'run/server.pid'\nif f.exists():\n try:\n  pid=int(f.read_text());os.kill(pid,signal.SIGTERM)\n  deadline=time.time()+3\n  while time.time()<deadline:\n   try:os.kill(pid,0)\n   except ProcessLookupError:break\n   time.sleep(.05)\n except ProcessLookupError:pass\n f.unlink()\n")
    health = root / "hooks/health.py"
    health.write_text("#!/usr/bin/env python3\nimport json,sys,urllib.request\nfrom pathlib import Path\nr=Path(__file__).resolve().parents[1];d=json.loads((r/'offgrid-runtime.json').read_text());target=(r/d['activePointer']).resolve()\nif (target/'fail-health').exists():sys.exit(1)\np=(r/'run/port').read_text()\nwith urllib.request.urlopen('http://127.0.0.1:'+p+'/api/health',timeout=2) as response:\n sys.exit(0 if response.status==200 else 1)\n")
    for hook in (start, stop, health):
        os.chmod(hook, 0o700)
    CREATED_RUNTIMES.append(root)
    return root


def cli(root: Path, archive: Path, *extra: str, expected: int = 0, lock_fd: int | None = None):
    return run(["prepare", "--runtime", str(root), "--archive", str(archive), "--trusted-key", str(PUB),
                "--authorization-id", BROWSER_AUTHORIZATION_ID, "--authorization-session-hash", BROWSER_SESSION_HASH,
                "--fixture-only", *extra], expected, lock_fd)


def health(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1) as response:
            return response.status == 200
    except Exception:
        return False


def wait_health(port: int, wanted: bool, timeout: float = 5):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if health(port) == wanted:
            return
        time.sleep(0.05)
    raise AssertionError(f"health on {port} did not become {wanted}")


def stop_fixture_runtime(root: Path) -> None:
    """Stop the fixture normally; signal only its own process if health remains."""
    pidfile = root / "run/server.pid"
    pid = int(pidfile.read_text()) if pidfile.is_file() and pidfile.read_text().strip().isdigit() else None
    port = int((root / "run/port").read_text())
    stop = root / "hooks/stop.py"
    if stop.is_file():
        subprocess.run([str(stop)], cwd=root, check=False, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=5)
    if not health(port):
        return
    if pid is None:
        raise AssertionError(f"fixture health remained on {port} without its recorded PID")
    owner = subprocess.run(["lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn"],
                           text=True, capture_output=True, check=False)
    if owner.returncode != 0 or f"n{root.resolve()}" not in owner.stdout.splitlines():
        raise AssertionError(f"refusing to signal PID {pid}; its working directory is not the fixture root")
    os.kill(pid, signal.SIGTERM)
    deadline = time.time() + 3
    while time.time() < deadline and health(port):
        time.sleep(0.05)
    if health(port):
        owner = subprocess.run(["lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn"],
                               text=True, capture_output=True, check=False)
        if owner.returncode != 0 or f"n{root.resolve()}" not in owner.stdout.splitlines():
            raise AssertionError(f"refusing forced stop of PID {pid}; fixture ownership could not be reconfirmed")
        os.kill(pid, signal.SIGKILL)
        wait_health(port, False, timeout=3)


def main() -> int:
    global OPENSSL
    candidates = [OPENSSL, "/opt/homebrew/opt/openssl@3/bin/openssl"]
    for candidate in candidates:
        probe = subprocess.run([candidate, "genpkey", "-algorithm", "ED25519", "-out", str(KEY)], capture_output=True)
        if probe.returncode == 0:
            os.environ["OFFGRID_OPENSSL"] = candidate
            OPENSSL = candidate
            break
        KEY.unlink(missing_ok=True)
    else:
        raise RuntimeError("An OpenSSL build with Ed25519 support is required for this focused test.")
    subprocess.run([OPENSSL, "pkey", "-in", str(KEY), "-pubout", "-out", str(PUB)], check=True, capture_output=True)
    os.chmod(KEY, 0o600)

    source = create_runtime("source", 18891)
    prebuilt = create_runtime("prebuilt", 18892)
    source_old_pointer = (source / "source/active").resolve()
    before_content = digest(source / "authorized-content/do-not-change.txt")
    before_service = digest(source / "services/kolibri/service.json")
    before_redis = digest(source / "redis/appendonly.aof")
    before_key = digest(source / "config/runtime.env")
    # Start the synthetic source-based application before preparation.
    subprocess.run([str(source / "hooks/start.py")], cwd=source, check=True)
    wait_health(18891, True)

    valid = make_package(source, install_type="source")
    check("signed source fixture package prepares without stopping service or changing DB", lambda: _prepare_preserves(source, valid, before_content, 18891))
    tx = next((source / "update/transactions").glob("*.json"))
    update_id = tx.stem
    check("explicit activation migrates fixture, verifies health, and retains old source release", lambda: _activate_success(source, update_id, 18891, source_old_pointer))
    check("service metadata, authorized content, Redis fixture, and effective key remain unchanged", lambda: _assert_preserved(source, before_content, before_service, before_redis, before_key))

    prebuilt_pkg = make_package(prebuilt, install_type="prebuilt")
    check("prebuilt fixture path prepares and activates", lambda: _prebuilt_success(prebuilt, prebuilt_pkg, 18892))

    check("bad signature rejected before staging", lambda: _reject_package(source, make_package(source, revision="bad-signature", bad_signature=True)))
    check("unsupported architecture rejected", lambda: _reject_package(source, make_package(source, revision="unsupported-arch", platform="linux")))
    check("incompatible Node ABI rejected", lambda: _reject_package(source, make_package(source, revision="wrong-abi", node_abi=999)))
    check("unavailable native dependency rejected", lambda: _reject_package(source, make_package(source, revision="missing-native", native_modules=["offgrid-fixture-native-missing"])))
    check("tampered payload rejected by signed digest", lambda: _reject_tampered(source, make_package(source, revision="tampered")))
    check("traversal member rejected before extraction", lambda: _reject_package(source, make_package(source, revision="unsafe-member", unsafe_member=True)))
    check("traversal release identifier rejected", lambda: _reject_package(source, make_package(source, revision="../outside-release")))
    check("missing APP_KEY rejected without generating a replacement", _missing_key_rejected)
    check("insufficient space rejected before staging", _insufficient_space_rejected)
    check("concurrent update lock prevents a second transaction", _concurrent_rejected)
    check("explicit fixture targeting rejects non-temporary runtime", _unsafe_target_rejected)
    check("cancellation before activation preserves running app and transaction evidence", _cancel_before_activation)
    check("post-migration health failure requires explicit paired recovery", _failure_then_recover)
    check("interrupted extraction and checkpoint preparation remain inactive and are journaled", _prepare_interruptions)
    check("migration SQL failure preserves old release and paired checkpoint without automatic restore", _migration_failure_requires_review)
    check("activation interruptions retain transaction phase, old release, checkpoint, and lock safety", _activation_interruptions)
    check("incompatible live schema is rejected before transaction or staging", _incompatible_live_schema_rejected)
    check("internal relative symlink is validated and staged", lambda: _safe_symlink_prepares(source))
    check("symlink traversal is rejected before staging", lambda: _unsafe_symlink_rejected(source))

    # Stop the remaining successful source and prebuilt fixture services.
    for root in (source, prebuilt):
        stop_fixture_runtime(root)
    wait_health(18891, False)
    wait_health(18892, False)
    wait_health(18897, False)
    print("PASS all newly created fixture services stopped")
    global passed
    passed += 1
    print(f"Focused isolated updater checks passed: {passed}/{passed}.")
    return 0


def _prepare_preserves(root: Path, archive: Path, content_hash: str, port: int) -> None:
    live = sqlite3.connect(root / "data/nomad.db")
    live.execute("PRAGMA journal_mode=WAL")
    live.execute("INSERT INTO notes(body) VALUES ('WAL checkpoint sentinel')")
    live.commit()
    assert (root / "data/nomad.db-wal").exists()
    db_hash = digest(root / "data/nomad.db")
    cli(root, archive)
    tx = json.loads(next((root / "update/transactions").glob("*.json")).read_text())
    assert tx["phase"] == "prepared"
    assert tx["browserAuthorization"] == {"grantId": BROWSER_AUTHORIZATION_ID, "sessionHash": BROWSER_SESSION_HASH}
    assert tx["checkpoint"]["schemaVersion"] == 1
    checkpoint = root / tx["checkpoint"]["path"] / "database.sqlite"
    snapshot = sqlite3.connect(f"file:{checkpoint}?mode=ro", uri=True)
    assert snapshot.execute("SELECT body FROM notes WHERE body='WAL checkpoint sentinel'").fetchone()[0] == "WAL checkpoint sentinel"
    snapshot.close()
    assert (root / "update/transactions" / tx["updateId"] / "preparation-checkpoint/config/config/runtime.env").stat().st_mode & 0o777 == 0o600
    assert (root / "update/transactions" / f"{tx['updateId']}.json").stat().st_mode & 0o777 == 0o600
    assert digest(root / "data/nomad.db") == db_hash
    assert digest(root / "authorized-content/do-not-change.txt") == content_hash
    assert health(port)
    live.close()


def _activate_success(root: Path, update_id: str, port: int, old_pointer: Path) -> None:
    run(["activate", "--runtime", str(root), "--update-id", update_id, "--confirm", f"ACTIVATE {update_id}",
         "--authorization-id", BROWSER_AUTHORIZATION_ID, "--authorization-session-hash", BROWSER_SESSION_HASH, "--fixture-only"])
    wait_health(port, True)
    tx = json.loads((root / f"update/transactions/{update_id}.json").read_text())
    assert tx["phase"] == "complete" and tx["healthVerified"] is True
    assert tx["activationAuthorization"] == {"grantId": BROWSER_AUTHORIZATION_ID, "sessionHash": BROWSER_SESSION_HASH}
    db = sqlite3.connect(root / "data/nomad.db")
    assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    assert db.execute("PRAGMA user_version").fetchone()[0] == 2
    assert db.execute("SELECT body FROM notes").fetchone()[0] == "fixture user content"
    assert db.execute("SELECT body FROM notes WHERE body='WAL checkpoint sentinel'").fetchone()[0] == "WAL checkpoint sentinel"
    assert db.execute("SELECT value FROM update_fixture_marker").fetchone()[0] == "migration-002"
    db.close()
    assert old_pointer.is_dir()
    assert (root / "releases/new-release/build/server.txt").is_file()


def _assert_preserved(root: Path, content: str, service: str, redis: str, key: str) -> None:
    assert digest(root / "authorized-content/do-not-change.txt") == content
    assert digest(root / "services/kolibri/service.json") == service
    assert digest(root / "redis/appendonly.aof") == redis
    assert digest(root / "config/runtime.env") == key


def _prebuilt_success(root: Path, archive: Path, port: int) -> None:
    cli(root, archive)
    update_id = json.loads(next((root / "update/transactions").glob("*.json")).read_text())["updateId"]
    run(["activate", "--runtime", str(root), "--update-id", update_id, "--confirm", f"ACTIVATE {update_id}", "--fixture-only"])
    wait_health(port, True)
    assert json.loads((root / f"update/transactions/{update_id}.json").read_text())["phase"] == "complete"


def _reject_package(root: Path, archive: Path) -> None:
    before = set((root / "update/transactions").glob("*.json"))
    cli(root, archive, expected=2)
    added = set((root / "update/transactions").glob("*.json")) - before
    assert all(json.loads(path.read_text()).get("phase") == "failed-preparation" for path in added)


def _safe_symlink_prepares(root: Path) -> None:
    clean = create_runtime("source", 18898)
    archive = make_package(clean, revision=f"symlink-{uuid.uuid4().hex[:8]}", symlink_target="../build/server.txt")
    cli(clean, archive)
    tx = json.loads(sorted((clean / "update/transactions").glob("*.json"), key=lambda p: p.stat().st_mtime)[-1].read_text())
    link = clean / tx["stagePath"] / "bin/server-link"
    assert link.is_symlink() and link.read_text().startswith("release=")


def _unsafe_symlink_rejected(root: Path) -> None:
    clean = create_runtime("source", 18899)
    archive = make_package(clean, revision=f"badlink-{uuid.uuid4().hex[:8]}", symlink_target="../../outside")
    _reject_package(clean, archive)


def _reject_tampered(root: Path, archive: Path) -> None:
    damaged = archive.parent / f"damaged-{uuid.uuid4()}.tar.gz"
    temp = archive.parent / f"damaged-payload-{uuid.uuid4()}.tar.gz"
    with tarfile.open(archive, "r:gz") as src:
        items = {m.name: src.extractfile(m).read() for m in src.getmembers()}
    payload = bytearray(items["payload.tar.gz"])
    payload[-8] ^= 1
    items["payload.tar.gz"] = bytes(payload)
    with tarfile.open(damaged, "w:gz") as out:
        for name, data in items.items():
            path = temp.parent / f"{uuid.uuid4()}.tmp"
            path.write_bytes(data)
            out.add(path, arcname=name)
            path.unlink()
    _reject_package(root, damaged)


def _missing_key_rejected() -> None:
    root = create_runtime("source", 18893, key_present=False)
    archive = make_package(root, install_type="source")
    cli(root, archive, expected=2)
    assert list((root / "update/transactions").glob("*.json")) == []


def _insufficient_space_rejected() -> None:
    root = create_runtime("source", 18894)
    huge = shutil.disk_usage(root).free + 10**9
    archive = make_package(root, install_type="source", required_bytes=huge)
    cli(root, archive, expected=2)
    assert list((root / "update/transactions").glob("*.json")) == []


def _concurrent_rejected() -> None:
    root = create_runtime("source", 18895)
    archive = make_package(root, install_type="source")
    lock_path = root / "update/update.lock"
    lock_path.touch(mode=0o600)
    import fcntl
    with lock_path.open("r+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        cli(root, archive, expected=2)


def _unsafe_target_rejected() -> None:
    result = run(["status", "--runtime", str(Path.home()), "--fixture-only"], expected=2)
    assert "temporary directory" in result.stderr


def _cancel_before_activation() -> None:
    root = create_runtime("source", 18896)
    subprocess.run([str(root / "hooks/start.py")], cwd=root, check=True)
    wait_health(18896, True)
    archive = make_package(root, install_type="source")
    cli(root, archive)
    tx = json.loads(next((root / "update/transactions").glob("*.json")).read_text())
    run(["cancel", "--runtime", str(root), "--update-id", tx["updateId"], "--confirm-cancel", f"CANCEL {tx['updateId']}", "--fixture-only"])
    assert health(18896)
    assert (root / tx["stagePath"]).is_dir()
    assert json.loads((root / f"update/transactions/{tx['updateId']}.json").read_text())["phase"] == "cancelled"
    subprocess.run([str(root / "hooks/stop.py")], cwd=root, check=True)


def _failure_then_recover() -> None:
    root = create_runtime("prebuilt", 18897)
    original_key = digest(root / "config/runtime.env")
    subprocess.run([str(root / "hooks/start.py")], cwd=root, check=True)
    wait_health(18897, True)
    archive = make_package(root, revision="failed-health-release", install_type="prebuilt", bad_health=True)
    cli(root, archive)
    tx = json.loads(next((root / "update/transactions").glob("*.json")).read_text())
    run(["activate", "--runtime", str(root), "--update-id", tx["updateId"], "--confirm", f"ACTIVATE {tx['updateId']}", "--fixture-only"], expected=2)
    tx = json.loads((root / f"update/transactions/{tx['updateId']}.json").read_text())
    assert tx["phase"] == "recovery-required" and tx["migrationStarted"] is True
    run(["recover", "--runtime", str(root), "--update-id", tx["updateId"], "--confirm-restore", f"RESTORE {tx['updateId']}", "--fixture-only"])
    wait_health(18897, True)
    assert (root / "current").resolve().name == "old-prebuilt"
    db = sqlite3.connect(root / "data/nomad.db")
    assert db.execute("PRAGMA user_version").fetchone()[0] == 1
    assert db.execute("SELECT body FROM notes").fetchone()[0] == "fixture user content"
    assert db.execute("SELECT name FROM sqlite_master WHERE name='update_fixture_marker'").fetchone() is None
    db.close()
    assert digest(root / "config/runtime.env") == original_key
    assert json.loads((root / f"update/transactions/{tx['updateId']}.json").read_text())["phase"] == "recovered"
    subprocess.run([str(root / "hooks/stop.py")], cwd=root, check=True)


def _prepare_interruptions() -> None:
    for port, point in ((18901, "prepare-after-extraction"),
                        (18902, "prepare-before-checkpoint"),
                        (18903, "prepare-after-checkpoint")):
        root = create_runtime("source", port)
        before_pointer = (root / "source/active").resolve()
        before_db = digest(root / "data/nomad.db")
        before_config = digest(root / "config/runtime.env")
        archive = make_package(root, revision=f"interrupted-{point}")
        cli(root, archive, "--test-interrupt-after", point, expected=2)
        transactions = list((root / "update/transactions").glob("*.json"))
        assert len(transactions) == 1
        tx = json.loads(transactions[0].read_text())
        assert tx["phase"] == "failed-preparation"
        assert (root / "source/active").resolve() == before_pointer
        assert digest(root / "data/nomad.db") == before_db
        assert digest(root / "config/runtime.env") == before_config
        assert not (root / "releases" / f"interrupted-{point}").exists()
        assert (root / tx["stagePath"]).exists()
        if point == "prepare-after-checkpoint":
            prep = root / "update/transactions" / tx["updateId"] / "preparation-checkpoint"
            db = sqlite3.connect(f"file:{prep / 'database.sqlite'}?mode=ro", uri=True)
            assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
            db.close()


def _migration_failure_requires_review() -> None:
    root = create_runtime("source", 18904)
    previous = (root / "source/active").resolve()
    before_config = digest(root / "config/runtime.env")
    before_content = digest(root / "authorized-content/do-not-change.txt")
    archive = make_package(root, revision="migration-failure", migration_failure=True)
    cli(root, archive)
    tx = json.loads(next((root / "update/transactions").glob("*.json")).read_text())
    result = run(["activate", "--runtime", str(root), "--update-id", tx["updateId"],
                  "--confirm", f"ACTIVATE {tx['updateId']}", "--fixture-only"], expected=2)
    tx = json.loads((root / f"update/transactions/{tx['updateId']}.json").read_text())
    assert tx["phase"] == "recovery-required" and tx["migrationStarted"] is True
    assert "migration" in result.stderr.lower() or "syntax" in result.stderr.lower()
    assert (root / "source/active").resolve() == previous
    db = sqlite3.connect(root / "data/nomad.db")
    assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    assert db.execute("PRAGMA user_version").fetchone()[0] == 1
    assert db.execute("SELECT id FROM schema_migrations ORDER BY id").fetchall() == [("001-init",)]
    assert db.execute("SELECT name FROM sqlite_master WHERE name='update_fixture_marker'").fetchone() is None
    db.close()
    checkpoint = root / tx["finalCheckpoint"]["path"] / "database.sqlite"
    db = sqlite3.connect(f"file:{checkpoint}?mode=ro", uri=True)
    assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    db.close()
    assert digest(root / "config/runtime.env") == before_config
    assert digest(root / "authorized-content/do-not-change.txt") == before_content
    assert previous.is_dir()
    # A nonterminal recovery-required journal blocks a new prepare attempt.
    cli(root, archive, expected=2)


def _activation_interruptions() -> None:
    for port, point in ((18905, "activate-after-stop"),
                        (18906, "activate-after-switch"),
                        (18907, "activate-after-start")):
        root = create_runtime("source", port)
        previous = (root / "source/active").resolve()
        before_config = digest(root / "config/runtime.env")
        archive = make_package(root, revision=f"interrupt-{point}")
        cli(root, archive)
        tx = json.loads(next((root / "update/transactions").glob("*.json")).read_text())
        run(["activate", "--runtime", str(root), "--update-id", tx["updateId"],
             "--confirm", f"ACTIVATE {tx['updateId']}", "--fixture-only",
             "--test-interrupt-after", point], expected=2)
        tx = json.loads((root / f"update/transactions/{tx['updateId']}.json").read_text())
        assert tx["phase"] == "recovery-required"
        assert previous.is_dir()
        checkpoint_record = tx.get("finalCheckpoint") or tx["checkpoint"]
        checkpoint = root / checkpoint_record["path"] / "database.sqlite"
        db = sqlite3.connect(f"file:{checkpoint}?mode=ro", uri=True)
        assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert db.execute("PRAGMA user_version").fetchone()[0] == 1
        db.close()
        assert digest(root / "config/runtime.env") == before_config
        assert (root / "update/update.lock").exists()
        # A nonterminal transaction must prevent another attempt, regardless of whether
        # activation left the old or new pointer selected.
        cli(root, archive, expected=2)
        with (root / "update/update.lock").open("r+") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            fcntl.flock(lock, fcntl.LOCK_UN)
        if point == "activate-after-stop":
            assert (root / "source/active").resolve() == previous
            assert not health(port)
            assert tx.get("migrationStarted") is not True
        else:
            assert (root / "source/active").resolve().name == tx["proposedRevision"]
            assert tx["migrationStarted"] is True
            db = sqlite3.connect(root / "data/nomad.db")
            assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
            assert db.execute("PRAGMA user_version").fetchone()[0] == 2
            db.close()
        if point == "activate-after-start":
            assert not health(port)
            assert tx.get("serviceStoppedAfterFailure") is True
        elif health(port):
            subprocess.run([str(root / "hooks/stop.py")], cwd=root, check=True)


def _incompatible_live_schema_rejected() -> None:
    root = create_runtime("source", 18908)
    db = sqlite3.connect(root / "data/nomad.db")
    db.execute("PRAGMA user_version=9")
    db.commit()
    db.close()
    archive = make_package(root, revision="incompatible-db")
    result = cli(root, archive, expected=2)
    assert "schema" in result.stderr.lower()
    assert list((root / "update/transactions").glob("*.json")) == []
    assert (root / "source/active").resolve().name == "old-source"


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    finally:
        # A failed assertion must not orphan any fixture process under TMP.
        for runtime in reversed(CREATED_RUNTIMES):
            try:
                stop_fixture_runtime(runtime)
            except (OSError, subprocess.SubprocessError, AssertionError, ValueError):
                pass
        shutil.rmtree(TMP, ignore_errors=True)
