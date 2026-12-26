#!/usr/bin/env python3
"""Owner-confirmed first source-to-managed migration driver for Termux.

This is deliberately separate from the browser updater. It is pinned to the
reviewed 6B Final source/candidate pair, requires native Termux identity,
production trust validation, a complete signed package and a terminal prompt
confirmation for preparation and activation. It never restores or rolls back
automatically. Focused tests exercise only temporary synthetic runtimes.
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sqlite3
import stat
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
sys.path.insert(0, str(Path(__file__).resolve().parent))

import offgrid_production_trust_adapter as trust
import offgrid_update_prototype as updater

SOURCE_REVISION = "a35452f499538117374483e21d0d40764a9324a6"
TARGET_REVISION = "39032f83a24bffdc21ccaec3dfd79b0011860a84"
RUNTIME_NAME = "nomad-m2b"
SOURCE_SUPERVISOR_SHA256 = "ce86fd4b45694afe50cb23c0e559750f79f2c33fc43f85f3fdc08b661779bddd"
TERMINAL = {"complete", "failed-preparation", "cancelled"}


class MigrationError(Exception):
    pass


def fail(message: str) -> None:
    raise MigrationError(message)


def canonical(path: Path, label: str, *, exists: bool = True) -> Path:
    if not path.is_absolute() or path.is_symlink():
        fail(f"{label} must be an absolute, non-symlink path")
    try:
        value = path.resolve(strict=exists)
    except OSError as exc:
        raise MigrationError(f"{label} is unavailable") from exc
    if value != path:
        fail(f"{label} resolves through an alias")
    return value


def verified_supervisor(source: Path) -> Path:
    """Resolve the pinned legacy supervisor from the checkout, not admin/."""
    source = canonical(source, "source application")
    if source.name != "admin" or not source.is_dir():
        fail("source application is not the checkout's admin directory")
    checkout = canonical(source.parent, "legacy checkout root")
    script = checkout / "install" / "termux_core.sh"
    canonical(script, "legacy supervisor")  # Reject symlinks in the entire path.
    for directory in (checkout, script.parent):
        info = directory.stat()
        if not directory.is_dir() or info.st_uid != os.geteuid() or info.st_mode & 0o022:
            fail("legacy supervisor checkout permissions are unsafe")
    info = script.lstat()
    if not script.is_file() or info.st_uid != os.geteuid() or info.st_mode & 0o022:
        fail("legacy supervisor file permissions are unsafe")
    if digest(script) != SOURCE_SUPERVISOR_SHA256:
        fail("legacy supervisor fingerprint does not match the approved source")
    return script


def atomic_json(path: Path, data: dict) -> None:
    tmp = path.with_name(path.name + f".{os.getpid()}.tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(data, stream, sort_keys=True, separators=(",", ":"))
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp, path)
        dfd = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)
    finally:
        try:
            tmp.unlink()
        except FileNotFoundError:
            pass


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def ensure_termux() -> None:
    prefix = Path(os.environ.get("PREFIX", ""))
    if (os.uname().machine not in {"aarch64", "arm64"} or not prefix.is_dir()
            or prefix.name != "usr" or not (prefix / "bin/termux-info").is_file()
            or os.environ.get("ANDROID_ROOT") is None):
        fail("migration is restricted to native Android ARM64 Termux")
    runtime = subprocess.run(["node", "-e",
        "if(process.platform!=='android'||process.arch!=='arm64'||process.versions.node.split('.')[0]!=='24'||process.versions.modules!=='137')process.exit(1)"],
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    if runtime.returncode != 0:
        fail("installed Node runtime is not the validated Android ARM64 Node 24 / ABI 137")


def production_context(home: Path, root: Path, env_file: Path, source: Path,
                       pids: list[int], key_id: str, package: Path | None = None) -> tuple[dict, Path]:
    ensure_termux()
    home = canonical(home, "Termux home")
    root = canonical(root, "production runtime root")
    env_file = canonical(env_file, "persistent environment file")
    source = canonical(source, "source application")
    if root != home / RUNTIME_NAME or env_file != home / ".nomad_env":
        fail("only the exact configured nomad-m2b production runtime is supported")
    if source.name != "admin" or home not in source.parents:
        fail("source application is not a Termux-home admin checkout")
    if root == source or root in source.parents or source in root.parents:
        fail("source and runtime paths overlap")
    observed = [str(trust.observe_supervisor_cwd(pid)) for pid in pids]
    trust_root, key_path = trust.validate_production_context(
        runtime_root=str(root), environment_file=str(env_file), termux_home=str(home),
        source_admin=str(source), supervisor_cwds=observed, key_id=key_id)
    if trust_root != root:
        fail("production trust validator returned a different runtime")
    verified_supervisor(source)
    if package is not None:
        trust.verify_production_package(str(package), key_id, runtime_root=str(root),
            environment_file=str(env_file), termux_home=str(home), source_admin=str(source),
            supervisor_cwds=observed)
    return {"home": home, "root": root, "env": env_file, "source": source,
            "key": key_path, "observedCwds": observed}, key_path


def live_state(ctx: dict) -> tuple[Path, Path, dict, int, str]:
    root, source, env_file = ctx["root"], ctx["source"], ctx["env"]
    if (root / "current").exists() or (root / "current").is_symlink():
        fail("runtime already has a managed current pointer; first migration is no longer applicable")
    if not (source / "build/bin/server.js").is_file() or not (source / "node_modules").is_dir():
        fail("source application build or dependency directory is missing")
    package = json.loads((source / "package.json").read_text(encoding="utf-8"))
    release = json.loads((source / "release.json").read_text(encoding="utf-8")) if (source / "release.json").is_file() else {}
    if package.get("name") != "project-nomad-admin":
        fail("source application package identity is not OFFGRID")
    revision = str(release.get("gitRevision", ""))
    if revision != SOURCE_REVISION:
        fail("active source revision does not match the approved migration source")
    env = trust.read_env(env_file)
    if env.get("NOMAD_HOME") != str(root):
        fail("persistent environment no longer targets the exact runtime")
    db_value = env.get("DB_FILENAME", str(root / "data/nomad.db"))
    db = canonical(Path(db_value), "production database")
    if root not in db.parents or not db.is_file():
        fail("database is missing or outside the production runtime")
    config = root / "config"
    if not config.is_dir() or config.is_symlink():
        fail("runtime config directory is missing or unsafe")
    with sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=5) as con:
        if con.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            fail("application database integrity check failed")
        schema = int(con.execute("PRAGMA user_version").fetchone()[0])
        tables = {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if "adonis_schema" not in tables:
            fail("application migration ledger is missing")
        ledger = con.execute('SELECT COUNT(*) FROM "adonis_schema"').fetchone()[0]
    return db, config, env, schema, f"ledger:{ledger}"


def acquire_lock(root: Path) -> int:
    update = root / "update"
    update.mkdir(mode=0o700, exist_ok=True)
    if update.is_symlink() or update.resolve(strict=True) != update:
        fail("update directory is symlinked or ambiguous")
    fd = os.open(update / "update.lock", os.O_CREAT | os.O_RDWR, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        os.close(fd)
        fail("another migration operation holds the exclusive lock")
    return fd


def active_transaction(root: Path) -> bool:
    directory = root / "update/transactions"
    if not directory.exists():
        return False
    if directory.is_symlink() or directory.resolve(strict=True) != directory:
        fail("transaction directory is symlinked or ambiguous")
    for child in directory.iterdir():
        if child.is_symlink():
            fail("symlink in transaction directory requires manual review")
        if child.is_dir() and not (child / "transaction.json").is_file():
            fail("orphan transaction directory requires manual review")
    paths = [*directory.glob("*.json"), *directory.glob("*/transaction.json")]
    for path in paths:
        if path.is_symlink() or not path.is_file():
            fail("transaction journal path is unsafe")
        try:
            state = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            fail("malformed transaction journal requires manual review")
        if state.get("phase") not in TERMINAL:
            return True
    return False


def expected_descriptor(schema: int, manifest: dict) -> dict:
    return {"installType": "source", "revision": SOURCE_REVISION,
            "platform": "android", "architecture": "arm64", "nodeMajor": 24,
            "nodeAbi": 137, "schemaVersion": schema}


def validate_signed_candidate(manifest: dict, schema: int, key_id: str) -> None:
    if manifest.get("revision") != TARGET_REVISION or manifest.get("sourceRevision") != SOURCE_REVISION:
        fail("signed package is not bound to the approved source/candidate pair")
    if manifest.get("signer", {}).get("keyId") != key_id:
        fail("signed package signer does not match the selected production key")
    if manifest.get("releaseProvenance", {}).get("kind", "").startswith("isolated-"):
        fail("isolated test-signed package is not a production candidate")
    if (manifest.get("platform"), manifest.get("architecture"), manifest.get("nodeMajor"), manifest.get("nodeAbi")) != ("android", "arm64", 24, 137):
        fail("signed package does not match the validated Termux runtime")
    if manifest.get("database") != {"schemaFrom": schema, "schemaTo": schema, "migrations": []}:
        fail("candidate database declaration differs from the approved migration-free path")
    if not any(item == {"installType": "source", "revision": SOURCE_REVISION} for item in manifest.get("supportedFrom", [])):
        fail("signed package does not declare the exact supported source installation")
    updater.check_manifest(manifest, expected_descriptor(schema, manifest))


def verify_staged_release(stage: Path, manifest: dict) -> None:
    if stage.is_symlink() or not stage.is_dir() or stage.resolve(strict=True) != stage:
        fail("staged release is missing or ambiguous")
    file_items = manifest["package"]["files"]
    link_items = manifest["package"].get("symlinks", [])
    files = {str(updater.safe_relative(str(item["path"]), "payload")): item for item in file_items}
    links = {str(updater.safe_relative(str(item["path"]), "payload link")): item for item in link_items}
    if (len(files) != len(file_items) or len(links) != len(link_items) or set(files) & set(links)
            or any(name != item["path"] for name, item in [*files.items(), *links.items()])):
        fail("staged release inventory contains duplicate or noncanonical paths")
    all_names = set(files) | set(links)
    directories = {str(parent) for name in all_names for parent in PurePosixPath(name).parents
                   if str(parent) != "."}
    if directories & all_names:
        fail("staged release inventory has a non-directory parent")
    targets = {}
    for name, item in links.items():
        target = item.get("target")
        if (not isinstance(target, str) or not target or "\x00" in target
                or "\n" in target or PurePosixPath(target).is_absolute()):
            fail("staged release link has an unsafe target")
        parts = list(PurePosixPath(name).parent.parts)
        for part in PurePosixPath(target).parts:
            if part == "..":
                if not parts:
                    fail("staged release link escapes the release")
                parts.pop()
            elif part != ".":
                parts.append(part)
                if "/".join(parts) in links:
                    fail("staged release link chains are not permitted")
        resolved = "/".join(parts)
        if resolved not in files and resolved not in directories:
            fail("staged release link target is not in the signed inventory")
        targets[name] = stage.joinpath(*parts)
    seen_files: set[str] = set()
    seen_links: set[str] = set()
    pending = [stage]
    while pending:
        base = pending.pop()
        with os.scandir(base) as entries:
            for entry in entries:
                path = Path(entry.path)
                rel = path.relative_to(stage).as_posix()
                info = entry.stat(follow_symlinks=False)
                if stat.S_ISLNK(info.st_mode):
                    if rel not in links or os.readlink(path) != links[rel]["target"]:
                        fail("staged release link differs from the signed manifest")
                    seen_links.add(rel)
                elif stat.S_ISDIR(info.st_mode):
                    if rel not in directories:
                        fail("staged release contains an unexpected directory")
                    pending.append(path)
                elif stat.S_ISREG(info.st_mode):
                    record = files.get(rel)
                    if (record is None or info.st_nlink != 1 or info.st_size != record["size"]
                            or digest(path) != record["sha256"]):
                        fail("staged release file differs from the signed manifest")
                    seen_files.add(rel)
                else:
                    fail("staged release contains an unexpected special file")
    if seen_files != set(files) or seen_links != set(links):
        fail("staged release inventory differs from the signed manifest")
    # Resolve only after inventory and all target bytes have been checked.
    for name, target in targets.items():
        try:
            actual = (stage / name).resolve(strict=True)
        except (OSError, RuntimeError) as exc:
            raise MigrationError("staged release link cannot be resolved") from exc
        if actual != target or not updater.under(actual, stage):
            fail("staged release link resolves outside its signed target")


def confirm(expected: str, supplied: str | None, prompt: bool) -> None:
    if supplied is not None:
        value = supplied
    elif prompt and sys.stdin.isatty():
        value = input(f"Type exactly '{expected}' to continue: ")
    else:
        fail("interactive exact confirmation is required")
    if value != expected:
        fail("confirmation did not match; no operation performed")


def prepare(args: argparse.Namespace) -> dict:
    ctx, _ = production_context(Path(args.home), Path(args.runtime_root), Path(args.environment_file),
        Path(args.source_admin), args.supervisor_pid, args.key_id)
    root = ctx["root"]
    package = canonical(Path(args.package), "signed update package")
    incoming_path = root / "update/incoming"
    incoming = canonical(incoming_path, "private package staging directory")
    if root not in incoming.parents or incoming.stat().st_uid != os.geteuid() or incoming.stat().st_mode & 0o077:
        fail("private package staging directory has unsafe ownership or permissions")
    if incoming not in package.parents:
        fail("signed package must be privately staged under runtime update/incoming")
    info = package.stat()
    if info.st_uid != os.geteuid() or info.st_mode & 0o077:
        fail("package must be owned by the Termux service user and mode 0600")
    db, config, env, schema, ledger = live_state(ctx)
    health_check(env)
    confirm(f"PREPARE {SOURCE_REVISION[:7]} TO {TARGET_REVISION[:7]}", args.confirm, True)
    fd = acquire_lock(root)
    scratch = None
    tx_path = None
    try:
        if active_transaction(root):
            fail("a nonterminal transaction already exists")
        if (root / "current").exists() or (root / "current").is_symlink():
            fail("managed pointer appeared after preflight")
        # Trust validation is mandatory and happens before creating a transaction
        # or extracting any candidate files.
        verified_input = trust.verify_production_package(str(package), args.key_id,
            runtime_root=str(root), environment_file=str(ctx["env"]), termux_home=str(ctx["home"]),
            source_admin=str(ctx["source"]), supervisor_cwds=ctx["observedCwds"])
        manifest, scratch, payload = updater.read_outer_package(package, ctx["key"])
        validate_signed_candidate(manifest, schema, args.key_id)
        package_files = manifest.get("package", {}).get("files", [])
        if not any(x.get("path") == "release.json" for x in package_files):
            fail("candidate package is missing release identity metadata")
        config_bytes = sum(p.stat().st_size for p in config.rglob("*") if p.is_file() and not p.is_symlink())
        # Peak includes the incoming archive plus its private transaction copy,
        # expanded release, and both preparation/final paired checkpoints.
        paired_state_bytes = db.stat().st_size + ctx["env"].stat().st_size + config_bytes
        calculated = (2 * package.stat().st_size + payload.stat().st_size
                      + 2 * paired_state_bytes + int(manifest["storage"].get("safetyMarginBytes", 0)))
        required = int(manifest["storage"].get("requiredBytes", 0))
        free_bytes = shutil.disk_usage(root).free
        if required < calculated or free_bytes < required:
            fail("signed package storage requirement is insufficient for extraction and paired checkpoint")
        if free_bytes < 10 * 1024 * 1024 * 1024:
            fail("Termux free storage is below 10 GiB; migration preparation is blocked by storage policy")
        txid = str(uuid.uuid4())
        txdir = root / "update/transactions" / txid
        txdir.mkdir(mode=0o700, parents=True, exist_ok=False)
        tx_path = txdir / "transaction.json"
        transaction = {"format": 1, "driver": "termux-production-migration-v1",
            "updateId": txid, "runtimeRoot": str(root), "sourceRoot": str(ctx["source"]),
            "sourceRevision": SOURCE_REVISION, "targetRevision": TARGET_REVISION,
            "signerKeyId": args.key_id, "phase": "validating-package",
            "createdAt": int(time.time()), "updatedAt": int(time.time()),
            "serviceInterrupted": False, "pointerSwitched": False}
        atomic_json(tx_path, transaction)
        stage = root / "releases" / f".staging-{txid}"
        releases = root / "releases"
        if releases.exists() and (releases.is_symlink() or releases.resolve(strict=True) != releases):
            fail("release directory is symlinked or ambiguous")
        releases.mkdir(mode=0o700, exist_ok=True)
        if (root / "releases" / TARGET_REVISION).exists():
            fail("candidate release destination already exists")
        # Keep an authenticated package copy and source-side expected record in transaction.
        package_copy = txdir / "signed-package.tar.gz"
        shutil.copyfile(package, package_copy)
        os.chmod(package_copy, 0o600)
        if digest(package_copy) != verified_input.get("packageSha256"):
            fail("package changed between signature verification and private staging")
        verified_copy = trust.verify_production_package(str(package_copy), args.key_id,
            runtime_root=str(root), environment_file=str(ctx["env"]), termux_home=str(ctx["home"]),
            source_admin=str(ctx["source"]), supervisor_cwds=ctx["observedCwds"])
        copied_manifest, copied_scratch, copied_payload = updater.read_outer_package(package_copy, ctx["key"])
        if (verified_copy.get("packageSha256") != digest(package_copy)
                or updater.canonical_json(copied_manifest) != updater.canonical_json(manifest)):
            shutil.rmtree(copied_scratch, ignore_errors=True)
            fail("private package copy does not match the validated signed candidate")
        shutil.rmtree(scratch, ignore_errors=True)
        scratch, payload = copied_scratch, copied_payload
        transaction = {**transaction,
            "packageSha256": digest(package_copy), "signerKeyId": args.key_id,
            "databasePath": str(db), "schemaBefore": schema, "schemaAfter": schema,
            "migrationLedger": ledger, "phase": "extracting", "stagePath": str(stage.relative_to(root)),
            "releasePath": str((root / "releases" / TARGET_REVISION).relative_to(root)),
            "serviceInterrupted": False, "pointerSwitched": False,
            "requiredStorageBytes": required, "calculatedStorageBytes": calculated,
            "availableStorageBytesAtPrepare": free_bytes}
        atomic_json(tx_path, transaction)
        # Validate payload bytes and member topology into a private sibling staging tree.
        updater.verify_payload(payload, manifest, stage, probe_native_modules=True)
        release_meta = json.loads((stage / "release.json").read_text(encoding="utf-8"))
        if release_meta.get("gitRevision") != TARGET_REVISION:
            fail("extracted release identity does not match the signed candidate revision")
        transaction["phase"] = "staged"
        transaction["updatedAt"] = int(time.time())
        atomic_json(tx_path, transaction)
        checkpoint = create_checkpoint(txdir, db, ctx["env"], config)
        transaction["checkpoint"] = checkpoint
        transaction["phase"] = "prepared"
        transaction["updatedAt"] = int(time.time())
        atomic_json(tx_path, transaction)
        return {"updateId": txid, "phase": "prepared", "sourceRevision": SOURCE_REVISION,
                "targetRevision": TARGET_REVISION, "packageSha256": transaction["packageSha256"],
                "checkpoint": checkpoint["path"], "activation": "not performed"}
    except (Exception, KeyboardInterrupt) as exc:
        if tx_path and tx_path.exists():
            try:
                tx = json.loads(tx_path.read_text())
                tx["phase"] = "failed-preparation"
                tx["failureType"] = type(exc).__name__
                tx["updatedAt"] = int(time.time())
                atomic_json(tx_path, tx)
            except Exception:
                pass
        raise
    finally:
        if scratch:
            shutil.rmtree(scratch, ignore_errors=True)
        os.close(fd)


def create_checkpoint(txdir: Path, db: Path, env: Path, config: Path,
                      label: str = "paired-checkpoint") -> dict:
    if label not in {"paired-checkpoint", "final-checkpoint"}:
        fail("unsupported checkpoint label")
    checkpoint = txdir / label
    checkpoint.mkdir(mode=0o700)
    db_copy = checkpoint / "database.sqlite"
    source = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
    target = sqlite3.connect(db_copy)
    try:
        source.backup(target)
        if target.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            fail("paired checkpoint SQLite integrity failed")
        schema = int(target.execute("PRAGMA user_version").fetchone()[0])
    finally:
        target.close()
        source.close()
    os.chmod(db_copy, 0o600)
    config_dir = checkpoint / "config"
    config_dir.mkdir(mode=0o700)
    records = []
    for label, path in (("persistent-environment", env),):
        dest = config_dir / label
        shutil.copyfile(path, dest)
        os.chmod(dest, 0o600)
        records.append({"label": label, "sha256": digest(dest), "bytes": dest.stat().st_size})
    if config.is_dir():
        for path in sorted(config.rglob("*")):
            if path.is_symlink():
                fail("symlink in persistent config blocks paired checkpoint")
            if path.is_file():
                rel = path.relative_to(config)
                dest = config_dir / "runtime-config" / rel
                dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                shutil.copyfile(path, dest)
                os.chmod(dest, 0o600)
                records.append({"label": f"runtime-config/{rel.as_posix()}", "sha256": digest(dest), "bytes": dest.stat().st_size})
    record = {"database": "database.sqlite", "databaseSha256": digest(db_copy),
        "databaseBytes": db_copy.stat().st_size, "schemaVersion": schema, "configFiles": records}
    atomic_json(checkpoint / "checkpoint.json", record)
    return {"path": str(checkpoint.relative_to(txdir.parent.parent)), **record}


def read_transaction(root: Path, update_id: str) -> tuple[Path, dict]:
    try:
        uuid.UUID(update_id)
    except ValueError:
        fail("transaction ID must be a UUID")
    path = root / "update/transactions" / update_id / "transaction.json"
    if path.is_symlink() or not path.is_file() or path.stat().st_mode & 0o077:
        fail("transaction journal is missing or has unsafe type/permissions")
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("updateId") != update_id or data.get("runtimeRoot") != str(root):
        fail("transaction target binding does not match runtime")
    if data.get("sourceRevision") != SOURCE_REVISION or data.get("targetRevision") != TARGET_REVISION:
        fail("transaction does not match pinned migration revisions")
    return path, data


def invoke_supervisor(source: Path, env_file: Path, action: str) -> None:
    if action not in {"stop", "start"}:
        fail("unsupported supervisor action")
    script = verified_supervisor(source)
    result = subprocess.run(["bash", str(script), action], cwd=script.parent.parent, env={**os.environ,
        "NOMAD_ENV_FILE": str(env_file), "NOMAD_HOME": str(env_file.parents[0] / RUNTIME_NAME)},
        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120, check=False)
    if result.returncode != 0:
        fail(f"managed service {action} failed (exit {result.returncode})")


def health_check(env: dict, timeout: float = 3.0) -> None:
    port = int(env.get("PORT", "8080"))
    if not 1 <= port <= 65535:
        fail("configured application port is invalid")
    request = urllib.request.Request(f"http://127.0.0.1:{port}/api/health", method="GET")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            if response.status != 200:
                fail("application health endpoint did not return HTTP 200")
    except (OSError, urllib.error.URLError) as exc:
        raise MigrationError("application health endpoint did not return HTTP 200") from exc


def activate(args: argparse.Namespace) -> dict:
    ctx, _ = production_context(Path(args.home), Path(args.runtime_root), Path(args.environment_file),
        Path(args.source_admin), args.supervisor_pid, args.key_id)
    root, source = ctx["root"], ctx["source"]
    confirm(f"ACTIVATE {args.update_id}", args.confirm, True)
    fd = acquire_lock(root)
    tx_path = None
    service_stopped = False
    pointer_changed = False
    stop_attempted = False
    candidate_started = False
    try:
        tx_path, tx = read_transaction(root, args.update_id)
        if tx.get("phase") != "prepared":
            fail("only a prepared migration can be activated")
        _, _, current_env, current_schema, current_ledger = live_state(ctx)
        health_check(current_env)
        if current_schema != tx.get("schemaBefore") or current_ledger != tx.get("migrationLedger"):
            fail("database schema or migration ledger changed after preparation")
        package = root / "update/transactions" / args.update_id / "signed-package.tar.gz"
        if digest(package) != tx.get("packageSha256"):
            fail("retained signed package digest changed after preparation")
        trust.verify_production_package(str(package), args.key_id,
            runtime_root=str(root), environment_file=str(ctx["env"]), termux_home=str(ctx["home"]),
            source_admin=str(source), supervisor_cwds=ctx["observedCwds"])
        manifest, verified_scratch, _ = updater.read_outer_package(package, ctx["key"])
        try:
            validate_signed_candidate(manifest, tx["schemaBefore"], args.key_id)
            if (tx.get("packageSha256") != digest(package)
                    or tx.get("signerKeyId") != args.key_id):
                fail("transaction package/signer binding changed")
        finally:
            shutil.rmtree(verified_scratch, ignore_errors=True)
        current = root / "current"
        if current.exists() or current.is_symlink():
            fail("managed release pointer exists before first-migration activation")
        release = root / "releases" / TARGET_REVISION
        stage = root / tx["stagePath"]
        if not stage.is_dir() or stage.is_symlink() or release.exists():
            fail("staged candidate identity is missing or release destination is occupied")
        verify_staged_release(stage, manifest)
        tx["phase"] = "quiescing"
        tx["updatedAt"] = int(time.time())
        atomic_json(tx_path, tx)
        stop_attempted = True
        invoke_supervisor(source, ctx["env"], "stop")
        service_stopped = True
        tx["serviceInterrupted"] = True
        tx["phase"] = "final-checkpoint"
        tx["updatedAt"] = int(time.time())
        atomic_json(tx_path, tx)
        db, config, env, schema, ledger = live_state(ctx)
        if schema != tx["schemaBefore"] or ledger != tx["migrationLedger"]:
            fail("database schema or migration ledger changed since preparation")
        # Refresh the paired final checkpoint after quiescence, preserving the preparation checkpoint.
        txdir = tx_path.parent
        final = create_checkpoint(txdir, db, ctx["env"], config, "final-checkpoint")
        tx["finalCheckpoint"] = final
        tx["phase"] = "checkpoint-verified"
        tx["updatedAt"] = int(time.time())
        atomic_json(tx_path, tx)
        verify_checkpoint(txdir, final)
        tx["phase"] = "activating"
        atomic_json(tx_path, tx)
        os.replace(stage, release)
        temp_link = root / f"current.{args.update_id}.new"
        os.symlink(os.path.relpath(release, root), temp_link)
        os.replace(temp_link, current)
        pointer_changed = True
        tx["pointerSwitched"] = True
        tx["phase"] = "starting"
        tx["updatedAt"] = int(time.time())
        atomic_json(tx_path, tx)
        invoke_supervisor(source, ctx["env"], "start")
        candidate_started = True
        service_stopped = False
        tx["phase"] = "health-checking"
        atomic_json(tx_path, tx)
        health_check(env)
        tx["phase"] = "complete"
        tx["healthVerified"] = True
        tx["completedAt"] = int(time.time())
        tx["updatedAt"] = tx["completedAt"]
        atomic_json(tx_path, tx)
        return {"updateId": args.update_id, "phase": "complete", "revision": TARGET_REVISION,
                "health": "HTTP 200", "rollback": "not performed"}
    except Exception as exc:
        if tx_path and tx_path.exists():
            try:
                tx = json.loads(tx_path.read_text(encoding="utf-8"))
                if pointer_changed:
                    tx["phase"] = "recovery-required"
                    tx["failureType"] = type(exc).__name__
                    if candidate_started or service_stopped:
                        try:
                            invoke_supervisor(source, ctx["env"], "stop")
                            tx["candidateStoppedAfterFailure"] = True
                        except Exception:
                            tx["candidateStoppedAfterFailure"] = False
                    tx["recoveryRequiredReason"] = "candidate activation failed; pointer and paired checkpoints retained; no automatic rollback performed"
                else:
                    tx["phase"] = "failed-preparation"
                    tx["failureType"] = type(exc).__name__
                    # If stop succeeded but activation did not switch, restart the unchanged source.
                    if stop_attempted:
                        try:
                            invoke_supervisor(source, ctx["env"], "start")
                            tx["sourceRestartedAfterFailure"] = True
                        except Exception:
                            tx["sourceRestartedAfterFailure"] = False
                tx["updatedAt"] = int(time.time())
                atomic_json(tx_path, tx)
            except Exception:
                pass
        raise
    finally:
        os.close(fd)


def cancel(args: argparse.Namespace) -> dict:
    ctx, _ = production_context(Path(args.home), Path(args.runtime_root), Path(args.environment_file),
        Path(args.source_admin), args.supervisor_pid, args.key_id)
    root = ctx["root"]
    confirm(f"CANCEL {args.update_id}", args.confirm, True)
    fd = acquire_lock(root)
    try:
        tx_path, tx = read_transaction(root, args.update_id)
        if tx.get("phase") not in {"validating-package", "extracting", "staged", "prepared"} or tx.get("pointerSwitched") is True:
            fail("only a pre-activation transaction can be cancelled")
        tx["phase"] = "cancelled"
        tx["cancelledAt"] = int(time.time())
        tx["updatedAt"] = tx["cancelledAt"]
        tx["cancellation"] = "operator-confirmed; artifacts retained for review"
        atomic_json(tx_path, tx)
        return {"updateId": args.update_id, "phase": "cancelled", "artifacts": "retained"}
    finally:
        os.close(fd)


def reconcile(args: argparse.Namespace) -> dict:
    """Revalidate a failed pre-switch preparation without activating anything."""
    ctx, _ = production_context(Path(args.home), Path(args.runtime_root), Path(args.environment_file),
        Path(args.source_admin), args.supervisor_pid, args.key_id)
    root = ctx["root"]
    confirm(f"RECONCILE {args.update_id}", args.confirm, True)
    fd = acquire_lock(root)
    try:
        tx_path, tx = read_transaction(root, args.update_id)
        if (tx.get("phase") != "failed-preparation" or tx.get("failureType") != "MigrationError"
                or tx.get("pointerSwitched") is not False or tx.get("serviceInterrupted") is not False
                or any(k in tx for k in ("finalCheckpoint", "sourceRestartedAfterFailure",
                                          "candidateStoppedAfterFailure", "recoveryRequiredReason"))
                or tx.get("sourceRoot") != str(ctx["source"]) or tx.get("signerKeyId") != args.key_id):
            fail("only a verified pre-switch staged failure can be reconciled")
        if active_transaction(root):
            fail("another nonterminal transaction exists")
        stage = root / "releases" / (".staging-" + args.update_id)
        if (tx.get("stagePath") != stage.relative_to(root).as_posix()
                or tx.get("releasePath") != "releases/" + TARGET_REVISION
                or (root / "releases" / TARGET_REVISION).exists()
                or (root / "releases" / TARGET_REVISION).is_symlink()):
            fail("transaction stage or release binding differs")
        db, config, env, schema, ledger = live_state(ctx)
        health_check(env)
        if (str(db) != tx.get("databasePath") or schema != tx.get("schemaBefore")
                or ledger != tx.get("migrationLedger")):
            fail("live database identity or migration ledger changed")
        package = tx_path.parent / "signed-package.tar.gz"
        if package.is_symlink() or digest(package) != tx.get("packageSha256"):
            fail("retained package differs from transaction")
        trust.verify_production_package(str(package), args.key_id, runtime_root=str(root),
            environment_file=str(ctx["env"]), termux_home=str(ctx["home"]),
            source_admin=str(ctx["source"]), supervisor_cwds=ctx["observedCwds"])
        manifest, scratch, _ = updater.read_outer_package(package, ctx["key"])
        try:
            validate_signed_candidate(manifest, schema, args.key_id)
            checkpoint = tx.get("checkpoint", {})
            if checkpoint.get("path") != f"transactions/{args.update_id}/paired-checkpoint":
                fail("paired checkpoint binding differs")
            verify_checkpoint(tx_path.parent, checkpoint)
            verify_staged_release(stage, manifest)
        finally:
            shutil.rmtree(scratch, ignore_errors=True)
        # Keep failure evidence. Activation still independently verifies the stage
        # and creates a fresh paired checkpoint after managed quiescence.
        tx["reconciliation"] = {"previousPhase": tx["phase"], "failureType": tx["failureType"],
                                "verifiedAt": int(time.time())}
        tx["phase"] = "prepared"
        tx["updatedAt"] = int(time.time())
        atomic_json(tx_path, tx)
        return {"updateId": args.update_id, "phase": "prepared", "activation": "not performed",
                "checkpoint": checkpoint["path"], "stagedRelease": "verified"}
    finally:
        os.close(fd)


def verify_checkpoint(txdir: Path, record: dict) -> None:
    checkpoint = (txdir.parent.parent / record["path"]).resolve(strict=True)
    if txdir not in checkpoint.parents:
        fail("checkpoint path escapes transaction directory")
    saved = json.loads((checkpoint / "checkpoint.json").read_text(encoding="utf-8"))
    db = checkpoint / "database.sqlite"
    if digest(db) != saved.get("databaseSha256") or db.stat().st_size != saved.get("databaseBytes"):
        fail("paired checkpoint database checksum failed")
    with sqlite3.connect(f"file:{db}?mode=ro", uri=True) as con:
        if con.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            fail("paired checkpoint database integrity failed")
    for item in saved.get("configFiles", []):
        file = checkpoint / "config" / item["label"]
        if digest(file) != item["sha256"] or file.stat().st_size != item["bytes"]:
            fail("paired checkpoint configuration checksum failed")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)
    for name in ("prepare", "activate", "cancel", "reconcile"):
        q = sub.add_parser(name)
        q.add_argument("--home", required=True)
        q.add_argument("--runtime-root", required=True)
        q.add_argument("--environment-file", required=True)
        q.add_argument("--source-admin", required=True)
        q.add_argument("--supervisor-pid", required=True, action="append", type=int)
        q.add_argument("--key-id", required=True)
        q.add_argument("--confirm")
        if name == "prepare":
            q.add_argument("--package", required=True)
        else:
            q.add_argument("--update-id", required=True)
    args = p.parse_args()
    try:
        if args.command == "prepare":
            result = prepare(args)
        elif args.command == "activate":
            result = activate(args)
        elif args.command == "reconcile":
            result = reconcile(args)
        else:
            result = cancel(args)
        print(json.dumps(result, sort_keys=True))
        return 0
    except (MigrationError, trust.TrustError, updater.UpdateError, OSError, ValueError,
            json.JSONDecodeError, subprocess.SubprocessError) as exc:
        print(json.dumps({"ok": False, "reason": str(exc)}, sort_keys=True), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
