#!/usr/bin/env python3
"""Verify fresh enrollment from an actual signed installer in an isolated directory."""
import argparse
import json
import hashlib
import tarfile
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "install"))
import offgrid_unified as unified
import offgrid_unified_update as updates


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--revision", required=True)
    args = parser.parse_args()
    unified.require(unified.digest(args.bundle) == args.sha256, "bundle checksum mismatch")
    with tempfile.TemporaryDirectory(prefix="offgrid-fresh-qualify-", dir="/private/tmp") as temp:
        base = Path(temp).resolve()
        root = base / "offgrid-prebuilt"
        root.mkdir(mode=0o700)
        releases = root / "releases"
        releases.mkdir()
        (root / "config").mkdir(mode=0o700)
        (root / "config/runtime.env").write_text("export PORT='8080'\n")
        (root / "config/runtime.env").chmod(0o600)
        (root / "data").mkdir(mode=0o700)
        with sqlite3.connect(root / "data/nomad.db") as db:
            db.execute("CREATE TABLE fixture (id INTEGER PRIMARY KEY)")
        (root / "data/nomad.db").chmod(0o600)
        with unified.authenticated_distribution(args.bundle.resolve(), expected_sha=args.sha256) as (work, manifest):
            unified.require(manifest["revision"] == args.revision, "revision mismatch")
            subprocess.run(["tar", "-xzf", str(work / "offgrid-android-arm64.tar.gz"), "-C", str(base)], check=True)
            extracted = base / ("offgrid-android-arm64-" + args.revision[:7])
            release = releases / args.revision
            extracted.rename(release)
            (root / "current").symlink_to("releases/" + args.revision)
            shutil.copytree(release / "supervisor", root / "supervisor")
            launcher = base / "offgrid"
            with tarfile.open(args.bundle, "r|gz") as bundle:
                candidates = [m for m in bundle if m.name.endswith("/offgrid-command.sh")]
                unified.require(len(candidates) == 1, "missing signed launcher")
                member = candidates[0]
            with tarfile.open(args.bundle, "r:gz") as bundle:
                data = bundle.extractfile(member.name).read()
            unified.require(hashlib.sha256(data).hexdigest() == manifest["files"]["offgrid-command.sh"],
                            "launcher digest mismatch")
            launcher.write_bytes(data)
            launcher.chmod(0o700)
        binding = base / "binding"
        binding.write_text(str(root) + "\n")
        binding.chmod(0o600)
        pins = dict(source_revision=args.revision, bundle_sha=args.sha256,
                    launcher_sha=unified.UNIFIED_LAUNCHER)
        first = unified.enroll(root, args.bundle.resolve(), launcher, binding, **pins)
        second = unified.enroll(root, args.bundle.resolve(), launcher, binding, **pins)
        unified.require(first == second, "fresh enrollment is not idempotent")
        context = updates.context(root, launcher, binding)
        unified.require(context["descriptor"]["revision"] == args.revision, "managed identity mismatch")
        print(json.dumps(dict(result="PASS", revision=args.revision, signedInstaller=True,
                              managedIdentity=True, idempotent=True,
                              limitation="Isolated filesystem; Android installer shell and native services not executed")))


if __name__ == "__main__":
    main()
