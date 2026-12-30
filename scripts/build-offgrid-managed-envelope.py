#!/usr/bin/env python3
"""Create the v1 managed-upgrade envelope from the verified Android build.

No application compilation or production access. Signing requires an already
mounted, encrypted production vault and an explicit --sign flag.
"""
import argparse
import copy
import gzip
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import plistlib
import shutil
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "dist/8-final/offgrid-android-arm64-a48a287.tar.gz"
BASE_SHA = "fcdd93812fd6f60e1596abb7277eebde119f79a2864d705fbdc4b0d5ac1b7a79"
BUILD = "a48a28772a42ed5e1b2bd6f8f46a98a5436ea4e1"
SOURCE = "39032f83a24bffdc21ccaec3dfd79b0011860a84"
TARGET = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
KEY_ID = "offgrid-prod-43ea1c72102a1b0de058af0b"
FINGERPRINT = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
VAULT = Path("/Volumes/OFFGRID Production Vault")
IMAGE = Path.home() / "Documents/ChatGPT/OFFGRID-Secure/Offgrid-Production-Vault-2.sparsebundle"
TOOLS = ("offgrid_update_prototype.py", "offgrid_termux_migration_driver.py",
         "offgrid_production_trust_adapter.py", "offgrid_managed_upgrade.py",
         "offgrid_managed_upgrade_bootstrap.py")

def check(ok, message):
    if not ok:
        raise SystemExit(message)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args])

