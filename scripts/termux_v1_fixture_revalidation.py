#!/usr/bin/env python3
"""Revalidate the retained isolated v1 release after correcting its synthetic fixture."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import sqlite3
import sys
import time
import urllib.request

SOURCE = "39032f83a24bffdc21ccaec3dfd79b0011860a84"
TARGET = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
TOOLS = "c24d99674a3b88246b15ba7be86bc694913ce44c"
SHA = "075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c"
TX = "f4a5c1018b4948fa85b1ffef95359990"
HOME = Path.home().resolve(strict=True)
ROOT = HOME / "offgrid-update-v1-validation-20261225-c24d996"
PORT = 18147

def require(value, message):
    if not value:
        raise RuntimeError(message)

def emit(label, value):
    print(label + "=" + json.dumps(value, sort_keys=True), flush=True)

def sha(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()

def free():
    return shutil.disk_usage(HOME).free

def main():
    require(os.uname().machine == "aarch64" and os.environ.get("PREFIX") ==
            "/data/data/com.termux/files/usr" and os.environ.get("ANDROID_ROOT"), "native Termux required")
    require(ROOT.is_dir() and ROOT.resolve() == ROOT and ROOT.name.startswith("offgrid-update-v1-validation-"),
            "invalid isolated root")
    marker = json.loads((ROOT / ".offgrid-isolated-test.json").read_text())
    require(marker == {"runtimeId": ROOT.name, "canonicalRoot": str(ROOT), "productionTargetingDisabled": True},
            "isolated identity mismatch")
    release = ROOT / "releases" / TARGET
    require((ROOT / "current").resolve(strict=True) == release and release.resolve() == release,
            "unexpected release pointer")
    require(json.loads((release / "release.json").read_text())["gitRevision"] == TARGET, "release mismatch")
    for name in ("web", "redis", "watchdog", "worker"):
        require(not (ROOT / "run/core" / (name + ".pid")).exists(), "isolated service already running")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", PORT))
    tools = ROOT / "update" / ("managed-tools-" + TOOLS)
    require(tools.is_dir() and tools.resolve() == tools, "retained tools missing")
    sys.path.insert(0, str(tools))
    import offgrid_managed_upgrade as u
    require(u.SOURCE == SOURCE and u.TARGET == TARGET, "tool identity mismatch")
    txdir, _, tx = u.read_tx(ROOT, TX)
    require(tx["phase"] == "complete" and txdir / "release" != release, "unexpected transaction")
    package = txdir / "signed-package.tar.gz"
    require(package.is_file() and package.resolve() == package and sha(package) == SHA, "signed package changed")
    envfile = ROOT / "config/runtime.env"
    require(envfile.resolve() == envfile, "unsafe environment")
    env = u.trust.read_env(envfile)
    require(env.get("NOMAD_HOME") == str(ROOT) and env.get("NOMAD_ENV_FILE") == str(envfile)
            and env.get("DB_FILENAME") == str(ROOT / "data/nomad.db")
            and env.get("PORT") == str(PORT) and env.get("HOST") == "127.0.0.1"
            and env.get("REDIS_HOST") == "127.0.0.1" and env.get("REDIS_PORT") == "16147"
            and env.get("NOMAD_ALLOW_LAN") == "false" and env.get("NOMAD_START_WORKER") == "false"
            and all(env.get(k) == str(ROOT / v) for k, v in {
                "NOMAD_STORAGE_PATH": "data", "NOMAD_CONFIG_PATH": "config", "NOMAD_LOG_PATH": "logs",
                "NOMAD_SHARED_FILES_PATH": "shared", "NOMAD_UPDATE_SHARED_PATH": "update-shared"}.items()),
            "isolated environment mismatch")
    db = ROOT / "data/nomad.db"
    require(db.resolve() == db, "unsafe database path")
    initial = free()
    emit("INITIAL_FREE_BYTES", initial)
    emit("PACKAGE_SHA256", SHA)
    before = u.database_state(db)
    with sqlite3.connect(db) as connection:
        require(connection.execute("pragma integrity_check").fetchone()[0] == "ok", "database integrity failed")
        rows = connection.execute("select id, name, created_at, updated_at from custom_service_cards where typeof(created_at)='integer' or typeof(updated_at)='integer'").fetchall()
        require(len(rows) == 1 and rows[0][1] == "6B.3D Synthetic Card", "unexpected invalid date fixture")
        ident, _, created, updated = rows[0]
        require(isinstance(created, int) and isinstance(updated, int), "unexpected fixture date types")
        dates = connection.execute("select datetime(? / 1000, 'unixepoch'), datetime(? / 1000, 'unixepoch')", (created, updated)).fetchone()
        require(all(dates), "invalid fixture timestamp")
        connection.execute("update custom_service_cards set created_at=?, updated_at=? where id=?", (*dates, ident))
        connection.commit()
        require(connection.execute("pragma integrity_check").fetchone()[0] == "ok", "corrected database integrity failed")
    require(u.database_state(db) == before, "migration ledger changed")
    emit("FIXTURE", {"syntheticCardsCorrected": 1, "dateFieldsCorrected": 2, "ledgerUnchanged": True})
    for name in list(os.environ):
        if name.startswith(("NOMAD_", "DB_", "REDIS_")) or name in ("APP_KEY", "PORT", "HOST", "NODE_OPTIONS"):
            os.environ.pop(name, None)
    started = False
    try:
        started = True
        u.supervisor(release, envfile, ROOT, "start")
        u.migration.health_check(env)
        pid = int((ROOT / "run/core/web.pid").read_text().split()[0])
        require(u.trust.observe_supervisor_cwd(pid) == release, "isolated process identity mismatch")
        base = "http://127.0.0.1:" + str(PORT)
        with urllib.request.urlopen(base + "/home", timeout=15) as response:
            body = response.read()
            require(response.status == 200 and b"<html" in body.lower(), "home did not render")
        assets = re.findall(rb'(?:src|href)=["\'](/[^"\']+\.(?:js|css)(?:\?[^"\']*)?)["\']', body)
        require(assets, "home assets missing")
        for asset in assets:
            with urllib.request.urlopen(base + asset.decode(), timeout=15) as response:
                require(response.status == 200 and bool(response.read(1)), "home asset failed")
        require(u.database_state(db) == before, "migration ledger changed after startup")
        emit("HOME_ACCEPTANCE", {"http": 200, "assets": len(assets), "assetHttp": 200, "health": 200,
                                 "ledgerUnchanged": True, "revision": TARGET})
        # Allow a short browser visual check on the isolated loopback page.
        time.sleep(90)
    finally:
        if started:
            require((ROOT / "current").resolve(strict=True) == release, "release pointer changed")
            u.supervisor(release, envfile, ROOT, "stop")
            emit("ISOLATED_STOP", "complete")
        emit("FINAL_FREE_BYTES", free())
    prod = HOME / "nomad-m2b"
    live = u.context(int((prod / "run/core/web.pid").read_text().split()[0]))
    emit("PRODUCTION_FINAL", {"revision": live["release"].name, "health": 200, "sqlite": "ok"})
    emit("RESULT", "PASS")

if __name__ == "__main__":
    try:
        main()
    except BaseException as exc:
        emit("RESULT", {"status": "FAIL", "errorType": type(exc).__name__, "reason": str(exc)})
        sys.exit(1)
