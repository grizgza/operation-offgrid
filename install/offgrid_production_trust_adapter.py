#!/usr/bin/env python3
"""Read-only production identity and Ed25519 trust adapter for OFFGRID updates.

This adapter validates a production trust context and signed package only. It
does not install keys, extract releases, migrate databases, switch pointers,
restart services, or enable the isolated updater for production activation.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tarfile


class TrustError(Exception):
    pass


def contained(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def absolute_real(value: str | Path, label: str) -> Path:
    path = Path(value)
    if not path.is_absolute() or path.is_symlink():
        raise TrustError(f"{label} must be an absolute, non-symlink path")
    try:
        resolved = path.resolve(strict=True)
    except OSError as exc:
        raise TrustError(f"{label} is unavailable") from exc
    if resolved != path:
        raise TrustError(f"{label} resolves through an alias")
    return resolved


def observe_supervisor_cwd(pid: int, proc_root: str = "/proc") -> Path:
    """Read a live Termux Node server process identity from procfs."""
    if pid <= 1:
        raise TrustError("supervisor PID is invalid")
    proc = Path(proc_root) / str(pid)
    try:
        args = [part.decode(errors="strict") for part in (proc / "cmdline").read_bytes().split(b"\0") if part]
        cwd = Path(os.readlink(proc / "cwd"))
        exe = Path(os.readlink(proc / "exe")).name
    except (OSError, UnicodeError) as exc:
        raise TrustError("supervisor process identity cannot be read from procfs") from exc
    if exe != "node" or not args or not any("build/bin/server.js" in arg for arg in args):
        raise TrustError("PID is not the expected OFFGRID Node server process")
    if not cwd.is_absolute() or cwd.is_symlink():
        raise TrustError("supervisor working directory is ambiguous")
    try:
        return cwd.resolve(strict=True)
    except OSError as exc:
        raise TrustError("supervisor working directory is unavailable") from exc


def read_env(path: Path) -> dict[str, str]:
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o077:
        raise TrustError("environment file must be a private regular file (0600)")
    values: dict[str, str] = {}
    for number, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        if "=" not in line:
            raise TrustError(f"unsupported environment syntax at line {number}")
        key, value = (part.strip() for part in line.split("=", 1))
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key) or key in values:
            raise TrustError(f"invalid or repeated environment assignment at line {number}")
        if value[:1] in ("'", '"'):
            if len(value) < 2 or value[-1] != value[0]:
                raise TrustError(f"unmatched quote at line {number}")
            value = value[1:-1]
        if "$" in value or "`" in value or "\\" in value:
            raise TrustError(f"non-literal environment value at line {number}")
        values[key] = value
    return values


def checked_directory(path: Path, root: Path, *, private: bool = True) -> None:
    if not contained(path, root):
        raise TrustError("trust directory escapes the explicit production runtime")
    cursor = root
    chain = [root]
    for part in path.relative_to(root).parts:
        cursor = cursor / part
        chain.append(cursor)
    for item in chain:
        try:
            info = item.lstat()
        except OSError as exc:
            raise TrustError("production trust directory is missing") from exc
        if not stat.S_ISDIR(info.st_mode) or stat.S_ISLNK(info.st_mode):
            raise TrustError("production trust path contains a non-directory or symlink")
        if info.st_mode & 0o022 or (private and info.st_mode & 0o077):
            raise TrustError("production trust directory permissions are unsafe")
        if item.resolve(strict=True) != item:
            raise TrustError("production trust path resolves through an alias")


def validate_production_context(*, runtime_root: str, environment_file: str,
                                termux_home: str, source_admin: str,
                                supervisor_cwds: list[str], key_id: str) -> tuple[Path, Path]:
    root = absolute_real(runtime_root, "runtime root")
    home = absolute_real(termux_home, "Termux home")
    env_file = absolute_real(environment_file, "environment file")
    source = absolute_real(source_admin, "source application")
    if root.parent != home or root.name != "nomad-m2b":
        raise TrustError("runtime is not the explicitly identified nomad-m2b production root")
    if root.stat().st_uid != os.geteuid() or env_file.stat().st_uid != os.geteuid():
        raise TrustError("runtime or environment ownership does not match the Termux service user")
    if env_file != home / ".nomad_env":
        raise TrustError("persistent environment file must be the exact Termux home .nomad_env")
    env = read_env(env_file)
    configured = env.get("NOMAD_HOME")
    if not configured or Path(configured) != root:
        raise TrustError("NOMAD_HOME does not match the explicit production runtime")
    if source.name != "admin" or not contained(source, home) or contained(source, root):
        raise TrustError("source application path is not a separate Termux-home admin directory")
    try:
        manifest = json.loads((source / "package.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise TrustError("source application identity cannot be verified") from exc
    if manifest.get("name") != "project-nomad-admin":
        raise TrustError("source application package identity is not OFFGRID")
    if not supervisor_cwds:
        raise TrustError("at least one observed supervisor working directory is required")
    for value in supervisor_cwds:
        cwd = absolute_real(value, "supervisor working directory")
        if cwd != source:
            raise TrustError("supervisor working directory does not match the explicit source application")
    if not re.fullmatch(r"offgrid-prod-[a-z0-9][a-z0-9-]{2,47}", key_id):
        raise TrustError("key ID is not in the production signer namespace")
    trust_dir = root / "update" / "trusted-keys"
    checked_directory(trust_dir, root)
    for entry in trust_dir.iterdir():
        entry_info = entry.lstat()
        if (not re.fullmatch(r"offgrid-prod-[a-z0-9][a-z0-9-]{2,47}\.pem", entry.name)
                or not stat.S_ISREG(entry_info.st_mode) or stat.S_ISLNK(entry_info.st_mode)
                or entry_info.st_uid != os.geteuid() or entry_info.st_mode & 0o022):
            raise TrustError("production trust directory contains an unknown signer or unsafe entry")
    key_path = trust_dir / f"{key_id}.pem"
    try:
        info = key_path.lstat()
    except OSError as exc:
        raise TrustError("production public key is not installed") from exc
    if (not stat.S_ISREG(info.st_mode) or stat.S_ISLNK(info.st_mode)
            or info.st_uid != os.geteuid() or info.st_mode & 0o022):
        raise TrustError("production public key has unsafe type or permissions")
    if key_path.resolve(strict=True) != key_path:
        raise TrustError("production public key resolves through an alias")
    node_check = (
        "const c=require('node:crypto'),f=require('node:fs');"
        "const k=c.createPublicKey(f.readFileSync(process.argv[1]));"
        "if(k.asymmetricKeyType!=='ed25519')process.exit(2);"
        "process.stdout.write(c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex'));"
    )
    checked = subprocess.run(["node", "-e", node_check, str(key_path)], capture_output=True, text=True, check=False)
    if checked.returncode != 0 or not re.fullmatch(r"[0-9a-f]{64}", checked.stdout.strip()):
        raise TrustError("trusted public key is not a valid Ed25519 SPKI key")
    return root, key_path


def verify_production_package(archive: str, key_id: str, **context: object) -> dict:
    root, key_path = validate_production_context(key_id=key_id, **context)  # type: ignore[arg-type]
    package = absolute_real(archive, "update package")
    if not contained(package, root / "update"):
        raise TrustError("update package must be staged inside the private production update directory")
    info = package.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o022:
        raise TrustError("update package must be a non-writable regular file")
    updater_dir = Path(__file__).resolve().with_name("offgrid_update_prototype.py")
    if not updater_dir.is_file():
        raise TrustError("existing Ed25519 package verifier is unavailable")
    sys.path.insert(0, str(updater_dir.parent))
    import offgrid_update_prototype as updater
    try:
        manifest, scratch, payload = updater.read_outer_package(package, key_path)
        signer = manifest.get("signer")
        if not isinstance(signer, dict) or signer.get("keyId") != key_id:
            raise TrustError("signed manifest signer identity does not match the selected production key")
        if manifest.get("releaseProvenance", {}).get("kind", "").startswith("isolated-"):
            raise TrustError("isolated test-signed package cannot be accepted as production")
        digest = hashlib.sha256()
        with package.open("rb") as stream:
            for block in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(block)
        return {"valid": True, "runtimeRoot": str(root), "keyId": key_id,
                "packageSha256": digest.hexdigest(),
                "payloadSha256": updater.sha256(payload), "revision": manifest.get("revision"),
                "activation": "not performed"}
    finally:
        # Existing read_outer_package creates private verification scratch. The
        # adapter's operation is read-only and removes only its own temp tree.
        if "scratch" in locals():
            import shutil
            shutil.rmtree(scratch, ignore_errors=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime-root", required=True)
    parser.add_argument("--environment-file", required=True)
    parser.add_argument("--termux-home", required=True)
    parser.add_argument("--source-admin", required=True)
    parser.add_argument("--supervisor-pid", action="append", required=True, type=int)
    parser.add_argument("--key-id", required=True)
    parser.add_argument("--package")
    args = parser.parse_args()
    try:
        prefix = Path(os.environ.get("PREFIX", ""))
        if (os.uname().machine not in {"aarch64", "arm64"} or not prefix.is_dir()
                or prefix.name != "usr" or not (prefix / "bin/termux-info").is_file()):
            raise TrustError("production trust verification requires native Android ARM64 Termux")
        observed_cwds = [str(observe_supervisor_cwd(pid)) for pid in args.supervisor_pid]
        if args.package:
            result = verify_production_package(args.package, args.key_id,
                runtime_root=args.runtime_root, environment_file=args.environment_file,
                termux_home=args.termux_home, source_admin=args.source_admin,
                supervisor_cwds=observed_cwds)
        else:
            root, key = validate_production_context(runtime_root=args.runtime_root,
                environment_file=args.environment_file, termux_home=args.termux_home,
                source_admin=args.source_admin, supervisor_cwds=observed_cwds, key_id=args.key_id)
            result = {"valid": True, "runtimeRoot": str(root), "keyId": args.key_id,
                      "trustedPublicKey": str(key), "activation": "not available in this adapter"}
        print(json.dumps(result, sort_keys=True))
        return 0
    except (TrustError, OSError, ValueError) as exc:
        print(json.dumps({"valid": False, "reason": str(exc)}, sort_keys=True), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
