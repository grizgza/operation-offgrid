#!/usr/bin/env python3
"""Owner-authorized exact-pair production activation. Never restores or rolls back."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import sqlite3
import stat
import subprocess
import sys
import threading
import time
import urllib.request

SOURCE = "39032f83a24bffdc21ccaec3dfd79b0011860a84"
TARGET = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
TOOLS = "c24d99674a3b88246b15ba7be86bc694913ce44c"
SHA = "075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c"
BACKUP_SHA = "80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a"
PINS = {
    "offgrid_update_prototype.py": "b1b235a50391d89e79da58e90ffb49e22a5608b13fceff227b8a7fee647ed8d9",
    "offgrid_termux_migration_driver.py": "6081692d61cb44c04ec1de5c16d60cc51f82685c2410e4dc97e3267f65d7ca66",
    "offgrid_production_trust_adapter.py": "043057263dca40345125abd9de1b77a6b2af53642648323d0968236ea340a4bb",
    "offgrid_managed_upgrade.py": "7855e1bc5523528eed25a50e48e4314eab15e07f7bc03583a7ef3f4fee47e0c7",
    "offgrid_managed_upgrade_bootstrap.py": "23c2990ea0519cdcc81c98a700ff0c3178caec7ad8a6a34d1112d7769ffeaa9d",
}
HOME = Path.home().resolve(strict=True)
ROOT = HOME / "nomad-m2b"
RETAINED = HOME / "offgrid-update-v1-validation-20261225-c24d996/update" / ("managed-tools-" + TOOLS)
TRANSPORT = Path("/storage/FF72-BBDE/Download/offgrid-v1-075f633b.tar.gz")
BACKUP = Path("/storage/FF72-BBDE/OFFGRID-Backups/offgrid-state-6407349042dbf853bea0139dac117431.ogb")
BUDGET = int(1.80 * 1024**3)
FLOOR = int(6.85 * 1024**3)

def require(value, message):
    if not value:
        raise RuntimeError(message)

def emit(label, value):
    print(label + "=" + json.dumps(value, sort_keys=True), flush=True)

def sha(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def free():
    return shutil.disk_usage(ROOT).free

def safe_private_dir(path):
    require(path.resolve(strict=True) == path and path.is_dir(), "unsafe private directory")
    s = path.stat()
    require(s.st_uid == os.geteuid() and not s.st_mode & 0o077, "private directory permissions")

def storage_state(ctx):
    config = ctx["config"] / "storage-locations.json"
    data = json.loads(config.read_text())
    locations = {v["id"]: v for v in data["knownLocations"]}
    locations["internal-shared"] = {"path": ctx["env"].get("NOMAD_SHARED_FILES_PATH", str(HOME / "nomad-shared"))}
    locations["android-shared"] = {"path": str(HOME / "storage/shared")}
    roots = data.get("authorizedRoots", [])
    require(len(roots) == 13, "authorized storage root count changed")
    for ref in roots:
        loc = locations.get(ref["locationId"])
        require(loc, "storage location unresolved")
        base = Path(loc["path"]).resolve(strict=True)
        if ref.get("scope") == "removable-child":
            suffix = "/Android/data/com.termux/files"
            require(str(base).endswith(suffix), "removable volume identity mismatch")
            base = Path(str(base)[:-len(suffix)])
        rel = Path(ref["relativePath"])
        require(not rel.is_absolute() and ".." not in rel.parts, "invalid storage reference")
        path = base / rel
        resolved = path.resolve(strict=True)
        require(path.is_dir() and not path.is_symlink() and (resolved == base or base in resolved.parents)
                and os.access(path, os.R_OK), "authorized storage root unavailable")
    return sha(config)

def user_counts(db):
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True) as c:
        tables = {r[0] for r in c.execute("select name from sqlite_master where type='table'")}
        names = ("users", "custom_service_cards", "chat_sessions", "chat_messages")
        return {n: c.execute('select count(*) from "' + n + '"').fetchone()[0] for n in names if n in tables}

def optional_processes():
    names = ("kolibri", "copyparty", "kiwix", "llama-server", "cyberchef", "redis-server")
    found = set()
    for p in Path("/proc").iterdir():
        if not p.name.isdigit():
            continue
        try:
            cmd = (p / "cmdline").read_bytes().decode(errors="replace").lower()
            for name in names:
                if name in cmd:
                    found.add(name)
        except OSError:
            pass
    return sorted(found)

def main():
    os.umask(0o077)
    require(os.uname().machine == "aarch64" and os.environ.get("PREFIX") ==
            "/data/data/com.termux/files/usr" and os.environ.get("ANDROID_ROOT"), "native Termux required")
    for name in list(os.environ):
        if name.startswith(("NOMAD_", "DB_", "REDIS_")) or name in ("APP_KEY", "PORT", "HOST", "NODE_OPTIONS"):
            os.environ.pop(name, None)
    sys.dont_write_bytecode = True
    safe_private_dir(ROOT)
    safe_private_dir(ROOT / "update")
    safe_private_dir(RETAINED)
    for name, pin in PINS.items():
        require((RETAINED / name).resolve(strict=True) == RETAINED / name and sha(RETAINED / name) == pin,
                "retained tool fingerprint mismatch")
    tools = ROOT / "update" / ("managed-tools-" + TOOLS)
    if not tools.exists():
        tools.mkdir(mode=0o700)
        for name in PINS:
            with (tools / name).open("xb") as dest:
                dest.write((RETAINED / name).read_bytes())
            (tools / name).chmod(0o400)
    safe_private_dir(tools)
    for name, pin in PINS.items():
        require((tools / name).resolve(strict=True) == tools / name and sha(tools / name) == pin,
                "production tool fingerprint mismatch")
    sys.path.insert(0, str(tools))
    import offgrid_managed_upgrade as u
    require(u.SOURCE == SOURCE and u.TARGET == TARGET, "driver identity mismatch")
    require(subprocess.check_output(["node", "-p", "process.versions.modules"], text=True).strip() == "137",
            "Node ABI mismatch")
    pid = int((ROOT / "run/core/web.pid").read_text().split()[0])
    ctx = u.context(pid)
    require(not u.active_transactions(ROOT), "another transaction is active")
    require(not (ROOT / "releases" / TARGET).exists(), "target already exists")
    require(TRANSPORT.is_file() and sha(TRANSPORT) == SHA, "transport checksum mismatch")
    require(BACKUP.is_file() and BACKUP.stat().st_size == 56915659 and sha(BACKUP) == BACKUP_SHA,
            "independent microSD backup mismatch")
    storage_hash = storage_state(ctx)
    counts = user_counts(ctx["db"])
    processes = optional_processes()
    initial = free()
    require(initial >= FLOOR + int(1.30 * 1024**3), "insufficient headroom for estimated production preparation")
    emit("PREFLIGHT", {"revision": SOURCE, "tools": TOOLS, "trust": "pinned", "health": 200, "sqlite": "ok",
                       "ledgerRows": len(ctx["ledger"]), "authorizedRoots": 13, "backup": "verified",
                       "initialFreeBytes": initial, "budgetBytes": BUDGET, "minimumFreeBytes": FLOOR})
    minimum = [initial]
    stop = threading.Event()
    phase = ["preparing"]
    breached = threading.Event()
    def monitor():
        while not stop.wait(0.5):
            value = free()
            minimum[0] = min(minimum[0], value)
            if initial - value > BUDGET or value < FLOOR:
                breached.set()
                if phase[0] == "preparing":
                    os.kill(os.getpid(), signal.SIGINT)
                    return
    thread = threading.Thread(target=monitor, daemon=True)
    thread.start()
    try:
        incoming = ROOT / "update/incoming-v1-075f633b.tar.gz"
        require(not incoming.exists() and not incoming.is_symlink(), "private incoming path already exists")
        with TRANSPORT.open("rb") as src, incoming.open("xb") as dst:
            shutil.copyfileobj(src, dst, 1024 * 1024)
        incoming.chmod(0o600)
        require(sha(incoming) == SHA, "private package checksum mismatch")
        start = time.monotonic()
        prepared = u.prepare(ctx, incoming, SHA)
        emit("PREPARED", {**prepared, "seconds": round(time.monotonic() - start, 3)})
        require(not breached.is_set() and free() >= FLOOR, "storage budget breached before activation")
        live = u.context(int((ROOT / "run/core/web.pid").read_text().split()[0]))
        require(live["ledger"] == ctx["ledger"] and storage_state(live) == storage_hash,
                "production state changed during preparation")
        # The driver revalidates the checkpoint, signature, inventory and lock.
        # Recheck the budget immediately before its managed quiescence.
        original_supervisor = u.supervisor
        times = {}
        def guarded_supervisor(release, envfile, root, action):
            if action == "stop":
                require(not breached.is_set() and free() >= FLOOR and initial - free() <= BUDGET,
                        "storage budget breached before service stop")
                times["stop"] = time.monotonic()
            result = original_supervisor(release, envfile, root, action)
            if action == "start":
                times["start"] = time.monotonic()
            return result
        u.supervisor = guarded_supervisor
        phase[0] = "activating"
        start = time.monotonic()
        result = u.activate(live, prepared["id"])
        end = time.monotonic()
        emit("ACTIVATED", {**result, "seconds": round(end - start, 3),
                           "managedInterruptionUpperSeconds": round(end - times["stop"], 3)})
        require(not breached.is_set(), "storage allowance exceeded during activation")
        active = ROOT / "releases" / TARGET
        require((ROOT / "current").resolve(strict=True) == active, "active pointer mismatch")
        require(u.trust.observe_supervisor_cwd(int((ROOT / "run/core/web.pid").read_text().split()[0])) == active,
                "active process mismatch")
        require(u.database_state(ctx["db"]) == (ctx["schema"], ctx["ledger"]), "database state changed")
        require(u.app_key_fingerprint(ctx["config"], ctx["env"]) == u.app_key_fingerprint(live["config"], live["env"]),
                "application key changed")
        require(storage_state(ctx) == storage_hash, "storage assignments changed")
        after_counts = user_counts(ctx["db"])
        require(after_counts == counts, "representative user table counts changed")
        require(json.loads((active / "release.json").read_text())["gitRevision"] == TARGET, "release identity mismatch")
        u.migration.health_check(ctx["env"])
        port = int(ctx["env"].get("PORT", "8080"))
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/home", timeout=15) as response:
            body = response.read()
            require(response.status == 200 and response.geturl().endswith("/home") and b"<html" in body.lower(),
                    "Home rendering failed")
        emit("ACCEPTANCE", {"revision": TARGET, "tooling": TOOLS, "health": 200, "sqlite": "ok",
                            "ledgerRows": len(ctx["ledger"]), "configuration": "preserved",
                            "authorizedRoots": 13, "userTableCountsPreserved": True,
                            "home": 200, "optionalProcessesBefore": processes,
                            "optionalProcessesAfter": optional_processes()})
        emit("RESULT", "PASS")
    finally:
        stop.set()
        thread.join(timeout=2)
        minimum[0] = min(minimum[0], free())
        emit("STORAGE", {"initialFreeBytes": initial, "minimumFreeBytes": minimum[0],
                         "peakFreeDeltaBytes": initial - minimum[0], "finalFreeBytes": free(),
                         "budgetBreached": breached.is_set()})

if __name__ == "__main__":
    try:
        main()
    except BaseException as exc:
        emit("STOPPED", {"errorType": type(exc).__name__, "reason": str(exc),
                         "automaticRollback": False})
        sys.exit(1)
