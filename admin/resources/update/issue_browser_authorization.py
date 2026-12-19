#!/usr/bin/env python3
"""Issue a one-use browser-update code for an explicitly isolated test runtime."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import tempfile
import time
from termux_runtime_paths import termux_home_from_environment


def fail(message: str) -> None:
    raise SystemExit(f"Update authorization refused: {message}")


def load_private(path: Path) -> dict:
    if path.is_symlink() or not path.is_file() or path.stat().st_mode & 0o077:
        fail("challenge metadata is missing or has unsafe permissions")
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError, UnicodeError):
        fail("challenge metadata is invalid")
    if not isinstance(value, dict):
        fail("challenge metadata is invalid")
    return value


def atomic_private(path: Path, value: dict) -> None:
    fd, name = tempfile.mkstemp(prefix=".owner-code-", dir=path.parent)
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
        fail("private authorization directory escapes runtime")
    chain = [path]
    while chain[-1] != root:
        chain.append(chain[-1].parent)
    for item in reversed(chain):
        try:
            info = item.lstat()
            canonical = item.resolve(strict=True)
        except OSError:
            fail("private authorization directory is unavailable")
        if not item.is_dir() or item.is_symlink() or info.st_mode & 0o077 or canonical != item:
            fail("private authorization directory has unsafe type or permissions")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", required=True)
    parser.add_argument("--challenge", required=True)
    args = parser.parse_args()
    if not re.fullmatch(r"[a-f0-9]{32}", args.challenge):
        fail("challenge ID is malformed")
    root_arg = Path(args.runtime).expanduser()
    if root_arg.is_symlink():
        fail("runtime root cannot be a symlink")
    root = root_arg.resolve(strict=True)
    verify_private_directory(root, root)
    termux_home = termux_home_from_environment()
    marker_path = root / ".offgrid-isolated-test.json"
    runtime_path = root / "offgrid-runtime.json"
    marker = load_private(marker_path)
    runtime = load_private(runtime_path)
    android_target = (termux_home is not None and root.parent == termux_home and root.name.startswith("offgrid-update-6b3a-")
                      and marker.get("mode") == "isolated-android-test"
                      and runtime.get("isolatedAndroidTestOnly") is True)
    temp = Path(tempfile.gettempdir()).resolve()
    fixture_target = (marker.get("mode") == "fixture-only" and runtime.get("fixtureOnly") is True
                      and (root == temp or temp in root.parents))
    if (not (android_target or fixture_target)
            or marker.get("canonicalRoot") != str(root)
            or marker.get("productionTargetingDisabled") is not True
            or runtime.get("canonicalRoot") != str(root)
            or runtime.get("runtimeId") != marker.get("runtimeId")
            or runtime.get("productionTargetingDisabled") is not True):
        fail("runtime markers do not identify the dedicated isolated Android test target")
    protected = marker.get("protectedPaths")
    if not isinstance(protected, list) or not protected:
        fail("protected production paths are not enumerated")
    for item in protected:
        path = Path(str(item)).resolve(strict=False)
        if path == root or root in path.parents or path in root.parents:
            fail("isolated target overlaps a protected path")
    challenge_path = root / "update" / "authorizations" / "challenges" / f"{args.challenge}.json"
    verify_private_directory(challenge_path.parent, root)
    lock_path = challenge_path.with_suffix(".owner-code.lock")
    try:
        lock_fd = os.open(lock_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        fail("owner authorization is already being issued; a stale lock requires local review")
    try:
        os.write(lock_fd, f"{os.getpid()}\n".encode())
        os.fsync(lock_fd)
        challenge = load_private(challenge_path)
        now = int(time.time() * 1000)
        if (challenge.get("format") != 1 or challenge.get("runtimeId") != runtime.get("runtimeId")
                or challenge.get("consumed") is not False or challenge.get("expiresAt", 0) <= now):
            fail("challenge is expired, consumed, or belongs to another runtime")
        if challenge.get("ownerCodeHash") and challenge.get("ownerCodeIssuedAt", 0) + 120_000 > now:
            fail("a live owner code was already issued for this challenge")
        code = secrets.token_urlsafe(24)
        salt = secrets.token_hex(16)
        challenge["ownerCodeSalt"] = salt
        challenge["ownerCodeHash"] = hashlib.sha256(f"{salt}:{code}".encode()).hexdigest()
        challenge["ownerCodeIssuedAt"] = now
        atomic_private(challenge_path, challenge)
        print("One-use OFFGRID update authorization code (expires in 2 minutes):")
        print(code)
        print("Enter it only in the same authenticated browser session that requested this challenge.")
    finally:
        os.close(lock_fd)
        lock_path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
