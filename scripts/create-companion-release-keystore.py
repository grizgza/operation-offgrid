#!/usr/bin/env python3
"""Create a dedicated Android signing store and verify an encrypted HDD backup.

Run in an interactive terminal. Passwords are entered only at keytool prompts.
No private key material is emitted or placed in command arguments.
"""
import argparse
import hashlib
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PRODUCTION_IMAGE = Path.home() / "Documents/ChatGPT/OFFGRID-Secure/Offgrid-Production-Vault-2.sparsebundle"
ARCHIVE_IMAGE = Path("/Volumes/5TB HDD/Operation OFFGRID/Offgrid-Archive-Vault.sparsebundle")
ALIAS = "offgrid-companion"


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def mounted_image(image, allowed_name):
    import re
    info = plistlib.loads(subprocess.check_output(["hdiutil", "info", "-plist"]))
    images = [i for i in info["images"] if i.get("image-path") == str(image)]
    require(len(images) == 1 and images[0].get("image-encrypted") is True
            and images[0].get("writeable") is True, "Expected encrypted writable vault is unavailable.")
    mounts = [Path(e["mount-point"]) for e in images[0].get("system-entities", []) if e.get("mount-point")]
    require(len(mounts) == 1 and mounts[0].parent == Path("/Volumes")
            and re.fullmatch(allowed_name + r"(?: [0-9]+)?", mounts[0].name)
            and mounts[0].resolve() == mounts[0], "Unexpected vault mount.")
    return mounts[0]


def private_directory(root):
    target = root / "Companion-Signing-v1.0.0"
    require(not target.is_symlink(), "Unsafe signing directory.")
    target.mkdir(mode=0o700, exist_ok=True)
    require(target.resolve() == target and target.stat().st_mode & 0o077 == 0,
            "Signing directory permissions are unsafe.")
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-existing", action="store_true", help="Reopen the existing encrypted backup")
    args = parser.parse_args()
    require(sys.stdin.isatty() and sys.stdout.isatty(), "Run this in an interactive terminal.")
    production = mounted_image(PRODUCTION_IMAGE, "OFFGRID Production Vault")
    archive = mounted_image(ARCHIVE_IMAGE, "OFFGRID Archive")
    require(production.stat().st_dev != archive.stat().st_dev, "Independent vault is required.")
    require("5TB HDD" in str(ARCHIVE_IMAGE) and ARCHIVE_IMAGE.is_dir(), "External archive is unavailable.")
    keytool = shutil.which("keytool")
    require(keytool, "JDK keytool is unavailable.")
    primary = private_directory(production) / "companion-release.p12"
    backup = private_directory(archive) / "companion-release.p12"
    os.umask(0o077)
    if not args.verify_existing:
        require(not primary.exists() and not backup.exists() and not primary.is_symlink() and not backup.is_symlink(),
                "A signing store already exists. Refusing to replace it.")
        print("Create the Companion signing store. Enter and retain its password privately.", flush=True)
        subprocess.run([keytool, "-genkeypair", "-alias", ALIAS, "-keyalg", "RSA", "-keysize", "3072",
                        "-validity", "10000", "-storetype", "PKCS12", "-keystore", str(primary),
                        "-dname", "CN=Operation OFFGRID Companion"], check=True)
        require(primary.is_file() and not primary.is_symlink(), "Signing store not created.")
        with primary.open("rb") as src, backup.open("xb") as dst:
            shutil.copyfileobj(src, dst)
            dst.flush()
            os.fsync(dst.fileno())
    require(all(p.is_file() and not p.is_symlink() and p.resolve() == p and
                p.stat().st_mode & 0o077 == 0 for p in (primary, backup)),
            "Existing signing stores are missing or unsafe.")
    require(hashlib.sha256(primary.read_bytes()).digest() == hashlib.sha256(backup.read_bytes()).digest(),
            "Encrypted backup differs.")
    print("Verify the independent encrypted backup. Enter the same store password at the prompt.", flush=True)
    subprocess.run([keytool, "-list", "-v", "-alias", ALIAS, "-storetype", "PKCS12",
                    "-keystore", str(backup)], check=True)
    print("Encrypted backup reopened and certificate verified. Record the public SHA-256 fingerprint.", flush=True)


if __name__ == "__main__":
    main()