def json_bytes(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode()

def vault_location():
    info = plistlib.loads(subprocess.check_output(["hdiutil", "info", "-plist"]))
    images = [i for i in info["images"] if i.get("image-path") == str(IMAGE)]
    check(len(images) == 1 and images[0].get("image-encrypted") is True
          and images[0].get("writeable") is True, "The expected encrypted writable vault is not mounted.")
    mounts = [Path(e["mount-point"]) for e in images[0].get("system-entities", []) if e.get("mount-point")]
    import re
    check(len(mounts) == 1 and mounts[0].parent == Path("/Volumes")
          and re.fullmatch(r"OFFGRID Production Vault(?: [0-9]+)?", mounts[0].name)
          and mounts[0].resolve() == mounts[0], "Unexpected production vault mount.")
    return mounts[0]


def vault_key():
    vault = vault_location()
    key = vault / "production-signing/private-signing-key.pem"
    check(key.is_file() and key.resolve() == key and not key.stat().st_mode & 0o077,
          "Private key is absent or has unsafe permissions.")
    code = """
      const c=require('node:crypto'),f=require('node:fs');
      const k=c.createPublicKey(c.createPrivateKey(f.readFileSync(process.argv[1])));
      if(k.asymmetricKeyType!=='ed25519')process.exit(1);
      process.stdout.write(c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex'));
    """
    fingerprint = subprocess.check_output(["node", "-e", code, str(key)], text=True).strip()
    check(fingerprint == FINGERPRINT, "Production signing key fingerprint mismatch.")
    public = vault / ("production-signing/" + KEY_ID + ".pem")
    check(public.is_file() and public.resolve() == public, "Production public key unavailable.")
    public_check = """const c=require('node:crypto'),f=require('node:fs');
      const k=c.createPublicKey(f.readFileSync(process.argv[1]));
      if(k.asymmetricKeyType!=='ed25519')process.exit(1);
      process.stdout.write(c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex'));"""
    check(subprocess.check_output(["node", "-e", public_check, str(public)], text=True).strip() == FINGERPRINT,
          "Vault public key does not match the production fingerprint.")
    return key

class HashReader:
    def __init__(self, stream):
        self.stream, self.hash = stream, hashlib.sha256()
    def read(self, n=-1):
        data = self.stream.read(n)
        self.hash.update(data)
        return data

def add_bytes(tar, name, data, mode=0o644):
    info = tarfile.TarInfo(name)
    info.size, info.mode = len(data), mode
    tar.addfile(info, io.BytesIO(data))
    return {"path": name, "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}

def make_payload(output, tooling):
    replacements = {"install/" + name: git("show", tooling + ":install/" + name) for name in TOOLS}
    provenance = {
        "applicationRevision": TARGET, "compiledAssetRevision": BUILD,
        "compiledAssetArchiveSha256": BASE_SHA, "toolingRevision": tooling,
        "androidDependencySourceRevision": SOURCE,
        "androidDependencySourceSha256": "f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde",
        "toolSha256": {n: hashlib.sha256(replacements["install/" + n]).hexdigest() for n in TOOLS},
        "releaseDesignation": "1.0.0",
        "assetEquivalence": "No runtime application source, database migration or dependency changes between compiledAssetRevision and applicationRevision",
    }
    replacements["release-build-provenance.json"] = json_bytes(provenance)
    files, links, seen = [], [], set()
    prefix = "offgrid-android-arm64-a48a287/"
    with base_stream(BASE) as source, output.open("xb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, compresslevel=6) as gz:
            with tarfile.open(fileobj=gz, mode="w|") as out:
                for member, stream in source:
                    if member.name == prefix.rstrip("/") and member.isdir():
                        continue
                    check(member.name.startswith(prefix), "Unexpected base archive root.")
                    name = member.name[len(prefix):].rstrip("/")
                    if not name:
                        continue
                    parts = PurePosixPath(name).parts
                    check(not name.startswith("/") and ".." not in parts and "." not in parts
                          and name not in seen, "Unsafe or duplicate base archive path.")
                    seen.add(name)
                    if name == "SHA256SUMS":
                        continue
                    if member.isdir():
                        info = tarfile.TarInfo(name)
                        info.type, info.mode = tarfile.DIRTYPE, 0o755
                        out.addfile(info)
                    elif member.issym():
                        info = tarfile.TarInfo(name)
                        info.type, info.linkname = tarfile.SYMTYPE, member.linkname
                        out.addfile(info)
                        links.append({"path": name, "target": member.linkname})
                    elif member.isfile():
                        data = replacements.pop(name, None)
                        if name in ("release.json", "runtime-platform.json"):
                            meta = json.loads(stream.read())
                            check(meta.get("gitRevision") == BUILD, "Unexpected compiled asset identity.")
                            meta.update(gitRevision=TARGET, sourceTreeDirty=False, releaseDesignation="1.0.0")
                            data = json_bytes(meta)
                        if data is not None:
                            files.append(add_bytes(out, name, data, member.mode))
                        else:
                            info = tarfile.TarInfo(name)
                            info.size, info.mode = member.size, member.mode
                            reader = HashReader(stream)
                            out.addfile(info, reader)
                            files.append({"path": name, "size": member.size, "sha256": reader.hash.hexdigest()})
                    else:
                        check(False, "Unsupported base archive member type.")
                # New tool is not present in the base distribution.
                for name, data in sorted(replacements.items()):
                    check(name in {"install/offgrid_managed_upgrade.py", "install/offgrid_managed_upgrade_bootstrap.py"}, "Expected base member missing: " + name)
                    files.append(add_bytes(out, name, data))
                sums = "".join(f"{r['sha256']}  {r['path']}\n" for r in sorted(files, key=lambda r: r["path"]))
                files.append(add_bytes(out, "SHA256SUMS", sums.encode()))
    return files, links

class base_stream:
    def __init__(self, path):
        self.tar = tarfile.open(path, "r|gz")
    def __enter__(self):
        def members():
            for m in self.tar:
                yield m, self.tar.extractfile(m) if m.isfile() else None
        return members()
    def __exit__(self, *args):
        self.tar.close()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tooling-revision", required=True)
    parser.add_argument("--sign", action="store_true", required=True)
    parser.add_argument("--replace-task-output-sha256", help="Replace only the exact task-generated draft envelope")
    args = parser.parse_args()
    tooling = git("rev-parse", args.tooling_revision + "^{commit}").decode().strip()
    check(tooling == args.tooling_revision, "Use a full committed tooling revision.")
    check(git("rev-parse", TARGET + "^{commit}").decode().strip() == TARGET, "Target unavailable.")
    changes = git("diff", "--name-only", BUILD, TARGET, "--", "admin").decode().splitlines()
    check(all(p.startswith("admin/tests/") for p in changes), "Runtime application inputs differ from the verified build.")
    check(digest(BASE) == BASE_SHA, "Verified base archive checksum mismatch.")
    key = vault_key()
    out = ROOT / "dist/6b-final"
    out.mkdir(parents=True, exist_ok=True)
    result = out / "offgrid-managed-39032f8-to-3a9bd83.tar.gz"
    if result.exists():
        check(args.replace_task_output_sha256 and digest(result) == args.replace_task_output_sha256,
              "Refusing to overwrite an existing signed envelope.")
    else:
        check(not args.replace_task_output_sha256, "Expected draft envelope is missing.")
    check(shutil.disk_usage(ROOT).free >= 4 * 1024**3, "Insufficient local packaging space.")
    with tempfile.TemporaryDirectory(prefix="offgrid-envelope-", dir="/private/tmp") as temporary:
        work = Path(temporary)
        payload = work / "payload.tar.gz"
        files, links = make_payload(payload, tooling)
        manifest = {
            "format": 1, "packageFormat": 1, "version": "1.0.0",
            "revision": TARGET, "sourceRevision": TARGET,
            "platform": "android", "architecture": "arm64", "nodeMajor": 24, "nodeAbi": 137,
            "requiredRuntime": dict(platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137),
            "supportedFrom": [dict(installType="prebuilt", revision=SOURCE)],
            "database": dict(schemaFrom=0, schemaTo=0, migrations=[]),
            "package": dict(format=1, sha256=digest(payload), bytes=payload.stat().st_size,
                            files=files, symlinks=links),
            "nativeModules": ["better-sqlite3"],
            "optionalServices": {"preserve": True},
            "signer": {"keyId": KEY_ID},
            "releaseProvenance": dict(kind="production-managed-upgrade", keyId=KEY_ID,
                applicationRevision=TARGET, compiledAssetRevision=BUILD, toolingRevision=tooling,
                baseArchiveSha256=BASE_SHA),
            "storage": dict(requiredBytes=1536 * 1024**2, safetyMarginBytes=16 * 1024**2),
        }
        mf, sig = work / "manifest.json", work / "manifest.sig"
        mf.write_bytes(json_bytes(manifest))
        # The private key is read only by this process, directly from the vault.
        sign = """
          const c=require('node:crypto'),f=require('node:fs');
          f.writeFileSync(process.argv[1],c.sign(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3])),{flag:'wx',mode:0o600});
        """
        subprocess.run(["node", "-e", sign, str(sig), str(mf), str(key)], check=True)
        verify = """const c=require('node:crypto'),f=require('node:fs');
          process.exit(c.verify(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[3]),f.readFileSync(process.argv[2]))?0:1);"""
        subprocess.run(["node", "-e", verify, str(mf), str(sig),
                        str(VAULT / ("production-signing/" + KEY_ID + ".pem"))], check=True)
        envelope = work / "envelope.tar.gz"
        with envelope.open("xb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as gz:
            with tarfile.open(fileobj=gz, mode="w|") as tar:
                for path in (mf, sig, payload):
                    info = tarfile.TarInfo(path.name)
                    info.size, info.mode = path.stat().st_size, 0o600
                    with path.open("rb") as stream:
                        tar.addfile(info, stream)
        # Only a draft explicitly identified by its exact digest may be replaced.
        if result.exists():
            check(args.replace_task_output_sha256 and digest(result) == args.replace_task_output_sha256,
                  "Draft changed during packaging.")
        pending = out / (result.name + ".building")
        with envelope.open("rb") as src, pending.open("xb") as dst:
            shutil.copyfileobj(src, dst, 1024 * 1024)
        os.replace(pending, result)
        summary = {"archive": str(result.relative_to(ROOT)), "bytes": result.stat().st_size,
                   "sha256": digest(result), "manifestSha256": digest(mf),
                   "signatureSha256": digest(sig), "payloadBytes": payload.stat().st_size,
                   "expandedBytes": sum(x["size"] for x in files), "files": len(files),
                   "symlinks": len(links), "signerFingerprint": FINGERPRINT,
                   "applicationRevision": TARGET, "toolingRevision": tooling,
                   "compiledAssetRevision": BUILD}
        with result.with_suffix(result.suffix + ".manifest.json").open("w" if args.replace_task_output_sha256 else "x") as f:
            json.dump(summary, f, indent=2)
            f.write("\n")
        with result.with_suffix(result.suffix + ".sha256").open("w" if args.replace_task_output_sha256 else "x") as f:
            f.write(summary["sha256"] + "\n")
        print(json.dumps(summary, indent=2))

if __name__ == "__main__":
    main()
