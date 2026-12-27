#!/usr/bin/env python3
"""Extract only authenticated managed-upgrade tools. Never starts or activates a service."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile

SOURCE = "14c660c6db171b9a2208a8df8a01fe3b390af7e6"
TARGET = "6e9598abd22ae98ac1abacb841fa558ff673015c"
KEY_ID = "offgrid-prod-43ea1c72102a1b0de058af0b"
FINGERPRINT = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
TOOLS = ("offgrid_update_prototype.py", "offgrid_termux_migration_driver.py",
         "offgrid_production_trust_adapter.py", "offgrid_managed_upgrade.py",
         "offgrid_managed_upgrade_bootstrap.py")

def check(value, message):
    if not value:
        raise ValueError(message)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def private_directory(path, root):
    check(path.is_absolute() and path.resolve(strict=True) == path, "aliased directory")
    cursor = root
    for part in ("", *path.relative_to(root).parts):
        cursor = cursor / part
        s = cursor.lstat()
        check(stat.S_ISDIR(s.st_mode) and s.st_uid == os.geteuid() and not s.st_mode & 0o077,
              "unsafe private directory")

def extract_tools(archive, key, expected, work):
    check(len(expected) == 64 and digest(archive) == expected, "archive checksum mismatch")
    # The caller supplies a pinned public key; verify its SPKI fingerprint before use.
    script = """const c=require('node:crypto'),f=require('node:fs');
      const k=c.createPublicKey(f.readFileSync(process.argv[1]));
      if(k.asymmetricKeyType!=='ed25519')process.exit(1);
      process.stdout.write(c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex'));"""
    actual = subprocess.check_output(["node", "-e", script, str(key)], text=True)
    check(actual == FINGERPRINT, "production public key mismatch")
    limits = {"manifest.json": 32 * 1024**2, "manifest.sig": 4096, "payload.tar.gz": 512 * 1024**2}
    seen = set()
    with tarfile.open(archive, "r|gz") as tar:
        for member in tar:
            check(member.name in limits and member.name not in seen and member.isfile()
                  and 0 <= member.size <= limits[member.name], "invalid envelope member")
            seen.add(member.name)
            with tar.extractfile(member) as src, (work / member.name).open("xb") as dst:
                shutil.copyfileobj(src, dst, 1024 * 1024)
    check(seen == set(limits), "incomplete envelope")
    verify = """const c=require('node:crypto'),f=require('node:fs');
      process.exit(c.verify(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[3]),f.readFileSync(process.argv[2]))?0:1);"""
    subprocess.run(["node", "-e", verify, str(work / "manifest.json"), str(work / "manifest.sig"), str(key)],
                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    manifest = json.loads((work / "manifest.json").read_bytes())
    check(manifest.get("revision") == TARGET and manifest.get("sourceRevision") == TARGET
          and manifest.get("supportedFrom") == [{"installType": "prebuilt", "revision": SOURCE}]
          and manifest.get("signer", {}).get("keyId") == KEY_ID
          and manifest.get("releaseProvenance", {}).get("kind") == "production-managed-upgrade",
          "unexpected signed release identity")
    payload = work / "payload.tar.gz"
    check(digest(payload) == manifest["package"]["sha256"]
          and payload.stat().st_size == manifest["package"]["bytes"], "payload mismatch")
    revision = manifest["releaseProvenance"]["toolingRevision"]
    check(len(revision) == 40 and all(c in "0123456789abcdef" for c in revision), "invalid tooling revision")
    records = {r["path"]: r for r in manifest["package"]["files"]}
    wanted = {"install/" + name for name in TOOLS}
    check(wanted <= records.keys(), "signed tools missing")
    out = work / "tools"
    out.mkdir(mode=0o700)
    seen = set()
    with tarfile.open(payload, "r|gz") as tar:
        for member in tar:
            if member.name not in wanted:
                continue
            check(member.name not in seen and member.isfile() and member.size == records[member.name]["size"],
                  "invalid tool member")
            seen.add(member.name)
            dest = out / Path(member.name).name
            with tar.extractfile(member) as src, dest.open("xb") as dst:
                shutil.copyfileobj(src, dst)
            dest.chmod(0o400)
            check(digest(dest) == records[member.name]["sha256"], "tool checksum mismatch")
    check(seen == wanted, "incomplete tool inventory")
    return out, revision

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--package", type=Path, required=True)
    p.add_argument("--sha256", required=True)
    p.add_argument("--confirm", required=True)
    args = p.parse_args()
    try:
        check(args.confirm == "PREPARE VERIFIED TOOLS", "explicit confirmation required")
        prefix = Path(os.environ.get("PREFIX", ""))
        check(os.uname().machine in {"aarch64", "arm64"} and os.environ.get("ANDROID_ROOT")
              and prefix.name == "usr" and (prefix / "bin/termux-info").is_file(), "Termux required")
        home = Path.home().resolve(strict=True)
        root = home / "nomad-m2b"
        private_directory(root, root)
        update = root / "update"
        private_directory(update, root)
        current = root / "current"
        check(current.is_symlink() and current.resolve(strict=True) == root / "releases" / SOURCE,
              "unexpected active release")
        key = update / "trusted-keys" / (KEY_ID + ".pem")
        private_directory(key.parent, root)
        s = key.lstat()
        check(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid() and not s.st_mode & 0o022
              and key.resolve() == key, "unsafe public key")
        archive = args.package
        check(archive.is_absolute() and archive.resolve(strict=True) == archive
              and update in archive.parents and archive.is_file() and not archive.is_symlink(),
              "package must be inside the private update directory")
        s = archive.stat()
        check(s.st_uid == os.geteuid() and s.st_nlink == 1 and not s.st_mode & 0o077,
              "unsafe package permissions")
        check(shutil.disk_usage(root).free >= 576 * 1024**2, "insufficient bootstrap scratch space")
        with tempfile.TemporaryDirectory(prefix="managed-tools-", dir=update) as temp:
            tools, revision = extract_tools(archive, key, args.sha256, Path(temp))
            dest = update / ("managed-tools-" + revision)
            check(not dest.exists() and not dest.is_symlink(), "tool destination already exists")
            os.rename(tools, dest)
        print(json.dumps({"tools": str(dest), "revision": revision, "activation": "not performed"}))
        return 0
    except (ValueError, OSError, KeyError, subprocess.SubprocessError, tarfile.TarError) as exc:
        print("Bootstrap refused: " + str(exc), file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
