#!/usr/bin/env python3
"""Authorized v1 managed upgrade rehearsal. Writes only a new, marked synthetic runtime."""
import hashlib
import importlib
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import urllib.parse
import re

SHA = "075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c"
SOURCE = "39032f83a24bffdc21ccaec3dfd79b0011860a84"
TARGET = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
TOOLREV = "c24d99674a3b88246b15ba7be86bc694913ce44c"
BUDGET = int(1.80 * 1024**3)
HOME = Path.home().resolve(strict=True)
ROOT = HOME / "offgrid-update-v1-validation-20261225-c24d996"
OLD = HOME / "offgrid-update-6b3a-20261223-6b5b2c-39032f8"
TRANSPORT = Path("/storage/FF72-BBDE/Download/offgrid-v1-075f633b.tar.gz")
BOOTDIR = Path("/sdcard/Download")
APP_PORT, REDIS_PORT = 18147, 16147

def check(condition, message):
    if not condition:
        raise RuntimeError(message)

def emit(label, value):
    print(label + "=" + json.dumps(value, sort_keys=True), flush=True)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def free():
    return shutil.disk_usage(HOME).free

def port_free(port):
    with socket.socket() as s:
        s.bind(("127.0.0.1", port))

def normalize_synthetic_card_timestamps(connection):
    """Normalize only the newly copied synthetic fixture, never the retained baseline."""
    exists = connection.execute(
        "select 1 from sqlite_master where type='table' and name='custom_service_cards'"
    ).fetchone()
    if not exists:
        return 0
    changed = 0
    for column in ("created_at", "updated_at"):
        rows = connection.execute(
            f"select id, {column} from custom_service_cards where typeof({column})='integer'"
        ).fetchall()
        for ident, millis in rows:
            value = connection.execute("select datetime(? / 1000, 'unixepoch')", (millis,)).fetchone()[0]
            check(value is not None, "invalid synthetic timestamp")
            connection.execute(f"update custom_service_cards set {column}=? where id=?", (value, ident))
            changed += 1
    connection.commit()
    return changed


