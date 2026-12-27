#!/usr/bin/env python3
"""Owner-confirmed, Termux-only managed upgrade. No automatic rollback or browser entry point."""
from __future__ import annotations
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import stat
import subprocess
import sys
import time
import uuid

import offgrid_update_prototype as update
import offgrid_termux_migration_driver as migration
import offgrid_production_trust_adapter as trust

SOURCE = "14c660c6db171b9a2208a8df8a01fe3b390af7e6"
TARGET = "6e9598abd22ae98ac1abacb841fa558ff673015c"
SOURCE_SUPERVISOR_SHA256 = "6dd3294842e14d2e91b19c27ec678af839d7701fc6cf68225371f77d91a090ec"
KEY_ID = "offgrid-prod-43ea1c72102a1b0de058af0b"
KEY_FINGERPRINT = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
TERMINAL = {"complete", "cancelled", "failed-preparation"}

class UpgradeError(Exception):
    pass

def require(condition, message):
    if not condition:
        raise UpgradeError(message)

def private_file(path: Path, parent: Path):
    require(path.is_absolute() and path.resolve(strict=True) == path and trust.contained(path, parent),
            "file is outside the canonical protected path")
    s = path.lstat()
    require(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid() and not s.st_mode & 0o022
            and s.st_nlink == 1, "unsafe file ownership, type or permissions")

def secure_directory(path, root, private=True):
    trust.checked_directory(path, root, private=private)
    cursor = root
    for part in ("", *path.relative_to(root).parts):
        cursor = cursor / part
        require(cursor.stat().st_uid == os.geteuid(), "protected directory owner mismatch")

def acquire_lock(root):
    directory = root / "update"
    secure_directory(directory, root)
    fd = os.open(directory / "update.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    try:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_uid == os.geteuid()
                and info.st_nlink == 1 and not info.st_mode & 0o077, "unsafe update lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return fd
    except BaseException:
        os.close(fd)
        raise


def trusted_key(root: Path) -> Path:
    directory = root / "update/trusted-keys"
    secure_directory(directory, root)
    key = directory / (KEY_ID + ".pem")
    private_file(key, directory)
    script = ("const c=require('node:crypto'),f=require('node:fs');"
              "const k=c.createPublicKey(f.readFileSync(process.argv[1]));"
              "if(k.asymmetricKeyType!=='ed25519')process.exit(1);"
              "process.stdout.write(c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex'));")
    result = subprocess.run(["node", "-e", script, str(key)], capture_output=True, text=True)
    require(result.returncode == 0 and result.stdout == KEY_FINGERPRINT, "production signing key fingerprint mismatch")
    return key

def database_state(db: Path):
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=5) as con:
        require(con.execute("PRAGMA integrity_check").fetchone()[0] == "ok", "database integrity failed")
        require(con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='adonis_schema'").fetchone(),
                "migration ledger is missing")
        ledger = [list(row) for row in con.execute("SELECT * FROM adonis_schema ORDER BY id")]
        return int(con.execute("PRAGMA user_version").fetchone()[0]), ledger

def app_key_fingerprint(config, env):
    key = config / "app-key"
    private_file(key, config)
    require(not env.get("APP_KEY"), "unexpected application key override")
    value = key.read_text().strip()
    require(len(value) >= 32, "persisted application key is invalid")
    return __import__("hashlib").sha256(value.encode()).hexdigest()


