#!/usr/bin/env python3
"""Focused tests for browser-safe signed package validation."""
from __future__ import annotations

import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import uuid

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("offgrid_update_fixture_helpers", HERE / "test-offgrid-update-prototype.py")
if SPEC is None or SPEC.loader is None:
    raise SystemExit("Cannot load disposable update fixture helpers.")
fixtures = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(fixtures)


def main() -> int:
    candidates = [os.environ.get("OFFGRID_OPENSSL", shutil.which("openssl") or "openssl"), "/opt/homebrew/opt/openssl@3/bin/openssl"]
    openssl = None
    for candidate in candidates:
        probe = subprocess.run([candidate, "genpkey", "-algorithm", "ED25519", "-out", str(fixtures.KEY)], capture_output=True)
        if probe.returncode == 0:
            openssl = candidate
            break
        fixtures.KEY.unlink(missing_ok=True)
    if openssl is None:
        raise RuntimeError("An OpenSSL build with Ed25519 support is required for this focused test.")
    fixtures.OPENSSL = openssl
    os.environ["OFFGRID_OPENSSL"] = openssl
    subprocess.run([openssl, "pkey", "-in", str(fixtures.KEY), "-pubout", "-out", str(fixtures.PUB)], check=True, capture_output=True)
    os.chmod(fixtures.KEY, 0o600)
    runtime = fixtures.create_runtime("source", 18930)
    incoming = runtime / "update/incoming"
    incoming.mkdir(mode=0o700, parents=True)
    valid_source = fixtures.make_package(runtime)
    valid_archive = incoming / f"{uuid.uuid4()}.tar.gz"
    shutil.copyfile(valid_source, valid_archive)
    command = [sys.executable, str(fixtures.UPDATER), "validate", "--runtime", str(runtime), "--archive", str(valid_archive),
               "--trusted-key", str(fixtures.PUB), "--fixture-only"]
    valid = subprocess.run(command, text=True, capture_output=True, check=True)
    result = json.loads(valid.stdout)
    assert result["valid"] is True and result["storageSufficient"] is True
    assert result["archiveSha256"] == hashlib.sha256(valid_archive.read_bytes()).hexdigest()
    assert result["nativeModuleProbe"].startswith("deferred")
    print("PASS signed package metadata, payload checksums, compatibility, and storage validate without executing native modules")

    bad_source = fixtures.make_package(runtime, revision="bad-signature", bad_signature=True)
    bad_archive = incoming / f"{uuid.uuid4()}.tar.gz"
    shutil.copyfile(bad_source, bad_archive)
    rejected = subprocess.run([*command[:command.index("--archive") + 1], str(bad_archive), *command[command.index("--archive") + 2:]],
                              text=True, capture_output=True)
    assert rejected.returncode != 0
    print("PASS tampered signature is rejected before payload staging")

    alias = incoming / f"{uuid.uuid4()}.tar.gz"
    alias.symlink_to(valid_archive)
    rejected = subprocess.run([*command[:command.index("--archive") + 1], str(alias), *command[command.index("--archive") + 2:]],
                              text=True, capture_output=True)
    assert rejected.returncode != 0 and "symlink" in rejected.stderr.lower()
    print("PASS symlinked archive is rejected before resolving its target")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    finally:
        for runtime in reversed(fixtures.CREATED_RUNTIMES):
            try:
                fixtures.stop_fixture_runtime(runtime)
            except Exception:
                pass
        shutil.rmtree(fixtures.TMP, ignore_errors=True)
