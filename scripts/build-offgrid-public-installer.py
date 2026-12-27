#!/usr/bin/env python3
"""Build the v1.0.0 fresh installer from the authenticated production payload."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import runpy
import shutil
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "dist/6b-final/offgrid-managed-39032f8-to-3a9bd83.tar.gz"
SOURCE_SHA = "075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c"
REV = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
FINGERPRINT = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
KEY_ID = "offgrid-prod-43ea1c72102a1b0de058af0b"
VAULT = Path("/Volumes/OFFGRID Production Vault")
NAME = "offgrid-v1.0.0-android-arm64"
TOOLS = ("install_offgrid_termux.sh", "install_prebuilt_termux.sh", "prebuilt_install_lib.sh")

def require(condition, message):
    if not condition:
        raise ValueError(message)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def canonical(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode()

def node(code, *args):
    return subprocess.check_output(["node", "-e", code, *map(str, args)], text=True).strip()

def safe_name(name):
    p = PurePosixPath(name)
    return bool(name) and not p.is_absolute() and all(x not in ("", ".", "..") for x in name.split("/"))

class HashReader:
    def __init__(self, stream):
        self.stream, self.hash = stream, hashlib.sha256()
    def read(self, size=-1):
        data = self.stream.read(size)
        self.hash.update(data)
        return data

def rewrap(payload, manifest, destination):
    files = {r["path"]: r for r in manifest["package"]["files"]}
    links = {r["path"]: r["target"] for r in manifest["package"]["symlinks"]}
    all_names = files.keys() | links.keys()
    require(len(files) == len(manifest["package"]["files"]) and
            len(links) == len(manifest["package"]["symlinks"]) and not files.keys() & links.keys(),
            "Duplicate signed inventory")
    require(all(safe_name(n) for n in files.keys() | links.keys()), "Unsafe signed path")
    for name, target in links.items():
        require(not PurePosixPath(target).is_absolute(), "Absolute link")
        parts = list(PurePosixPath(name).parent.parts)
        for part in PurePosixPath(target).parts:
            if part == "..":
                require(parts, "Escaping link")
                parts.pop()
            elif part != ".":
                parts.append(part)
        resolved = "/".join(parts)
        require(resolved and resolved not in links and
                any(f == resolved or f.startswith(resolved + "/") for f in files), "Invalid link target")
    seen = set()
    with tarfile.open(payload, "r|gz") as source, tarfile.open(destination, "w:gz", compresslevel=6) as out:
        for member in source:
            n = member.name.rstrip("/")
            require(safe_name(n), "Unsafe archive member")
            info = tarfile.TarInfo(NAME + "/" + n)
            info.mode = member.mode & 0o777
            if member.isdir():
                info.type = tarfile.DIRTYPE
                out.addfile(info)
                continue
            require(n not in seen and n in all_names, "Unexpected archive member")
            seen.add(n)
            if n in links:
                require(member.issym() and member.linkname == links[n], "Link mismatch")
                info.type, info.linkname = tarfile.SYMTYPE, member.linkname
                out.addfile(info)
            else:
                r = files[n]
                require(member.isfile() and member.size == r["size"], "File type or size mismatch")
                info.size = member.size
                reader = HashReader(source.extractfile(member))
                out.addfile(info, reader)
                require(reader.hash.hexdigest() == r["sha256"], "File digest mismatch: " + n)
    require(seen == all_names, "Incomplete signed inventory")

def add_file(tar, path, name, mode=0o644):
    info = tarfile.TarInfo(NAME + "/" + name)
    info.size, info.mode = path.stat().st_size, mode
    with path.open("rb") as stream:
        tar.addfile(info, stream)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sign", action="store_true", required=True)
    args = parser.parse_args()
    require(digest(SOURCE) == SOURCE_SHA, "Source envelope checksum mismatch")
    require(shutil.disk_usage(ROOT).free >= 4 * 1024**3, "At least 4 GiB free required")
    signing = runpy.run_path(str(ROOT / "scripts/build-offgrid-managed-envelope.py"))
    key = signing["vault_key"]()
    public = VAULT / ("production-signing/" + KEY_ID + ".pem")
    outdir = ROOT / "dist/public-v1.0.0-r2"
    outdir.mkdir(exist_ok=True)
    result = outdir / (NAME + ".tar.gz")
    require(not result.exists(), "Refusing to overwrite distribution")
    with tempfile.TemporaryDirectory(prefix="offgrid-public-", dir="/private/tmp") as tmp:
        work = Path(tmp)
        with tarfile.open(SOURCE, "r|gz") as archive:
            seen = set()
            for m in archive:
                require(m.isfile() and m.name in ("manifest.json", "manifest.sig", "payload.tar.gz")
                        and m.name not in seen, "Invalid source envelope")
                seen.add(m.name)
                with (work / m.name).open("xb") as f:
                    shutil.copyfileobj(archive.extractfile(m), f, 1024 * 1024)
            require(len(seen) == 3, "Incomplete source envelope")
        verify = runpy.run_path(str(ROOT / "install/offgrid_update_prototype.py"))["verify_signature"]
        verify(work / "manifest.json", work / "manifest.sig", public)
        manifest = json.loads((work / "manifest.json").read_text())
        require(manifest["revision"] == REV and digest(work / "payload.tar.gz") == manifest["package"]["sha256"],
                "Source payload identity mismatch")
        payload = work / "offgrid-android-arm64.tar.gz"
        rewrap(work / "payload.tar.gz", manifest, payload)
        (work / (payload.name + ".sha256")).write_text(digest(payload) + "\n")
        records = {r["path"]: r for r in manifest["package"]["files"]}
        for tool in TOOLS:
            if tool in ("install_offgrid_termux.sh", "install_prebuilt_termux.sh"):
                data = (ROOT / "install/public" / tool).read_bytes()
            else:
                data = subprocess.check_output(
                    ["git", "-C", str(ROOT), "show", "c24d996:install/" + tool])
                require(hashlib.sha256(data).hexdigest() == records["install/" + tool]["sha256"],
                        "Installer source differs from signed payload")
            (work / tool).write_bytes(data)
        for tool in ("install.sh", "offgrid-command.sh"):
            shutil.copyfile(ROOT / "install/public" / tool, work / tool)
        shutil.copyfile(public, work / "public-key.pem")
        names = [payload.name, payload.name + ".sha256", *TOOLS, "install.sh", "offgrid-command.sh", "public-key.pem"]
        public_manifest = dict(format=1, version="1.0.0", revision=REV, platform="android",
            architecture="arm64", nodeMajor=24, nodeAbi=137, signer=KEY_ID,
            sourceEnvelopeSha256=SOURCE_SHA,
            files={n: digest(work / n) for n in names})
        (work / "distribution.json").write_bytes(canonical(public_manifest))
        node("const c=require('node:crypto'),f=require('node:fs');f.writeFileSync(process.argv[1],c.sign(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3])),{flag:'wx',mode:0o600})",
             work / "distribution.sig", work / "distribution.json", key)
        require(node("const c=require('node:crypto'),f=require('node:fs');process.stdout.write(String(c.verify(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3]))))",
                     work / "distribution.json", work / "public-key.pem", work / "distribution.sig") == "true",
                "Distribution signature verification failed")
        with result.open("xb") as raw, tarfile.open(fileobj=raw, mode="w:gz", compresslevel=1) as tar:
            for name in [*names, "distribution.json", "distribution.sig"]:
                add_file(tar, work / name, name, 0o755 if name.endswith(".sh") else 0o644)
    checksum = digest(result)
    result.with_suffix(result.suffix + ".sha256").write_text(checksum + "  " + result.name + "\n")
    print(json.dumps({"archive": result.name, "bytes": result.stat().st_size, "sha256": checksum,
                      "revision": REV, "signerSpkiSha256": FINGERPRINT}, indent=2))

if __name__ == "__main__":
    main()