def context(pid: int):
    migration.ensure_termux()
    home = Path.home().resolve(strict=True)
    root = trust.absolute_real(home / "nomad-m2b", "runtime")
    envfile = trust.absolute_real(home / ".nomad_env", "environment")
    require(envfile.stat().st_uid == os.geteuid(), "environment owner mismatch")
    env = trust.read_env(envfile)
    require(env.get("NOMAD_HOME") == str(root), "persistent runtime mismatch")
    require(not os.environ.get("APP_KEY"), "unexpected process application key override")
    secure_directory(root, root, private=False)
    pointer = root / "current"
    require(pointer.is_symlink(), "managed release pointer is missing")
    release = pointer.resolve(strict=True)
    require(release == root / "releases" / SOURCE, "active release is not the approved source")
    secure_directory(root / "releases", root, private=False)
    require(trust.observe_supervisor_cwd(pid) == release, "running process does not match active release")
    require(json.loads((release / "release.json").read_text()).get("gitRevision") == SOURCE,
            "active release metadata mismatch")
    require(json.loads((release / "package.json").read_text()).get("name") == "project-nomad-admin",
            "active application identity mismatch")
    core = release / "supervisor/termux_core.sh"
    private_file(core, release)
    require(migration.digest(core) == SOURCE_SUPERVISOR_SHA256, "source supervisor fingerprint mismatch")
    db = Path(env.get("DB_FILENAME", str(root / "data/nomad.db")))
    private_file(db, root)
    config = root / "config"
    secure_directory(config, root, private=False)
    key = trusted_key(root)
    app_key_fingerprint(config, env)
    schema, ledger = database_state(db)
    migration.health_check(env)
    return dict(root=root, envfile=envfile, env=env, release=release, db=db, config=config,
                key=key, schema=schema, ledger=ledger)

def descriptor(ctx):
    return dict(installType="prebuilt", revision=SOURCE, platform="android", architecture="arm64",
                nodeMajor=24, nodeAbi=137, schemaVersion=ctx["schema"])

def validate_manifest(manifest, ctx):
    update.check_manifest(manifest, descriptor(ctx))
    require(manifest.get("revision") == TARGET and manifest.get("sourceRevision") == TARGET,
            "unapproved target revision")
    require(manifest.get("signer", {}).get("keyId") == KEY_ID
            and manifest.get("releaseProvenance", {}).get("kind") == "production-managed-upgrade",
            "incorrect production provenance")
    require(manifest.get("supportedFrom") == [{"installType": "prebuilt", "revision": SOURCE}],
            "unexpected upgrade source")
    require(manifest.get("nativeModules") == ["better-sqlite3"], "unexpected native dependency set")
    require(manifest["database"] == {"schemaFrom": ctx["schema"], "schemaTo": ctx["schema"], "migrations": []},
            "database migration requires a separately validated driver")

def package_check(package, expected, ctx):
    require(re.fullmatch(r"[a-f0-9]{64}", expected or "") is not None, "expected SHA-256 is required")
    private_file(package, ctx["root"] / "update")
    require(migration.digest(package) == expected, "signed package checksum mismatch")
    manifest, scratch, payload = update.read_outer_package(package, ctx["key"])
    try:
        validate_manifest(manifest, ctx)
    except BaseException:
        shutil.rmtree(scratch, ignore_errors=True)
        raise
    return manifest, scratch, payload

def available(root):
    return shutil.disk_usage(root).free

def active_transactions(root):
    directory = root / "update/transactions"
    if not directory.exists():
        return []
    secure_directory(directory, root)
    pending = []
    for entry in directory.iterdir():
        require(not entry.is_symlink(), "unsafe transaction entry")
        if entry.is_file() and entry.suffix == ".json":
            journals = [entry]
        else:
            require(entry.is_dir(), "unknown transaction entry")
            journals = [p for p in (entry / "managed-upgrade.json", entry / "transaction.json") if p.exists()]
            require(len(journals) == 1, "unrecognized transaction directory")
        journal = journals[0]
        private_file(journal, directory)
        state = json.loads(journal.read_text())
        if state.get("phase") not in TERMINAL:
            pending.append(entry)
    return pending

