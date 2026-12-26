#!/usr/bin/env python3
"""Verify a signed managed envelope and its complete extracted inventory locally."""
import argparse
import hashlib
import json
from pathlib import Path
from pathlib import PurePosixPath
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "install"))
import offgrid_managed_upgrade as upgrade

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--archive", type=Path, required=True)
    p.add_argument("--sha256", required=True)
    p.add_argument("--public-key", type=Path, required=True)
    args = p.parse_args()
    archive, key = args.archive.resolve(strict=True), args.public_key.resolve(strict=True)
    if upgrade.migration.digest(archive) != args.sha256:
        raise SystemExit("Archive checksum mismatch.")
    fingerprint = subprocess.check_output(["node", "-e", """
      const c=require('node:crypto'),f=require('node:fs');
      const k=c.createPublicKey(f.readFileSync(process.argv[1]));
      if(k.asymmetricKeyType!=='ed25519')process.exit(1);
      process.stdout.write(c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex'));
    """, str(key)], text=True)
    if fingerprint != upgrade.KEY_FINGERPRINT:
        raise SystemExit("Public key fingerprint mismatch.")
    start = time.monotonic()
    manifest, scratch, payload = upgrade.update.read_outer_package(archive, key)
    try:
        upgrade.validate_manifest(manifest, {"schema": 0})
        with tempfile.TemporaryDirectory(prefix="offgrid-verified-release-", dir="/private/tmp") as temp:
            stage = Path(temp).resolve() / "release"
            upgrade.update.verify_payload(payload, manifest, stage, probe_native_modules=False)
            upgrade.migration.verify_staged_release(stage, manifest)
            checksums = {}
            for line in (stage / "SHA256SUMS").read_text().splitlines():
                expected, name = line.split("  ", 1)
                if name in checksums or upgrade.migration.digest(stage / upgrade.update.safe_relative(name, "checksum")) != expected:
                    raise SystemExit("Checksum inventory mismatch.")
                checksums[name] = expected
            files = manifest["package"]["files"]
            if set(checksums) != {f["path"] for f in files} - {"SHA256SUMS"}:
                raise SystemExit("Checksum inventory incomplete.")
            revision = manifest["releaseProvenance"]["toolingRevision"]
            for name in ("offgrid_managed_upgrade.py", "offgrid_update_prototype.py",
                         "offgrid_termux_migration_driver.py", "offgrid_production_trust_adapter.py",
                         "offgrid_managed_upgrade_bootstrap.py"):
                expected = subprocess.check_output(["git", "-C", str(ROOT), "show", revision + ":install/" + name])
                if (stage / "install" / name).read_bytes() != expected:
                    raise SystemExit("Bundled tool provenance mismatch.")
            native = [f["path"] for f in files if f["path"].endswith(".node")]
            for name in native:
                header = (stage / name).open("rb").read(20)
                if header[:4] != b"\x7fELF" or header[5] != 1 or int.from_bytes(header[18:20], "little") != 183:
                    raise SystemExit("Native addon is not little-endian AArch64 ELF.")
            dirs = {str(parent) for f in files + manifest["package"]["symlinks"]
                    for parent in PurePosixPath(f["path"]).parents if str(parent) != "."}
            blocks = sum(((f["size"] + 4095) // 4096) * 4096 for f in files)
            blocks += 4096 * (len(dirs) + len(manifest["package"]["symlinks"]))
            print(json.dumps({"signature": "verified", "fingerprint": fingerprint,
                "files": len(files), "symlinks": len(manifest["package"]["symlinks"]),
                "nativeElfAarch64": native, "expandedBytes": sum(f["size"] for f in files),
                "allocatedStageKiBOnMac": int(subprocess.check_output(["du", "-sk", str(stage)], text=True).split()[0]),
                "estimatedAndroid4KiBBlocksBytes": blocks, "payloadBytes": payload.stat().st_size,
                "toolingRevision": revision, "seconds": round(time.monotonic() - start, 2)}, indent=2))
    finally:
        shutil.rmtree(scratch)

if __name__ == "__main__":
    main()