def main():
    check(os.uname().machine == "aarch64" and os.environ.get("PREFIX") ==
          "/data/data/com.termux/files/usr" and os.environ.get("ANDROID_ROOT"), "native Termux required")
    check(not ROOT.exists() and not ROOT.is_symlink(), "isolated target already exists")
    check(TRANSPORT.is_file() and digest(TRANSPORT) == SHA, "transport checksum mismatch")
    check(OLD.is_dir() and not OLD.is_symlink(), "retained isolated baseline unavailable")
    marker = json.loads((OLD / ".offgrid-isolated-test.json").read_text())
    desc = json.loads((OLD / "offgrid-runtime.json").read_text())
    check(marker.get("canonicalRoot") == desc.get("canonicalRoot") == str(OLD)
          and marker.get("runtimeId") == desc.get("runtimeId")
          and marker.get("productionTargetingDisabled") is True
          and desc.get("productionTargetingDisabled") is True, "baseline is not marked isolated")
    old_release = OLD / "releases" / SOURCE
    check((OLD / "current").resolve(strict=True) == old_release
          and json.loads((old_release / "release.json").read_text())["gitRevision"] == SOURCE,
          "isolated baseline release mismatch")
    check(digest(old_release / "supervisor/termux_core.sh") ==
          "ce86fd4b45694afe50cb23c0e559750f79f2c33fc43f85f3fdc08b661779bddd",
          "isolated source supervisor mismatch")
    subprocess.run(["sha256sum", "-c", "SHA256SUMS"], cwd=old_release,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    for port in (APP_PORT, REDIS_PORT):
        port_free(port)
    old_db = OLD / "data/nomad.db"
    wal = Path(str(old_db) + "-wal")
    check(old_db.is_file() and (not wal.exists() or wal.stat().st_size == 0),
          "baseline database has uncheckpointed WAL frames")
    # A zero-length WAL has no uncheckpointed pages. Require a stopped baseline
    # and a stable database hash around the immutable read-only copy.
    for process in Path("/proc").iterdir():
        if not process.name.isdigit():
            continue
        try:
            cwd = Path(os.readlink(process / "cwd"))
            check(cwd != OLD and OLD not in cwd.parents, "baseline process is still running")
        except OSError:
            pass
    old_db_sha = digest(old_db)
    initial = free()
    check(initial >= 10 * 1024**3 - (1.80 * 1024**3), "unexpectedly low available storage")
    emit("INITIAL_FREE_BYTES", initial)
    emit("BUDGET_BYTES", BUDGET)
    # The bootstrap is supplied from the pinned Git revision and hash checked
    # by the launcher. It verifies the production signature before extracting tools.
    sys.path.insert(0, str(BOOTDIR))
    import offgrid_managed_upgrade_bootstrap as bootstrap
    prod = HOME / "nomad-m2b"
    public = prod / "update/trusted-keys" / (bootstrap.KEY_ID + ".pem")
    check(public.is_file() and public.resolve() == public, "production public trust unavailable")
    ROOT.mkdir(mode=0o700)
    for name in ("update", "releases", "config", "data", "logs", "redis", "shared"):
        (ROOT / name).mkdir(mode=0o700)
    (ROOT / ".offgrid-isolated-test.json").write_text(json.dumps({
        "runtimeId": ROOT.name, "canonicalRoot": str(ROOT), "productionTargetingDisabled": True
    }))
    os.chmod(ROOT / ".offgrid-isolated-test.json", 0o600)
    minimum = [initial]
    stop = threading.Event()
    def monitor():
        while not stop.wait(0.5):
            available = free()
            minimum[0] = min(minimum[0], available)
            if initial - available > BUDGET:
                print("STOP: authorized storage budget exceeded", flush=True)
                os.kill(os.getpid(), signal.SIGINT)
                return
    thread = threading.Thread(target=monitor, daemon=True)
    thread.start()
    isolated_started = False
    u = None
    try:
        incoming = ROOT / "update/incoming.tar.gz"
        with TRANSPORT.open("rb") as src, incoming.open("xb") as dst:
            shutil.copyfileobj(src, dst, 1024 * 1024)
        incoming.chmod(0o600)
        check(digest(incoming) == SHA, "private package checksum mismatch")
        with tempfile.TemporaryDirectory(prefix="bootstrap-", dir=ROOT / "update") as tmp:
            tools, revision = bootstrap.extract_tools(incoming, public, SHA, Path(tmp))
            check(revision == TOOLREV, "unexpected signed tooling revision")
            tool_dir = ROOT / "update" / ("managed-tools-" + revision)
            os.rename(tools, tool_dir)
        sys.path.insert(0, str(tool_dir))
        import offgrid_managed_upgrade as u
        check(u.SOURCE == SOURCE and u.TARGET == TARGET, "driver identity mismatch")
        prod_pid = int((prod / "run/core/web.pid").read_text().split()[0])
        live = u.context(prod_pid)  # read-only production identity, key, database, health
        check(live["root"] == prod, "production identity mismatch")
        emit("PRODUCTION_PREFLIGHT", {"revision": live["release"].name, "schema": live["schema"],
                                     "ledgerRows": len(live["ledger"]), "trust": "pinned",
                                     "health": 200, "sqlite": "ok"})
        # Only the public key is copied into the isolated trust namespace.
        keydir = ROOT / "update/trusted-keys"
        keydir.mkdir(mode=0o700)
        isolated_key = keydir / public.name
        shutil.copyfile(public, isolated_key)
        isolated_key.chmod(0o600)
        check(u.trusted_key(ROOT) == isolated_key, "isolated production trust mismatch")
        release = ROOT / "releases" / SOURCE
        release.mkdir(mode=0o700)
        for name in ("release.json", "runtime-platform.json", "package.json", "package-lock.json"):
            if (old_release / name).is_file():
                shutil.copyfile(old_release / name, release / name)
        shutil.copytree(old_release / "supervisor", release / "supervisor", symlinks=True)
        # Read-only source assets from a previously validated synthetic runtime.
        # No user content or production dependency tree is shared.
        for name in ("build", "node_modules"):
            check((old_release / name).is_dir(), "baseline assets missing")
            (release / name).symlink_to(old_release / name, target_is_directory=True)
        (ROOT / "current").symlink_to("releases/" + SOURCE)
        old_env = u.trust.read_env(OLD / "config/runtime.env")
        keyfile = OLD / "config/app-key"
        synthetic_key = keyfile.read_text().strip() if keyfile.is_file() else old_env.get("APP_KEY", "")
        check(len(synthetic_key) >= 32, "synthetic baseline key missing")
        appkey = ROOT / "config/app-key"
        appkey.write_text(synthetic_key + "\n"); appkey.chmod(0o600)
        del synthetic_key, old_env
        with sqlite3.connect(old_db.as_uri() + "?mode=ro&immutable=1", uri=True) as src:
            with sqlite3.connect(ROOT / "data/nomad.db") as dst:
                src.backup(dst)
                normalized = normalize_synthetic_card_timestamps(dst)
        emit("SYNTHETIC_FIXTURE_DATE_FIELDS_NORMALIZED", normalized)
        check(digest(old_db) == old_db_sha and (not wal.exists() or wal.stat().st_size == 0),
              "baseline changed during read-only copy")
        (ROOT / "data/nomad.db").chmod(0o600)
        envfile = ROOT / "config/runtime.env"
        values = {
            "NODE_ENV": "production", "NOMAD_HOME": str(ROOT), "NOMAD_ENV_FILE": str(envfile),
            "NOMAD_STORAGE_PATH": str(ROOT / "data"), "DB_FILENAME": str(ROOT / "data/nomad.db"),
            "NOMAD_CONFIG_PATH": str(ROOT / "config"), "NOMAD_LOG_PATH": str(ROOT / "logs"),
            "NOMAD_SHARED_FILES_PATH": str(ROOT / "shared"), "NOMAD_UPDATE_SHARED_PATH": str(ROOT / "update-shared"),
            "NOMAD_ALLOW_LAN": "false", "NOMAD_START_WORKER": "false", "HOST": "127.0.0.1",
            "PORT": str(APP_PORT), "REDIS_HOST": "127.0.0.1", "REDIS_PORT": str(REDIS_PORT),
            "NOMAD_SERVICE_BACKEND": "native",
        }
        envfile.write_text("".join("export " + k + "='" + v + "'\n" for k,v in values.items()))
        envfile.chmod(0o600)
        fixture = ROOT / "shared/fixture.txt"
        fixture.write_text("OFFGRID synthetic v1 acceptance fixture\n")
        fixture_sha = digest(fixture)
        # Eliminate inherited production overrides before any supervisor invocation.
        for name in list(os.environ):
            if name.startswith(("NOMAD_", "DB_", "REDIS_")) or name in ("APP_KEY", "PORT", "HOST", "NODE_OPTIONS"):
                os.environ.pop(name, None)
        env = u.trust.read_env(envfile)
        isolated_started = True
        u.supervisor(release, envfile, ROOT, "start")
        u.migration.health_check(env)
        pid = int((ROOT / "run/core/web.pid").read_text().split()[0])
        check(u.trust.observe_supervisor_cwd(pid) == release, "isolated baseline process mismatch")
        schema, ledger = u.database_state(ROOT / "data/nomad.db")
        ctx = dict(root=ROOT, release=release, envfile=envfile, env=env, db=ROOT / "data/nomad.db",
                   config=ROOT / "config", key=isolated_key, schema=schema, ledger=ledger)
        emit("ISOLATED_BASELINE", {"revision": SOURCE, "schema": schema, "ledgerRows": len(ledger),
                                    "health": 200, "ports": [APP_PORT, REDIS_PORT]})
        started = time.monotonic()
        prepared = u.prepare(ctx, incoming, SHA)
        emit("PREPARE", {**prepared, "seconds": round(time.monotonic() - started, 3)})
        ident = prepared["id"]
        txdir, _, tx = u.read_tx(ROOT, ident)
        check(tx["phase"] == "prepared" and (ROOT / "current").resolve() == release, "preparation switched pointer")
        # A wrong transaction ID must fail before any service action.
        try:
            u.activate(ctx, "invalid")
        except u.UpgradeError:
            pass
        else:
            raise RuntimeError("invalid transaction was accepted")
        manifest, scratch, _ = u.package_check(incoming, SHA, ctx)
        try:
            u.migration.verify_staged_release(txdir / "release", manifest)
        finally:
            shutil.rmtree(scratch)
        emit("PRE_ACTIVATION", {"signature": "pass", "fullInventory": "pass", "wrongTransaction": "rejected",
                                "checkpoint": "verified", "sourceStillActive": True})
        started = time.monotonic()
        result = u.activate(ctx, ident)
        emit("ISOLATED_ACTIVATION", {**result, "seconds": round(time.monotonic() - started, 3)})
        check((ROOT / "current").resolve() == ROOT / "releases" / TARGET, "target pointer mismatch")
        target_pid = int((ROOT / "run/core/web.pid").read_text().split()[0])
        check(u.trust.observe_supervisor_cwd(target_pid) == ROOT / "releases" / TARGET, "target process mismatch")
        check(u.database_state(ctx["db"]) == (schema, ledger), "logical migration ledger changed")
        check(digest(fixture) == fixture_sha, "synthetic external fixture changed")
        with urllib.request.urlopen(f"http://127.0.0.1:{APP_PORT}/login", timeout=10) as response:
            body = response.read()
            check(response.status == 200 and b"<html" in body.lower(), "isolated login HTML failed")
        asset = re.search(rb'(?:src|href)=["\'](/[^"\']+\.(?:js|css)(?:\?[^"\']*)?)["\']', body)
        check(asset is not None, "isolated frontend asset reference missing")
        with urllib.request.urlopen(f"http://127.0.0.1:{APP_PORT}" + asset.group(1).decode(), timeout=10) as response:
            check(response.status == 200, "isolated frontend asset failed")
        emit("TARGET_ACCEPTANCE", {"health": 200, "login": 200, "frontendAsset": 200,
             "sqlite": "ok", "ledgerRows": len(ledger), "appKeyContinuity": True,
             "externalFixtureUnchanged": True, "sourceRetained": release.is_dir()})
    finally:
        if isolated_started:
            # Only this newly created root is passed to its own supervisor.
            current = (ROOT / "current").resolve(strict=True)
            check(current in (ROOT / "releases" / SOURCE, ROOT / "releases" / TARGET),
                  "refusing to stop an unexpected runtime")
            if u:
                u.supervisor(current, ROOT / "config/runtime.env", ROOT, "stop")
                emit("ISOLATED_STOP", "managed stop complete")
        stop.set()
        thread.join(timeout=2)
        minimum[0] = min(minimum[0], free())
        emit("MIN_FREE_BYTES", minimum[0])
        emit("PEAK_CONSUMPTION_BYTES", initial - minimum[0])
        emit("FINAL_FREE_BYTES", free())
    # Read-only production confirmation after the isolated exercise.
    live = u.context(int((prod / "run/core/web.pid").read_text().split()[0]))
    emit("PRODUCTION_FINAL", {"revision": live["release"].name, "schema": live["schema"],
                              "ledgerRows": len(live["ledger"]), "health": 200, "sqlite": "ok"})
    emit("RESULT", "PASS")
if __name__ == "__main__":
    try:
        main()
    except BaseException as exc:
        emit("RESULT", {"status": "FAIL", "errorType": type(exc).__name__, "reason": str(exc)})
        sys.exit(1)