def supervisor(release, envfile, root, action):
    require(action in {"start", "stop"}, "invalid supervisor action")
    script = release / "supervisor/termux_core.sh"
    private_file(script, release)
    if release.name == SOURCE:
        require(migration.digest(script) == SOURCE_SUPERVISOR_SHA256, "source supervisor fingerprint mismatch")
    result = subprocess.run(["bash", str(script), action], cwd=release,
        env={**os.environ, "NOMAD_ENV_FILE": str(envfile), "NOMAD_HOME": str(root)},
        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    require(result.returncode == 0, "managed supervisor " + action + " failed")

def read_tx(root, ident):
    require(re.fullmatch(r"[0-9a-f]{32}", ident or "") is not None, "invalid transaction ID")
    directory = root / "update/transactions" / ident
    secure_directory(directory, root)
    journal = directory / "managed-upgrade.json"
    private_file(journal, directory)
    tx = json.loads(journal.read_text())
    require(tx.get("id") == ident and tx.get("driver") == "managed-upgrade-v1"
            and tx.get("source") == SOURCE and tx.get("target") == TARGET, "transaction identity mismatch")
    return directory, journal, tx

def record(path, tx, phase):
    tx["phase"] = phase
    tx["updatedAt"] = int(time.time())
    migration.atomic_json(path, tx)

def probe_native(stage):
    # Requiring the JavaScript wrapper alone does not load the native addon.
    code = "const D=require('better-sqlite3');const db=new D(':memory:');if(db.prepare('select 1 as n').get().n!==1)process.exit(1);db.close();"
    result = subprocess.run(["node", "-e", code], cwd=stage, stdin=subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    require(result.returncode == 0, "native SQLite addon failed its isolated probe")


def prepare(ctx, package, expected):
    root = ctx["root"]
    fd = acquire_lock(root)
    scratch = None
    directory = None
    try:
        require(not active_transactions(root), "another transaction requires attention")
        require(not (root / "releases" / TARGET).exists(), "target release already exists")
        require(available(root) >= package.stat().st_size + 576 * 1024 * 1024, "insufficient verification scratch storage")
        manifest, scratch, payload = package_check(package, expected, ctx)
        require(available(root) >= manifest["storage"]["requiredBytes"] + manifest["storage"].get("safetyMarginBytes", 0),
                "insufficient preparation storage")
        ident = uuid.uuid4().hex
        parent = root / "update/transactions"
        parent.mkdir(mode=0o700, exist_ok=True)
        secure_directory(parent, root)
        directory = parent / ident
        directory.mkdir(mode=0o700)
        journal = directory / "managed-upgrade.json"
        tx = dict(id=ident, driver="managed-upgrade-v1", source=SOURCE, target=TARGET,
                  packageSha256=expected, signerKeyId=KEY_ID, schema=ctx["schema"], ledger=ctx["ledger"],
                  appKeyFingerprint=app_key_fingerprint(ctx["config"], ctx["env"]))
        record(journal, tx, "preparing")
        retained = directory / "signed-package.tar.gz"
        with package.open("rb") as src, retained.open("xb") as dst:
            shutil.copyfileobj(src, dst, 1024 * 1024)
        os.chmod(retained, 0o600)
        require(migration.digest(retained) == expected, "retained package checksum mismatch")
        stage = directory / "release"
        update.verify_payload(payload, manifest, stage)
        migration.verify_staged_release(stage, manifest)
        probe_native(stage)
        require(json.loads((stage / "release.json").read_text()).get("gitRevision") == TARGET,
                "staged application identity mismatch")
        checkpoint = migration.create_checkpoint(directory, ctx["db"], ctx["envfile"], ctx["config"])
        migration.verify_checkpoint(directory, checkpoint)
        tx["checkpoint"] = checkpoint
        record(journal, tx, "prepared")
        return {"id": ident, "phase": "prepared", "activation": "not performed"}
    except BaseException:
        if directory and (directory / "managed-upgrade.json").exists():
            record(directory / "managed-upgrade.json", tx, "failed-preparation")
        raise
    finally:
        if scratch:
            shutil.rmtree(scratch, ignore_errors=True)
        os.close(fd)

def activate(ctx, ident):
    root = ctx["root"]
    fd = acquire_lock(root)
    scratch = None
    journal = None
    quiescing = False
    try:
        directory, journal, tx = read_tx(root, ident)
        require(tx["phase"] == "prepared", "transaction is not prepared")
        require(all(p == directory for p in active_transactions(root)), "another transaction requires attention")
        require(tx["schema"] == ctx["schema"] and tx["ledger"] == ctx["ledger"], "database ledger changed")
        require(app_key_fingerprint(ctx["config"], ctx["env"]) == tx["appKeyFingerprint"], "application key changed")
        package = directory / "signed-package.tar.gz"
        manifest, scratch, _ = package_check(package, tx["packageSha256"], ctx)
        migration.verify_checkpoint(directory, tx["checkpoint"])
        stage = directory / "release"
        migration.verify_staged_release(stage, manifest)
        require(json.loads((stage / "release.json").read_text()).get("gitRevision") == TARGET,
                "staged identity changed")
        target = root / "releases" / TARGET
        require(not target.exists() and not target.is_symlink(), "target release is occupied")
        # Reserve space for the final SQLite copy and configuration; staging already exists.
        config_bytes = sum(p.stat().st_size for p in ctx["config"].rglob("*") if p.is_file() and not p.is_symlink())
        require(available(root) >= ctx["db"].stat().st_size + config_bytes + 64 * 1024 * 1024,
                "insufficient final checkpoint storage")
        record(journal, tx, "quiescing")
        quiescing = True
        supervisor(ctx["release"], ctx["envfile"], root, "stop")
        schema, ledger = database_state(ctx["db"])
        require(schema == tx["schema"] and ledger == tx["ledger"], "database ledger changed during stop")
        final = migration.create_checkpoint(directory, ctx["db"], ctx["envfile"], ctx["config"], "final-checkpoint")
        migration.verify_checkpoint(directory, final)
        tx["finalCheckpoint"] = final
        record(journal, tx, "checkpoint-verified")
        record(journal, tx, "activating")
        os.rename(stage, target)
        link = root / ("current." + ident + ".new")
        os.symlink(os.path.relpath(target, root), link)
        os.replace(link, root / "current")
        record(journal, tx, "starting")
        supervisor(target, ctx["envfile"], root, "start")
        for attempt in range(30):
            try:
                migration.health_check(ctx["env"])
                break
            except migration.MigrationError:
                if attempt == 29:
                    raise
                time.sleep(1)
        pid = int((root / "run/core/web.pid").read_text().split()[0])
        require(trust.observe_supervisor_cwd(pid) == target, "running candidate process identity mismatch")
        require((root / "current").resolve(strict=True) == target, "active pointer mismatch")
        require(database_state(ctx["db"]) == (tx["schema"], tx["ledger"]), "database state changed")
        require(app_key_fingerprint(ctx["config"], ctx["env"]) == tx["appKeyFingerprint"], "application key changed")
        record(journal, tx, "complete")
        return {"id": ident, "phase": "complete", "revision": TARGET, "health": "HTTP 200"}
    except BaseException:
        if quiescing and journal:
            record(journal, tx, "recovery-required")
        raise
    finally:
        if scratch:
            shutil.rmtree(scratch, ignore_errors=True)
        os.close(fd)

def cancel(ctx, ident):
    fd = acquire_lock(ctx["root"])
    try:
        directory, journal, tx = read_tx(ctx["root"], ident)
        require(tx["phase"] == "prepared", "only an unactivated prepared transaction can be cancelled")
        record(journal, tx, "cancelled")
        return {"id": ident, "phase": "cancelled", "artifacts": "retained"}
    finally:
        os.close(fd)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--supervisor-pid", type=int, required=True)
    commands = parser.add_subparsers(dest="action", required=True)
    p = commands.add_parser("prepare")
    p.add_argument("--package", type=Path, required=True)
    p.add_argument("--sha256", required=True)
    p.add_argument("--confirm", required=True)
    a = commands.add_parser("activate")
    a.add_argument("--id", required=True)
    a.add_argument("--confirm", required=True)
    c = commands.add_parser("cancel")
    c.add_argument("--id", required=True)
    c.add_argument("--confirm", required=True)
    args = parser.parse_args()
    try:
        expected = "PREPARE" if args.action == "prepare" else args.action.upper() + " " + args.id
        migration.confirm(expected, args.confirm, False)
        ctx = context(args.supervisor_pid)
        if args.action == "prepare":
            result = prepare(ctx, args.package, args.sha256)
        elif args.action == "activate":
            result = activate(ctx, args.id)
        else:
            result = cancel(ctx, args.id)
        print(json.dumps(result, sort_keys=True))
        return 0
    except (UpgradeError, migration.MigrationError, update.UpdateError, trust.TrustError,
            OSError, ValueError, KeyError, sqlite3.Error, subprocess.SubprocessError) as exc:
        print(json.dumps({"ok": False, "reason": str(exc)}), file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
