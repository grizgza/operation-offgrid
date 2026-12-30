#!/usr/bin/env python3
"""Verify a public OFFGRID bundle without installing or running its contents."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import sys
import tarfile
import tempfile

PIN = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
ROOT = "offgrid-v1.0.0-android-arm64/"
REV = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
NAMES = {"offgrid-android-arm64.tar.gz", "offgrid-android-arm64.tar.gz.sha256",
         "install_offgrid_termux.sh", "install_prebuilt_termux.sh", "prebuilt_install_lib.sh",
         "install.sh", "offgrid-command.sh", "public-key.pem", "distribution.json", "distribution.sig"}

def check(value, message):
    if not value:
        raise ValueError(message)

def digest(stream):
    h = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        h.update(block)
    return h.hexdigest()

def verify(bundle, revision=REV, version="1.0.0"):
    root_prefix = "offgrid-v" + version + "-android-arm64/"
    with tempfile.TemporaryDirectory(prefix="offgrid-public-verify-") as tmp:
        root = Path(tmp)
        seen = set()
        with tarfile.open(bundle, "r|gz") as tar:
            for m in tar:
                check(m.name.startswith(root_prefix), "Invalid bundle root")
                name = m.name[len(root_prefix):]
                check(name in NAMES and name not in seen and m.isfile(), "Invalid bundle member")
                check(m.size <= (256 * 1024**2 if name.endswith(".tar.gz") else 1024**2), "Oversized member")
                seen.add(name)
                with (root / name).open("xb") as out:
                    shutil.copyfileobj(tar.extractfile(m), out, 1024 * 1024)
        check(seen == NAMES, "Incomplete bundle")
        code = """const c=require('node:crypto'),f=require('node:fs');
        const key=c.createPublicKey(f.readFileSync(process.argv[1]));
        const fp=c.createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
        process.exit(key.asymmetricKeyType==='ed25519' && fp===process.argv[4] &&
          c.verify(null,f.readFileSync(process.argv[2]),key,f.readFileSync(process.argv[3]))?0:1);"""
        subprocess.run(["node", "-e", code, str(root/"public-key.pem"), str(root/"distribution.json"),
                        str(root/"distribution.sig"), PIN], check=True)
        manifest = json.loads((root/"distribution.json").read_text())
        check(manifest["revision"] == revision and manifest["version"] == version, "Wrong release")
        check(set(manifest["files"]) == NAMES - {"distribution.json", "distribution.sig"}, "Incomplete signed file list")
        for name, expected in manifest["files"].items():
            with (root/name).open("rb") as f:
                check(digest(f) == expected, "Digest mismatch: " + name)
        payload = root/"offgrid-android-arm64.tar.gz"
        check((root/(payload.name+".sha256")).read_text().strip() == manifest["files"][payload.name], "Sidecar mismatch")
        prefix = root_prefix if version == "1.0.0" else "offgrid-android-arm64-" + revision[:7] + "/"
        hashes, links, sums, metadata = {}, {}, None, {}
        with tarfile.open(payload, "r|gz") as tar:
            for m in tar:
                if m.isdir() and m.name.rstrip("/") == prefix.rstrip("/"):
                    continue
                check(m.name.startswith(prefix), "Invalid payload root")
                n = m.name[len(prefix):].rstrip("/")
                check(n and all(p not in ("", ".", "..") for p in n.split("/")), "Invalid payload path")
                if m.isdir():
                    continue
                check(n not in hashes and n not in links, "Duplicate payload member")
                if m.issym():
                    target = PurePosixPath(m.linkname)
                    check(not target.is_absolute(), "Absolute link")
                    parts = list(PurePosixPath(n).parent.parts)
                    for p in target.parts:
                        if p == "..":
                            check(parts, "Escaping link")
                            parts.pop()
                        elif p != ".":
                            parts.append(p)
                    links[n] = "/".join(parts)
                else:
                    check(m.isfile(), "Unsupported payload member")
                    stream = tar.extractfile(m)
                    if n == "SHA256SUMS" or n in ("release.json", "runtime-platform.json"):
                        data = stream.read()
                        hashes[n] = hashlib.sha256(data).hexdigest()
                        if n == "SHA256SUMS":
                            sums = data.decode().splitlines()
                        else:
                            metadata[n] = json.loads(data)
                    else:
                        hashes[n] = digest(stream)
        if version != "1.0.0":
            import runpy
            required = runpy.run_path(str(Path(__file__).with_name("build-offgrid-fresh-candidate.py")))["REQUIRED"]
            check(required <= hashes.keys(), "Missing maintenance resources")
        check(sums is not None, "Missing checksum inventory")
        inventory = {}
        for line in sums:
            sha, name = line.split("  ", 1)
            check(name not in inventory, "Duplicate checksum")
            inventory[name] = sha
        check(inventory == {n: h for n, h in hashes.items() if n != "SHA256SUMS"}, "Payload inventory mismatch")
        check(all(t in hashes or any(n.startswith(t + "/") for n in hashes) for t in links.values()),
              "Missing link target")
        check(metadata["release.json"]["gitRevision"] == revision, "Release revision mismatch")
        platform = metadata["runtime-platform.json"]
        check(platform["platform"] == "android" and platform["architecture"] == "arm64"
              and platform["nodeModuleAbi"] == "137", "Runtime mismatch")
        return {"revision": revision, "files": len(hashes), "symlinks": len(links), "signature": "PASS",
                "payloadIntegrity": "PASS", "nativeExecution": "not tested by this verifier"}

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--revision", default=REV)
    parser.add_argument("--version", default="1.0.0")
    args = parser.parse_args()
    print(json.dumps(verify(args.bundle, args.revision, args.version), indent=2))
