#!/usr/bin/env python3
"""Isolated-only staged update prototype for OFFGRID (Milestone 6B.2).

This program accepts only disposable fixture runtimes under OS temporary
directories or positively marked, isolated Termux test runtimes. It has no
production mode and cannot target a production installation.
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
import subprocess
import sys
import tarfile
import tempfile
import time
import uuid


class UpdateError(Exception):
    pass


def fail(message: str) -> None:
    raise UpdateError(message)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def canonical_json(value: object) -> bytes:
    return (json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n").encode()


def read_json(path: Path) -> dict:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        fail(f"Cannot read valid JSON from {path.name}: {exc}")
    if not isinstance(value, dict):
        fail(f"Expected an object in {path.name}.")
    return value


def write_json_atomic(path: Path, value: dict) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    temp = path.with_name(path.name + f".{os.getpid()}.tmp")
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(canonical_json(value))
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
        dirfd = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(dirfd)
        finally:
            os.close(dirfd)
    finally:
        try:
            temp.unlink()
        except FileNotFoundError:
            pass


def under(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def fixture_runtime(root_arg: str, fixture_flag: bool, android_test_flag: bool = False,
                    runtime_id: str | None = None) -> tuple[Path, dict]:
    if fixture_flag == android_test_flag:
        fail("Select exactly one explicit target mode: --fixture-only or --android-test-only.")
    root = Path(root_arg).expanduser()
    if root.is_symlink():
        fail("Runtime root cannot be a symlink.")
    root = root.resolve(strict=True)
    if fixture_flag:
        tmp_roots = {Path(tempfile.gettempdir()).resolve(), Path("/tmp").resolve(), Path("/private/tmp").resolve()}
        if not any(under(root, candidate) for candidate in tmp_roots):
            fail("Fixture runtime must be inside the OS temporary directory.")
    else:
        home = Path(os.environ.get("HOME", "")).resolve(strict=True)
        prefix = Path(os.environ.get("PREFIX", ""))
        if (os.uname().machine not in {"aarch64", "arm64"} or not prefix.is_dir()
                or prefix.name != "usr" or not (prefix / "bin/termux-info").is_file()):
            fail("Android test target requires a native ARM64 Termux environment.")
        if root.parent != home or not root.name.startswith("offgrid-update-6b3a-"):
            fail("Android test runtime must be a dedicated offgrid-update-6b3a-* child of Termux HOME.")
        if not runtime_id or not re.fullmatch(r"6b3a-[a-f0-9-]{12,64}", runtime_id):
            fail("Android test targeting requires its explicit unique runtime ID.")
        marker = read_json(root / ".offgrid-isolated-test.json")
        if marker.get("runtimeId") != runtime_id or marker.get("canonicalRoot") != str(root):
            fail("Android test marker identity or canonical path does not match the requested target.")
        if marker.get("productionTargetingDisabled") is not True or marker.get("mode") != "isolated-android-test":
            fail("Android test marker does not positively disable production targeting.")
    descriptor = read_json(root / "offgrid-runtime.json")
    expected_flag = descriptor.get("fixtureOnly") is True if fixture_flag else (
        descriptor.get("isolatedAndroidTestOnly") is True and descriptor.get("productionTargetingDisabled") is True
        and descriptor.get("runtimeId") == runtime_id and descriptor.get("canonicalRoot") == str(root))
    if descriptor.get("format") != 1 or not expected_flag:
        fail("Runtime is not a positively marked format-1 isolated target.")
    if descriptor.get("installType") not in {"source", "prebuilt"}:
        fail("Fixture installType must be source or prebuilt.")
    if not fixture_flag:
        protected = marker.get("protectedPaths")
        if not isinstance(protected, list) or not protected:
            fail("Android test marker must enumerate protected production paths.")
        for item in protected:
            protected_path = Path(str(item)).resolve(strict=False)
            if under(root, protected_path) or under(protected_path, root):
                fail("Isolated target overlaps a protected production/source path.")
        runtime_paths(root, descriptor)
        for rel in descriptor.get("contentRoots", []):
            path = root / safe_relative(str(rel), "authorized content root")
            if path.is_symlink() or not under(path.resolve(strict=True), root):
                fail("An authorized content root is missing or escapes the isolated runtime.")
    return root, descriptor


def resolve_runtime(args: argparse.Namespace) -> tuple[Path, dict]:
    return fixture_runtime(args.runtime, getattr(args, "fixture_only", False),
                           getattr(args, "android_test_only", False), getattr(args, "runtime_id", None))


def safe_relative(value: str, label: str) -> PurePosixPath:
    p = PurePosixPath(value)
    if p.is_absolute() or not p.parts or any(part in {"", ".", ".."} for part in p.parts):
        fail(f"Unsafe {label} path: {value!r}")
    if "\x00" in value or "\n" in value:
        fail(f"Invalid {label} path.")
    return p


def safe_revision(value: object) -> str:
    text = str(value)
    path = safe_relative(text, "release revision")
    if len(path.parts) != 1 or len(text) > 80:
        fail("Release revision must be one safe path component.")
    return text


def runtime_paths(root: Path, descriptor: dict) -> dict[str, Path]:
    keys = ("activePointer", "configPath", "databasePath", "keyFile")
    values: dict[str, Path] = {}
    for key in keys:
        rel = safe_relative(str(descriptor.get(key, "")), key)
        path = root.joinpath(*rel.parts)
        resolved_parent = path.parent.resolve(strict=True)
        if not under(resolved_parent, root):
            fail(f"{key} parent escapes fixture runtime.")
        values[key] = path
    config_files = descriptor.get("configFiles")
    if not isinstance(config_files, list) or not config_files:
        fail("Fixture must enumerate configFiles explicitly.")
    for item in config_files:
        rel = safe_relative(str(item), "config file")
        path = root.joinpath(*rel.parts)
        if not path.is_file() or path.is_symlink() or not under(path.resolve(), root):
            fail("A listed persistent configuration file is missing or unsafe.")
    if descriptor["keyFile"] not in config_files:
        fail("keyFile must be included in configFiles checkpoint set.")
    for key in ("configPath", "databasePath", "keyFile"):
        p = values[key]
        if not p.is_file() or p.is_symlink() or not under(p.resolve(), root):
            fail(f"Configured {key} is missing or unsafe.")
    return values


def effective_key(config_path: Path) -> str:
    """Read exactly one APP_KEY assignment without sourcing/executing a file."""
    found: list[str] = []
    for line in config_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped.startswith("export "):
            stripped = stripped[7:].lstrip()
        if stripped.startswith("APP_KEY="):
            raw = stripped[len("APP_KEY="):].strip()
            if len(raw) >= 2 and raw[0] == raw[-1] and raw[0] in "\"'":
                raw = raw[1:-1]
            if not raw or "$" in raw or "`" in raw:
                fail("APP_KEY is empty or uses unresolved shell expansion.")
            found.append(raw)
    if len(found) != 1:
        fail("Effective APP_KEY is missing or ambiguous in the declared key file.")
    return found[0]


def verify_signature(manifest_path: Path, signature_path: Path, public_key: Path) -> None:
    if not public_key.is_file() or public_key.is_symlink():
        fail("Trusted public signing key is unavailable or unsafe.")
    verifier = "const c=require('node:crypto'),f=require('node:fs');"
    verifier += "const ok=c.verify(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[3]),f.readFileSync(process.argv[2]));process.exit(ok?0:1);"
    result = subprocess.run(
        ["node", "-e", verifier, str(manifest_path), str(signature_path), str(public_key)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False,
    )
    if result.returncode != 0:
        fail("Release manifest signature is invalid or untrusted.")


def read_outer_package(archive: Path, trusted_key: Path) -> tuple[dict, Path, Path]:
    if not archive.is_file() or archive.is_symlink():
        fail("Update archive must be a regular local file.")
    scratch = Path(tempfile.mkdtemp(prefix="offgrid-update-verify-"))
    os.chmod(scratch, 0o700)
    try:
        limits = {"manifest.json": 32 * 1024 * 1024, "manifest.sig": 4096,
                  "payload.tar.gz": 512 * 1024 * 1024}
        seen = set()
        # Streaming avoids rewinding gzip for each member, regardless of order.
        with tarfile.open(archive, "r|gz") as tf:
            for member in tf:
                name = member.name
                if name not in limits or name in seen or not member.isfile():
                    fail("Update container must contain only manifest.json, manifest.sig and payload.tar.gz.")
                if member.size < 0 or member.size > limits[name]:
                    fail("Update container member exceeds the prototype size limit.")
                seen.add(name)
                extracted = tf.extractfile(member)
                if extracted is None:
                    fail("Update container member cannot be read.")
                destination = scratch / name
                with extracted, destination.open("xb") as output:
                    # The signed payload can be hundreds of MiB. Stream it to
                    # private scratch storage instead of buffering it in RAM.
                    shutil.copyfileobj(extracted, output, length=1024 * 1024)
        if seen != set(limits):
            fail("Update container must contain only manifest.json, manifest.sig and payload.tar.gz.")
        manifest_path = scratch / "manifest.json"
        verify_signature(manifest_path, scratch / "manifest.sig", trusted_key)
        manifest = read_json(manifest_path)
        payload = scratch / "payload.tar.gz"
        package = manifest.get("package", {})
        if package.get("format") != 1 or package.get("sha256") != sha256(payload):
            fail("Payload hash or package format is invalid.")
        if package.get("bytes") != payload.stat().st_size:
            fail("Payload byte length does not match the signed manifest.")
        return manifest, scratch, payload
    except BaseException:
        shutil.rmtree(scratch, ignore_errors=True)
        raise


def check_manifest(manifest: dict, descriptor: dict) -> None:
    if manifest.get("format") != 1:
        fail("Unsupported manifest format.")
    if manifest.get("packageFormat") != 1:
        fail("Unsupported package format.")
    for key in ("version", "revision", "sourceRevision", "platform", "architecture", "nodeMajor", "nodeAbi"):
        if key not in manifest or not isinstance(manifest[key], (str, int)) or str(manifest[key]) == "":
            fail(f"Manifest is missing {key}.")
    if not isinstance(manifest["version"], str) or not isinstance(manifest["sourceRevision"], str):
        fail("Application version and source revision must be strings.")
    safe_revision(manifest["revision"])
    if manifest["platform"] != descriptor.get("platform") or manifest["architecture"] != descriptor.get("architecture"):
        fail("Update target platform/architecture is incompatible with this fixture.")
    if manifest["nodeMajor"] != descriptor.get("nodeMajor") or manifest["nodeAbi"] != descriptor.get("nodeAbi"):
        fail("Update Node version or native module ABI is incompatible with this fixture.")
    supported = manifest.get("supportedFrom")
    if not isinstance(supported, list) or not any(
        isinstance(item, dict) and item.get("installType") == descriptor.get("installType")
        and item.get("revision") == descriptor.get("revision") for item in supported
    ):
        fail("Manifest does not support this installation type and current revision.")
    db = manifest.get("database")
    if not isinstance(db, dict) or not isinstance(db.get("schemaFrom"), int) or not isinstance(db.get("schemaTo"), int):
        fail("Database compatibility declaration is malformed.")
    if db["schemaFrom"] != descriptor.get("schemaVersion"):
        fail("Database schema does not match the declared update path.")
    if db["schemaTo"] < db["schemaFrom"]:
        fail("Downgrade migrations are not supported.")
    required_runtime = manifest.get("requiredRuntime")
    if not isinstance(required_runtime, dict):
        fail("Required runtime compatibility metadata is missing.")
    for key in ("platform", "architecture", "nodeMajor", "nodeAbi"):
        if required_runtime.get(key) != descriptor.get(key):
            fail(f"Required runtime {key} is incompatible with this fixture.")
    payload = manifest.get("package")
    if not isinstance(payload, dict) or not isinstance(payload.get("files"), list):
        fail("Payload file manifest is missing.")
    seen: set[str] = set()
    for item in payload["files"]:
        if not isinstance(item, dict) or not all(k in item for k in ("path", "size", "sha256")):
            fail("Malformed payload file record.")
        p = str(safe_relative(str(item["path"]), "payload"))
        if p in seen:
            fail("Duplicate payload path in manifest.")
        seen.add(p)
        if not isinstance(item["size"], int) or item["size"] < 0 or not re.fullmatch(r"[a-fA-F0-9]{64}", str(item["sha256"])):
            fail("Invalid payload file size or digest.")
    if not seen:
        fail("Payload file manifest is empty.")
    migrations = db.get("migrations")
    if not isinstance(migrations, list):
        fail("Database migration list is required, even when empty.")
    current = db["schemaFrom"]
    for item in migrations:
        if (not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"]
                or item.get("from") != current or not isinstance(item.get("to"), int) or item["to"] <= current):
            fail("Migration sequence is malformed or discontinuous.")
        safe_relative(str(item.get("path", "")), "migration")
        current = item["to"]
    if current != db["schemaTo"]:
        fail("Migration sequence does not reach declared schemaTo.")
    optional_services = manifest.get("optionalServices", {})
    if not isinstance(optional_services, dict):
        fail("Optional service compatibility metadata is malformed.")
    accepted_optional = {"preserve", "compatible", "not-installed", "not-applicable"}
    for service, declaration in optional_services.items():
        accepted_declaration = (declaration is True or
            isinstance(declaration, str) and declaration in accepted_optional or
            isinstance(declaration, dict) and declaration.get("status") in accepted_optional)
        if not isinstance(service, str) or not re.fullmatch(r"[a-zA-Z0-9._-]{1,50}", service) or not accepted_declaration:
            fail(f"Optional-service compatibility is unresolved for: {service}.")
    provenance = manifest.get("releaseProvenance")
    if not isinstance(provenance, dict) or not all(provenance.get(key) for key in ("kind", "keyId")):
        fail("Release provenance/signing key identity is missing.")
    storage = manifest.get("storage")
    if not isinstance(storage, dict) or not isinstance(storage.get("requiredBytes"), int) or storage["requiredBytes"] <= 0:
        fail("Required storage declaration is missing or invalid.")
    if not isinstance(storage.get("safetyMarginBytes", 16 * 1024 * 1024), int) or storage.get("safetyMarginBytes", 16 * 1024 * 1024) < 0:
        fail("Storage safety margin is invalid.")
    native_modules = manifest.get("nativeModules", [])
    if not isinstance(native_modules, list) or any(not isinstance(name, str) or not name for name in native_modules):
        fail("Native dependency declaration is malformed.")


def lock_runtime(root: Path):
    lock_dir = root / "update"
    lock_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    lock_path = lock_dir / "update.lock"
    fd = os.open(lock_path, os.O_RDWR | os.O_CREAT, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        os.close(fd)
        fail("Another update operation holds the exclusive lock.")
    return fd


def current_target(root: Path, pointer: Path) -> Path:
    if not pointer.is_symlink():
        fail("Active release pointer must be a symlink for this prototype.")
    target = pointer.resolve(strict=True)
    if not under(target, root) or not target.is_dir():
        fail("Active release pointer is broken or escapes the fixture runtime.")
    return target


def db_schema(db_path: Path, migration_table: str) -> int:
    if not migration_table.replace("_", "").isalnum():
        fail("Unsafe migration ledger table identifier.")
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=5)
    try:
        integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
        if integrity != "ok":
            fail("Database integrity check failed.")
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if migration_table not in tables:
            fail("Declared migration ledger is missing.")
        return int(conn.execute("PRAGMA user_version").fetchone()[0])
    finally:
        conn.close()


def copy_checkpoint(root: Path, txdir: Path, descriptor: dict, paths: dict[str, Path], label: str) -> dict:
    checkpoint = txdir / label
    checkpoint.mkdir(mode=0o700, parents=True, exist_ok=False)
    db_destination = checkpoint / "database.sqlite"
    source = sqlite3.connect(f"file:{paths['databasePath']}?mode=ro", uri=True, timeout=10)
    destination = sqlite3.connect(db_destination)
    try:
        source.backup(destination)
        if destination.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            fail("Database recovery checkpoint failed integrity verification.")
        schema = int(destination.execute("PRAGMA user_version").fetchone()[0])
    finally:
        destination.close()
        source.close()
    os.chmod(db_destination, 0o600)
    config_records = []
    config_dir = checkpoint / "config"
    config_dir.mkdir(mode=0o700)
    for rel in descriptor["configFiles"]:
        src = root / safe_relative(str(rel), "config file")
        dst = config_dir / safe_relative(str(rel), "config file")
        dst.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
        os.chmod(dst, 0o600)
        config_records.append({"path": str(rel), "sha256": sha256(dst), "bytes": dst.stat().st_size})
    record = {"database": "database.sqlite", "databaseSha256": sha256(db_destination), "databaseBytes": db_destination.stat().st_size,
              "schemaVersion": schema, "configFiles": config_records}
    write_json_atomic(checkpoint / "checkpoint.json", record)
    os.chmod(checkpoint / "checkpoint.json", 0o600)
    return {"path": str(checkpoint.relative_to(root)), **record}


def verify_checkpoint(root: Path, checkpoint: dict) -> Path:
    path = root / safe_relative(str(checkpoint["path"]), "checkpoint")
    record = read_json(path / "checkpoint.json")
    db = path / "database.sqlite"
    if sha256(db) != record.get("databaseSha256") or db.stat().st_size != record.get("databaseBytes"):
        fail("Checkpoint database digest/size mismatch.")
    conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        if conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            fail("Checkpoint database integrity check failed.")
    finally:
        conn.close()
    for item in record.get("configFiles", []):
        file = path / "config" / safe_relative(item["path"], "checkpoint config")
        if sha256(file) != item["sha256"] or file.stat().st_size != item["bytes"]:
            fail("Checkpoint configuration digest/size mismatch.")
    return path


def run_hook(root: Path, descriptor: dict, action: str) -> None:
    hooks = descriptor.get("hooks", {})
    rel = hooks.get(action)
    if not rel:
        fail(f"Fixture is missing the {action} hook.")
    path = root / safe_relative(str(rel), "hook")
    if not path.is_file() or path.is_symlink() or not under(path.resolve(), root):
        fail(f"Fixture {action} hook is missing or unsafe.")
    result = subprocess.run([str(path)], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, check=False)
    if result.returncode != 0:
        fail(f"Fixture {action} hook failed (exit {result.returncode}).")


def test_interrupt(args: argparse.Namespace, point: str) -> None:
    """Deterministic failure injection for explicitly isolated test targets only."""
    if getattr(args, "test_interrupt_after", None) != point:
        return
    if not (getattr(args, "fixture_only", False) or getattr(args, "android_test_only", False)):
        fail("Test interruption injection requires an explicitly isolated target.")
    fail(f"Deterministic test interruption after {point}.")


def verify_payload(payload_path: Path, manifest: dict, destination: Path,
                   probe_native_modules: bool = True) -> None:
    """Extract once in archive order, checking every member against the signed inventory."""
    files = manifest["package"]["files"]
    links = manifest["package"].get("symlinks", [])
    records = {str(safe_relative(str(x["path"]), "payload")): x for x in files}
    link_records = {str(safe_relative(str(x["path"]), "payload symlink")): x for x in links}
    if len(records) != len(files) or len(link_records) != len(links) or set(records) & set(link_records):
        fail("Duplicate or overlapping payload inventory paths.")
    for name, record in records.items():
        if (type(record.get("size")) is not int or record["size"] < 0
                or not isinstance(record.get("sha256"), str)
                or not re.fullmatch(r"[a-f0-9]{64}", record["sha256"])):
            fail(f"Invalid signed file record: {name}")
    all_names = set(records) | set(link_records)
    for name in all_names:
        if any(str(parent) in all_names for parent in PurePosixPath(name).parents if str(parent) != "."):
            fail(f"Payload member has a non-directory parent: {name}")
    # Validate link destinations against the signed inventory before creating any links.
    for name, info in link_records.items():
        target = info.get("target")
        if not isinstance(target, str) or not target or PurePosixPath(target).is_absolute():
            fail(f"Unsafe symlink target: {name}")
        parts = list(PurePosixPath(name).parent.parts)
        for part in PurePosixPath(target).parts:
            if part == "..":
                if not parts:
                    fail(f"Symlink target escapes package: {name}")
                parts.pop()
            elif part not in {"", "."}:
                parts.append(part)
        resolved = "/".join(parts)
        if (not resolved or resolved in link_records
                or not any(resolved == file or file.startswith(resolved + "/") for file in records)):
            fail(f"Symlink target is not an included file or directory: {name}")

    destination.mkdir(mode=0o700, parents=True, exist_ok=False)
    seen = set()
    directory_count = 0
    # A seekable gzip tar rewinds and decompresses from the beginning on each
    # backward seek. The signed manifest need not share the archive's order.
    with tarfile.open(payload_path, "r|gz") as tf:
        for member in tf:
            name = member.name.rstrip("/")
            if not name:
                fail("Empty archive member name.")
            safe_relative(name, "archive member")
            if member.isdir():
                directory_count += 1
                if directory_count > len(all_names) * 4 + 1024:
                    fail("Payload has too many directory entries.")
                continue
            if name in seen or name not in all_names:
                fail(f"Duplicate or unexpected payload member: {name}")
            seen.add(name)
            out = destination.joinpath(*PurePosixPath(name).parts)
            if not under(out.parent.resolve(), destination.resolve()):
                fail("Payload path escapes staging directory.")
            if name in link_records:
                if not member.issym() or member.linkname != link_records[name]["target"]:
                    fail(f"Symlink target mismatch: {name}")
                continue
            record = records[name]
            if not member.isfile() or member.size != record["size"]:
                fail(f"Payload type or size mismatch: {name}")
            stream = tf.extractfile(member)
            if stream is None:
                fail(f"Payload file cannot be read: {name}")
            out.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with stream, out.open("xb") as target:
                shutil.copyfileobj(stream, target, length=1024 * 1024)
            os.chmod(out, 0o500 if member.mode & 0o111 else 0o400)
            if out.stat().st_size != record["size"] or sha256(out) != record["sha256"]:
                fail(f"Payload digest mismatch: {name}")
    if seen != all_names:
        fail("Payload file and symlink sets differ from the signed manifest.")
    for name, info in link_records.items():
        out = destination.joinpath(*PurePosixPath(name).parts)
        out.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.symlink(info["target"], out)
    for name in link_records:
        out = destination.joinpath(*PurePosixPath(name).parts)
        if not under(out.resolve(strict=True), destination.resolve()):
            fail(f"Extracted symlink escapes staging directory: {name}")
    # Native probes run only during explicitly authorized preparation.
    if not probe_native_modules:
        return
    for module in manifest.get("nativeModules", []):
        probe = subprocess.run(["node", "-e", "require(process.argv[1])", module], cwd=destination,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
        if probe.returncode != 0:
            fail(f"Required native/runtime module cannot be loaded: {module}")


def active_transactions(root: Path) -> list[Path]:
    txroot = root / "update" / "transactions"
    if not txroot.exists():
        return []
    terminal = {"complete", "cancelled", "recovered", "failed-preparation"}
    out = []
    for path in txroot.glob("*.json"):
        tx = read_json(path)
        if tx.get("phase") not in terminal:
            out.append(path)
    return out


def browser_authorization(args: argparse.Namespace) -> dict[str, str] | None:
    grant_id = getattr(args, "authorization_id", None)
    session_hash = getattr(args, "authorization_session_hash", None)
    if grant_id is None and session_hash is None:
        return None
    if not isinstance(grant_id, str) or not re.fullmatch(r"[a-f0-9]{32}", grant_id):
        fail("Browser authorization ID is missing or invalid.")
    if not isinstance(session_hash, str) or not re.fullmatch(r"[a-f0-9]{64}", session_hash):
        fail("Browser authorization session binding is missing or invalid.")
    return {"grantId": grant_id, "sessionHash": session_hash}


def command_prepare(args: argparse.Namespace) -> None:
    authorization = browser_authorization(args)
    root, descriptor = resolve_runtime(args)
    paths = runtime_paths(root, descriptor)
    key = effective_key(paths["keyFile"])
    if len(key) < 32:
        fail("Fixture APP_KEY does not meet the application minimum length.")
    active = current_target(root, paths["activePointer"])
    schema = db_schema(paths["databasePath"], str(descriptor.get("migrationTable", "")))
    if schema != descriptor.get("schemaVersion"):
        fail("Database schema and fixture runtime metadata disagree.")
    lockfd = lock_runtime(root)
    scratch = None
    txpath: Path | None = None
    try:
        if active_transactions(root):
            fail("A nonterminal update transaction already exists for this runtime.")
        manifest, scratch, payload = read_outer_package(Path(args.archive).expanduser().resolve(), Path(args.trusted_key).expanduser().resolve())
        check_manifest(manifest, descriptor)
        payload_bytes = sum(int(item["size"]) for item in manifest["package"]["files"])
        db_bytes = paths["databasePath"].stat().st_size
        config_bytes = sum((root / item).stat().st_size for item in descriptor["configFiles"])
        required = Path(args.archive).stat().st_size + payload_bytes + db_bytes + config_bytes + int(manifest.get("storage", {}).get("safetyMarginBytes", 16 * 1024 * 1024))
        if int(manifest.get("storage", {}).get("requiredBytes", 0)) < required:
            fail("Signed requiredStorageBytes is lower than the calculated package/stage/checkpoint requirement.")
        free = shutil.disk_usage(root).free
        if free < int(manifest["storage"]["requiredBytes"]):
            fail("Insufficient free storage for archive, stage and recovery checkpoint.")
        txid = str(uuid.UUID(args.update_id)) if args.update_id else str(uuid.uuid4())
        txdir = root / "update" / "transactions" / txid
        txdir.mkdir(mode=0o700, parents=True)
        staged = root / "releases" / f".staging-{txid}"
        staged.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        txpath = root / "update" / "transactions" / f"{txid}.json"
        transaction = {
            "format": 1, "fixtureOnly": descriptor.get("fixtureOnly") is True,
            "runtimeId": descriptor.get("runtimeId"), "updateId": txid, "targetRuntime": str(root),
            "installType": descriptor["installType"], "previousRevision": descriptor["revision"],
            "previousPointer": str(active.relative_to(root)), "proposedRevision": manifest["revision"],
            "archiveSha256": sha256(Path(args.archive).resolve()), "manifestSha256": sha256(scratch / "manifest.json"),
            "phase": "validated", "stagePath": str(staged.relative_to(root)), "schemaBefore": schema,
            "schemaAfter": manifest["database"]["schemaTo"], "createdAt": int(time.time()), "updatedAt": int(time.time()),
            "requiredStorageBytes": manifest["storage"]["requiredBytes"],
        }
        if authorization:
            transaction["browserAuthorization"] = authorization
        write_json_atomic(txpath, transaction)
        transaction["phase"] = "extracting"
        transaction["updatedAt"] = int(time.time())
        write_json_atomic(txpath, transaction)
        verify_payload(payload, manifest, staged)
        test_interrupt(args, "prepare-after-extraction")
        transaction["phase"] = "staged"
        transaction["updatedAt"] = int(time.time())
        write_json_atomic(txpath, transaction)
        test_interrupt(args, "prepare-before-checkpoint")
        checkpoint = copy_checkpoint(root, txdir, descriptor, paths, "preparation-checkpoint")
        if checkpoint["schemaVersion"] != schema:
            fail("Prepared database checkpoint schema changed unexpectedly.")
        test_interrupt(args, "prepare-after-checkpoint")
        (staged / "update-manifest.json").write_bytes(canonical_json(manifest))
        os.chmod(staged / "update-manifest.json", 0o400)
        transaction["checkpoint"] = checkpoint
        transaction["phase"] = "prepared"
        transaction["updatedAt"] = int(time.time())
        write_json_atomic(txpath, transaction)
        print(f"Prepared isolated update {txid}")
        print(f"Runtime fixture: {root} ({descriptor['installType']})")
        print(f"Release: {transaction['previousRevision']} -> {transaction['proposedRevision']}")
        print(f"Staged path: {transaction['stagePath']}")
        print(f"Verified recovery checkpoint: {checkpoint['path']}")
        print(f"Calculated required bytes: {required}; available bytes: {free}")
        print("No application service was stopped; activation requires a separate explicit command.")
    except Exception:
        if txpath is not None and txpath.is_file():
            try:
                failed = read_json(txpath)
                if failed.get("phase") not in {"prepared", "complete", "cancelled"}:
                    failed["phase"] = "failed-preparation"
                    failed["updatedAt"] = int(time.time())
                    write_json_atomic(txpath, failed)
            except Exception:
                pass
        raise
    finally:
        if scratch:
            shutil.rmtree(scratch, ignore_errors=True)
        os.close(lockfd)


def command_validate(args: argparse.Namespace) -> None:
    """Validate a signed package without changing the runtime or executing it."""
    root, descriptor = resolve_runtime(args)
    paths = runtime_paths(root, descriptor)
    active = current_target(root, paths["activePointer"])
    schema = db_schema(paths["databasePath"], str(descriptor.get("migrationTable", "")))
    if schema != descriptor.get("schemaVersion"):
        fail("Database schema and runtime metadata disagree.")
    supplied_archive = Path(args.archive).expanduser()
    if supplied_archive.is_symlink():
        fail("Package archive cannot be a symlink.")
    archive = supplied_archive.resolve(strict=True)
    if not under(archive, root):
        fail("Package must be a regular file inside the isolated runtime package area.")
    manifest, scratch, payload = read_outer_package(archive, Path(args.trusted_key).resolve(strict=True))
    review_dir = Path(tempfile.mkdtemp(prefix="offgrid-update-review-"))
    os.chmod(review_dir, 0o700)
    try:
        check_manifest(manifest, descriptor)
        payload_bytes = sum(int(item["size"]) for item in manifest["package"]["files"])
        db_bytes = paths["databasePath"].stat().st_size
        config_bytes = sum((root / item).stat().st_size for item in descriptor["configFiles"])
        calculated = archive.stat().st_size + payload_bytes + db_bytes + config_bytes + int(manifest["storage"].get("safetyMarginBytes", 16 * 1024 * 1024))
        if int(manifest["storage"]["requiredBytes"]) < calculated:
            fail("Signed requiredStorageBytes is lower than the calculated package/stage/checkpoint requirement.")
        free = shutil.disk_usage(root).free
        # Extraction is into private temporary storage only after signature and
        # compatibility checks; no candidate code is loaded or executed here.
        verify_payload(payload, manifest, review_dir / "payload", probe_native_modules=False)
        result = {
            "valid": True,
            "currentRevision": descriptor["revision"],
            "candidateRevision": manifest["revision"],
            "sourceRevision": manifest["sourceRevision"],
            "version": manifest["version"],
            "platform": manifest["platform"],
            "architecture": manifest["architecture"],
            "nodeMajor": manifest["nodeMajor"],
            "nodeAbi": manifest["nodeAbi"],
            "schemaFrom": manifest["database"]["schemaFrom"],
            "schemaTo": manifest["database"]["schemaTo"],
            "migrations": [{"id": item["id"], "from": item["from"], "to": item["to"]} for item in manifest["database"]["migrations"]],
            "nativeModules": manifest.get("nativeModules", []),
            "nativeModuleProbe": "deferred to prepare; package contents were not executed during review",
            "optionalServices": {name: (value.get("status") if isinstance(value, dict) else "preserve" if value is True else value)
                                 for name, value in manifest.get("optionalServices", {}).items()},
            "requiredStorageBytes": manifest["storage"]["requiredBytes"],
            "calculatedMinimumBytes": calculated,
            "availableStorageBytes": free,
            "storageSufficient": free >= int(manifest["storage"]["requiredBytes"]),
            "activeReleaseContained": under(active.resolve(), root),
            "archiveSha256": sha256(archive),
            "manifestSha256": sha256(scratch / "manifest.json"),
        }
        print(json.dumps(result, sort_keys=True, separators=(",", ":")))
    finally:
        shutil.rmtree(review_dir, ignore_errors=True)
        shutil.rmtree(scratch, ignore_errors=True)


def load_transaction(root: Path, update_id: str) -> tuple[Path, dict]:
    try:
        uuid.UUID(update_id)
    except ValueError:
        fail("Update ID must be a UUID.")
    path = root / "update" / "transactions" / f"{update_id}.json"
    tx = read_json(path)
    if tx.get("targetRuntime") != str(root) or tx.get("runtimeId") != descriptor_runtime_id(root):
        fail("Transaction does not belong to this explicitly marked isolated runtime.")
    return path, tx


def descriptor_runtime_id(root: Path) -> str | None:
    try:
        return read_json(root / "offgrid-runtime.json").get("runtimeId")
    except UpdateError:
        return None


def command_activate(args: argparse.Namespace) -> None:
    authorization = browser_authorization(args)
    root, descriptor = resolve_runtime(args)
    lockfd = lock_runtime(root)
    try:
        txpath, tx = load_transaction(root, args.update_id)
        if args.confirm != f"ACTIVATE {args.update_id}":
            fail("Explicit confirmation must exactly equal: ACTIVATE <update-id>.")
        if tx.get("phase") != "prepared":
            fail("Only a prepared transaction can be activated.")
        paths = runtime_paths(root, descriptor)
        pointer = paths["activePointer"]
        old = current_target(root, pointer)
        if str(old.relative_to(root)) != tx["previousPointer"]:
            fail("Active release changed after preparation.")
        stage = root / safe_relative(tx["stagePath"], "staged release")
        if tx["stagePath"] != f"releases/.staging-{args.update_id}" or tx["proposedRevision"] != read_json(stage / "update-manifest.json").get("revision"):
            fail("Transaction stage identity does not match its signed release.")
        if not stage.is_dir() or stage.is_symlink():
            fail("Staged release is missing or unsafe.")
        checkpoint_bytes = paths["databasePath"].stat().st_size + sum((root / item).stat().st_size for item in descriptor["configFiles"])
        checkpoint_bytes += 16 * 1024 * 1024
        if shutil.disk_usage(root).free < checkpoint_bytes:
            fail("Insufficient free storage for the final paired recovery checkpoint; service was not stopped.")
        tx["phase"] = "quiescing"
        if authorization:
            tx["activationAuthorization"] = authorization
        tx["updatedAt"] = int(time.time())
        write_json_atomic(txpath, tx)
        run_hook(root, descriptor, "stop")
        test_interrupt(args, "activate-after-stop")
        tx["phase"] = "checkpointing"
        write_json_atomic(txpath, tx)
        tx["finalCheckpoint"] = copy_checkpoint(root, root / "update" / "transactions" / args.update_id, descriptor, paths, "final-checkpoint")
        verify_checkpoint(root, tx["finalCheckpoint"])
        tx["phase"] = "checkpoint-verified"
        write_json_atomic(txpath, tx)
        db = read_json(stage / "update-manifest.json")["database"]
        tx["phase"] = "migrating"
        tx["migrationStarted"] = True
        write_json_atomic(txpath, tx)
        conn = sqlite3.connect(paths["databasePath"], timeout=10)
        try:
            if conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok" or int(conn.execute("PRAGMA user_version").fetchone()[0]) != db["schemaFrom"]:
                fail("Live fixture database no longer matches the migration precondition.")
            for migration in db["migrations"]:
                migration_file = stage / safe_relative(migration["path"], "migration")
                if not migration_file.is_file() or migration_file.is_symlink() or not under(migration_file.resolve(), stage.resolve()):
                    fail("Declared migration file is missing or unsafe.")
                conn.executescript(migration_file.read_text(encoding="utf-8"))
                if int(conn.execute("PRAGMA user_version").fetchone()[0]) != migration["to"]:
                    fail("Migration did not produce its declared schema version.")
                ledger = str(descriptor["migrationTable"])
                if conn.execute(f'SELECT 1 FROM "{ledger}" WHERE id=?', (migration["id"],)).fetchone() is None:
                    fail("Migration ledger does not record the declared migration ID.")
            if conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                fail("Migrated database failed integrity check.")
        finally:
            conn.close()
        tx["phase"] = "migrated"
        write_json_atomic(txpath, tx)
        release = root / "releases" / tx["proposedRevision"]
        if release.exists() or release.is_symlink():
            fail("Proposed immutable release destination already exists.")
        os.replace(stage, release)
        temp_link = pointer.with_name(pointer.name + f".{args.update_id}.new")
        rel_target = os.path.relpath(release, pointer.parent)
        os.symlink(rel_target, temp_link)
        os.replace(temp_link, pointer)
        tx["phase"] = "activated"
        tx["activatedPointer"] = str(release.relative_to(root))
        write_json_atomic(txpath, tx)
        test_interrupt(args, "activate-after-switch")
        tx["phase"] = "starting"
        write_json_atomic(txpath, tx)
        run_hook(root, descriptor, "start")
        test_interrupt(args, "activate-after-start")
        tx["phase"] = "health-checking"
        write_json_atomic(txpath, tx)
        run_hook(root, descriptor, "health")
        if db_schema(paths["databasePath"], str(descriptor["migrationTable"])) != db["schemaTo"]:
            fail("Post-start database schema verification failed.")
        tx["phase"] = "complete"
        tx["healthVerified"] = True
        tx["completedAt"] = int(time.time())
        tx["updatedAt"] = tx["completedAt"]
        write_json_atomic(txpath, tx)
        descriptor["revision"] = tx["proposedRevision"]
        descriptor["schemaVersion"] = tx["schemaAfter"]
        write_json_atomic(root / "offgrid-runtime.json", descriptor)
        print(f"Fixture update completed: {tx['previousRevision']} -> {tx['proposedRevision']}")
        print(f"Previous release retained: {tx['previousPointer']}")
        print(f"Database schema verified: {tx['schemaBefore']} -> {tx['schemaAfter']}")
    except Exception as exc:
        try:
            txpath, tx = load_transaction(root, args.update_id)
            if tx.get("phase") == "prepared":
                # Preflight rejection occurs before quiescing; keep the staged
                # transaction available for review/cancellation and do not
                # label a healthy runtime as requiring recovery.
                tx["lastActivationError"] = type(exc).__name__
                tx["updatedAt"] = int(time.time())
                write_json_atomic(txpath, tx)
            elif tx.get("phase") not in {"complete", "cancelled", "recovered"}:
                tx["phase"] = "recovery-required"
                tx["failure"] = type(exc).__name__
                tx["updatedAt"] = int(time.time())
                write_json_atomic(txpath, tx)
            # A switched release whose startup or health was interrupted must not
            # keep serving as if activation completed. Stop only its explicitly
            # isolated fixture service; never change the pointer or restore state.
            if tx.get("phase") == "recovery-required" and tx.get("activatedPointer"):
                try:
                    run_hook(root, descriptor, "stop")
                    tx["serviceStoppedAfterFailure"] = True
                except Exception as stop_exc:
                    tx["serviceStopFailure"] = type(stop_exc).__name__
                tx["updatedAt"] = int(time.time())
                write_json_atomic(txpath, tx)
        except Exception:
            pass
        raise
    finally:
        os.close(lockfd)


def command_cancel(args: argparse.Namespace) -> None:
    authorization = browser_authorization(args)
    root, _ = resolve_runtime(args)
    lockfd = lock_runtime(root)
    try:
        txpath, tx = load_transaction(root, args.update_id)
        if args.confirm_cancel != f"CANCEL {args.update_id}":
            fail("Explicit cancellation must exactly equal: CANCEL <update-id>.")
        if tx.get("phase") not in {"validated", "extracting", "staged", "prepared"}:
            fail("Cancellation is allowed only before activation starts.")
        tx["phase"] = "cancelled"
        if authorization:
            tx["cancellationAuthorization"] = authorization
        tx["updatedAt"] = int(time.time())
        write_json_atomic(txpath, tx)
        print("Update cancelled before activation; staging and transaction evidence were preserved.")
    finally:
        os.close(lockfd)


def restore_checkpoint(root: Path, descriptor: dict, paths: dict[str, Path], checkpoint_record: dict) -> None:
    checkpoint = verify_checkpoint(root, checkpoint_record)
    run_hook(root, descriptor, "stop")
    source = sqlite3.connect(f"file:{checkpoint / 'database.sqlite'}?mode=ro", uri=True, timeout=10)
    target = sqlite3.connect(paths["databasePath"], timeout=10)
    try:
        source.backup(target)
        if target.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            fail("Restored database failed integrity check.")
    finally:
        target.close()
        source.close()
    for item in checkpoint_record["configFiles"]:
        src = checkpoint / "config" / safe_relative(item["path"], "checkpoint config")
        dst = root / safe_relative(item["path"], "runtime config")
        shutil.copyfile(src, dst)
        os.chmod(dst, 0o600)


def command_recover(args: argparse.Namespace) -> None:
    root, descriptor = resolve_runtime(args)
    lockfd = lock_runtime(root)
    try:
        txpath, tx = load_transaction(root, args.update_id)
        if args.confirm_restore != f"RESTORE {args.update_id}":
            fail("Explicit fixture restore must exactly equal: RESTORE <update-id>.")
        if tx.get("phase") != "recovery-required":
            fail("Only a recovery-required fixture transaction can be restored.")
        paths = runtime_paths(root, descriptor)
        if tx.get("migrationStarted"):
            if "finalCheckpoint" not in tx:
                fail("A migration began without a verified checkpoint; recovery is blocked.")
            restore_checkpoint(root, descriptor, paths, tx["finalCheckpoint"])
        pointer = paths["activePointer"]
        old_target = root / safe_relative(tx["previousPointer"], "previous release")
        if not old_target.is_dir() or old_target.is_symlink() or not under(old_target.resolve(), root):
            fail("Previous release target is missing or unsafe.")
        temp_link = pointer.with_name(pointer.name + f".{args.update_id}.restore")
        os.symlink(os.path.relpath(old_target, pointer.parent), temp_link)
        os.replace(temp_link, pointer)
        run_hook(root, descriptor, "start")
        run_hook(root, descriptor, "health")
        descriptor["revision"] = tx["previousRevision"]
        descriptor["schemaVersion"] = tx["schemaBefore"]
        write_json_atomic(root / "offgrid-runtime.json", descriptor)
        tx["phase"] = "recovered"
        tx["restoredAt"] = int(time.time())
        write_json_atomic(txpath, tx)
        print("Explicit fixture recovery restored the paired database/configuration and previous release.")
    finally:
        os.close(lockfd)


def command_status(args: argparse.Namespace) -> None:
    root, descriptor = resolve_runtime(args)
    print(f"Fixture runtime: {root} ({descriptor['installType']})")
    pointer = root / safe_relative(descriptor["activePointer"], "active pointer")
    try:
        print(f"Active release: {current_target(root, pointer).relative_to(root)}")
    except UpdateError as exc:
        print(f"Active release: UNAVAILABLE ({exc})")
    txroot = root / "update" / "transactions"
    if txroot.exists():
        for path in sorted(txroot.glob("*.json")):
            tx = read_json(path)
            print(f"Transaction {tx['updateId']}: {tx['phase']} ({tx.get('previousRevision')} -> {tx.get('proposedRevision')})")


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)
    prepare = sub.add_parser("prepare", help="Validate and stage a signed local package; services remain running.")
    prepare.add_argument("--runtime", required=True)
    prepare.add_argument("--archive", required=True)
    prepare.add_argument("--trusted-key", required=True)
    prepare.add_argument("--update-id")
    prepare.add_argument("--authorization-id")
    prepare.add_argument("--authorization-session-hash")
    for command in (prepare,):
        target = command.add_mutually_exclusive_group(required=True)
        target.add_argument("--fixture-only", action="store_true")
        target.add_argument("--android-test-only", action="store_true")
        command.add_argument("--runtime-id")
        command.add_argument("--test-interrupt-after", choices=(
            "prepare-after-extraction", "prepare-before-checkpoint", "prepare-after-checkpoint",
        ), help=argparse.SUPPRESS)
    activate = sub.add_parser("activate", help="Activate a staged fixture update after explicit confirmation.")
    activate.add_argument("--runtime", required=True)
    activate.add_argument("--update-id", required=True)
    activate.add_argument("--confirm", required=True)
    activate.add_argument("--authorization-id")
    activate.add_argument("--authorization-session-hash")
    _add_target_mode(activate)
    activate.add_argument("--test-interrupt-after", choices=(
        "activate-after-stop", "activate-after-switch", "activate-after-start",
    ), help=argparse.SUPPRESS)
    cancel = sub.add_parser("cancel", help="Cancel a prepared update without deleting its evidence.")
    cancel.add_argument("--runtime", required=True)
    cancel.add_argument("--update-id", required=True)
    cancel.add_argument("--confirm-cancel", required=True)
    cancel.add_argument("--authorization-id")
    cancel.add_argument("--authorization-session-hash")
    _add_target_mode(cancel)
    recover = sub.add_parser("recover", help="Restore a recovery-required disposable fixture transaction.")
    recover.add_argument("--runtime", required=True)
    recover.add_argument("--update-id", required=True)
    recover.add_argument("--confirm-restore", required=True)
    _add_target_mode(recover)
    status = sub.add_parser("status", help="Read fixture release and transaction state.")
    status.add_argument("--runtime", required=True)
    _add_target_mode(status)
    validate = sub.add_parser("validate", help="Validate a signed package without changing runtime state.")
    validate.add_argument("--runtime", required=True)
    validate.add_argument("--archive", required=True)
    validate.add_argument("--trusted-key", required=True)
    _add_target_mode(validate)
    return p


def _add_target_mode(command: argparse.ArgumentParser) -> None:
    target = command.add_mutually_exclusive_group(required=True)
    target.add_argument("--fixture-only", action="store_true")
    target.add_argument("--android-test-only", action="store_true")
    command.add_argument("--runtime-id")


def main() -> int:
    args = parser().parse_args()
    try:
        {"prepare": command_prepare, "validate": command_validate, "activate": command_activate, "cancel": command_cancel,
         "recover": command_recover, "status": command_status}[args.command](args)
        return 0
    except (UpdateError, OSError, sqlite3.Error, tarfile.TarError, subprocess.SubprocessError, ValueError, KeyError) as exc:
        print(f"OFFGRID isolated updater: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
