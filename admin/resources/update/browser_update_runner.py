#!/usr/bin/env python3
"""Run one queued update operation detached from the web process."""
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
import tempfile
import time
from termux_runtime_paths import termux_home_from_environment


def atomic_write(path: Path, value: dict) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix=".job-", dir=path.parent)
    temp = Path(name)
    try:
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(value, stream, separators=(",", ":"), sort_keys=True)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def verify_private_directory(path: Path, root: Path) -> None:
    root = root.resolve(strict=True)
    path = path.absolute()
    try:
        path.relative_to(root)
    except ValueError:
        raise ValueError("private directory escapes runtime")
    chain = [path]
    while chain[-1] != root:
        chain.append(chain[-1].parent)
    for item in reversed(chain):
        info = item.lstat()
        if not stat.S_ISDIR(info.st_mode) or stat.S_ISLNK(info.st_mode) or info.st_mode & 0o077:
            raise ValueError("private directory has unsafe type or permissions")
        if item.resolve(strict=True) != item:
            raise ValueError("private directory resolves through a symlink")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", required=True)
    parser.add_argument("--runtime-id", required=True)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--android-test-only", action="store_true")
    mode.add_argument("--fixture-only", action="store_true")
    parser.add_argument("--operation", choices=("prepare", "activate", "cancel"), required=True)
    parser.add_argument("--transaction-id", required=True)
    parser.add_argument("--package-id")
    parser.add_argument("--package-sha256")
    parser.add_argument("--authorization-id", required=True)
    parser.add_argument("--authorization-session-hash", required=True)
    args = parser.parse_args()
    if (not re.fullmatch(r"[0-9a-f-]{36}", args.transaction_id)
            or not re.fullmatch(r"[a-f0-9]{32}", args.authorization_id)
            or not re.fullmatch(r"[a-f0-9]{64}", args.authorization_session_hash)):
        return 2
    root_arg = Path(args.runtime).expanduser()
    if root_arg.is_symlink():
        return 2
    root = root_arg.resolve(strict=True)
    try:
        verify_private_directory(root, root)
    except (OSError, ValueError):
        return 2
    termux_home = termux_home_from_environment()
    marker_path, descriptor_path = root / ".offgrid-isolated-test.json", root / "offgrid-runtime.json"
    try:
        for file in (root / ".offgrid-isolated-test.json", root / "offgrid-runtime.json"):
            info = file.lstat()
            if not stat.S_ISREG(info.st_mode) or stat.S_ISLNK(info.st_mode) or info.st_mode & 0o077:
                return 2
        marker = json.loads(marker_path.read_text(encoding="utf-8"))
        descriptor = json.loads(descriptor_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return 2
    runtime_id = descriptor.get("runtimeId")
    android_ok = (args.android_test_only and termux_home is not None and root.parent == termux_home and root.name.startswith("offgrid-update-6b3a-")
                  and marker.get("mode") == "isolated-android-test" and descriptor.get("isolatedAndroidTestOnly") is True)
    fixture_base = Path(tempfile.gettempdir()).resolve()
    fixture_ok = (args.fixture_only and (root == fixture_base or fixture_base in root.parents)
                  and marker.get("mode") == "fixture-only" and descriptor.get("fixtureOnly") is True)
    if (not (android_ok or fixture_ok)
            or marker.get("canonicalRoot") != str(root)
            or marker.get("productionTargetingDisabled") is not True
            or descriptor.get("canonicalRoot") != str(root)
            or descriptor.get("productionTargetingDisabled") is not True
            or runtime_id != marker.get("runtimeId") or runtime_id != args.runtime_id
            or not isinstance(marker.get("protectedPaths"), list) or not marker["protectedPaths"]):
        return 2
    for item in marker["protectedPaths"]:
        protected = Path(str(item)).resolve(strict=False)
        if protected == root or root in protected.parents or protected in root.parents:
            return 2
    update = root / "update"
    transactions = update / "transactions"
    job_path = update / "browser-jobs" / f"{args.transaction_id}.{args.operation}.json"
    try:
        verify_private_directory(job_path.parent, root)
        job_info = job_path.lstat()
        if not stat.S_ISREG(job_info.st_mode) or stat.S_ISLNK(job_info.st_mode) or job_info.st_mode & 0o077:
            return 2
        job = json.loads(job_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return 2
    authorization = job.get("authorization")
    if (job.get("runtimeId") != runtime_id or job.get("transactionId") != args.transaction_id
            or job.get("operation") != args.operation or not isinstance(authorization, dict)
            or authorization.get("grantId") != args.authorization_id
            or authorization.get("sessionHash") != args.authorization_session_hash):
        return 2
    lock_path = update / "browser-jobs" / "runner.lock"
    try:
        lock_fd = os.open(lock_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        job.update({"phase": "failed", "failure": "another-update-operation-is-active",
                    "updatedAt": int(time.time() * 1000)})
        atomic_write(job_path, job)
        return 3
    with os.fdopen(lock_fd, "w", encoding="ascii") as lock:
        lock.write(f"{os.getpid()} {time.time_ns()}\n")
        lock.flush()
        os.fsync(lock.fileno())
    try:
        if args.operation == "prepare":
            if (not args.package_id or not re.fullmatch(r"[0-9a-f-]{36}", args.package_id)
                    or not args.package_sha256 or not re.fullmatch(r"[a-f0-9]{64}", args.package_sha256)
                    or job.get("packageId") != args.package_id or job.get("packageSha256") != args.package_sha256):
                return 2
            archive = update / "incoming" / f"{args.package_id}.tar.gz"
            verify_private_directory(archive.parent, root)
            archive_info = archive.lstat()
            if not stat.S_ISREG(archive_info.st_mode) or stat.S_ISLNK(archive_info.st_mode):
                return 2
            digest = hashlib.sha256()
            with archive.open("rb") as stream:
                for block in iter(lambda: stream.read(1024 * 1024), b""):
                    digest.update(block)
            if digest.hexdigest() != args.package_sha256:
                return 2
            target_args = ["--android-test-only", "--runtime-id", str(runtime_id)] if args.android_test_only else ["--fixture-only"]
            updater = update / "offgrid_update_prototype.py"
            updater_info = updater.lstat()
            if not stat.S_ISREG(updater_info.st_mode) or stat.S_ISLNK(updater_info.st_mode) or updater.resolve(strict=True) != updater:
                return 2
            command = [str(Path(sys.executable).resolve()), str(updater), "prepare",
                       "--runtime", str(root), "--archive", str(archive), "--trusted-key", str(root / descriptor["updateTrustPublicKey"]),
                       "--update-id", args.transaction_id, "--authorization-id", args.authorization_id,
                       "--authorization-session-hash", args.authorization_session_hash, *target_args]
        elif args.operation == "activate":
            target_args = ["--android-test-only", "--runtime-id", str(runtime_id)] if args.android_test_only else ["--fixture-only"]
            updater = update / "offgrid_update_prototype.py"
            updater_info = updater.lstat()
            if not stat.S_ISREG(updater_info.st_mode) or stat.S_ISLNK(updater_info.st_mode) or updater.resolve(strict=True) != updater:
                return 2
            command = [str(Path(sys.executable).resolve()), str(updater), "activate",
                       "--runtime", str(root), "--update-id", args.transaction_id,
                       "--confirm", f"ACTIVATE {args.transaction_id}", "--authorization-id", args.authorization_id,
                       "--authorization-session-hash", args.authorization_session_hash, *target_args]
        else:
            target_args = ["--android-test-only", "--runtime-id", str(runtime_id)] if args.android_test_only else ["--fixture-only"]
            updater = update / "offgrid_update_prototype.py"
            updater_info = updater.lstat()
            if not stat.S_ISREG(updater_info.st_mode) or stat.S_ISLNK(updater_info.st_mode) or updater.resolve(strict=True) != updater:
                return 2
            command = [str(Path(sys.executable).resolve()), str(updater), "cancel",
                       "--runtime", str(root), "--update-id", args.transaction_id,
                       "--confirm-cancel", f"CANCEL {args.transaction_id}", "--authorization-id", args.authorization_id,
                       "--authorization-session-hash", args.authorization_session_hash, *target_args]
        job.update({"phase": "running", "updatedAt": int(time.time() * 1000)})
        atomic_write(job_path, job)
        result = subprocess.run(command, cwd=root, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, check=False, timeout=None, shell=False)
        job.update({"phase": "submitted" if result.returncode == 0 else "failed",
                    "failure": None if result.returncode == 0 else "updater-rejected-operation",
                    "updaterExitCode": result.returncode, "updatedAt": int(time.time() * 1000)})
        atomic_write(job_path, job)
        return result.returncode
    except (OSError, KeyError, ValueError, subprocess.SubprocessError):
        job.update({"phase": "failed", "failure": "runner-error", "updatedAt": int(time.time() * 1000)})
        atomic_write(job_path, job)
        return 1
    finally:
        lock_path.unlink(missing_ok=True)


if __name__ == "__main__":
    raise SystemExit(main())
