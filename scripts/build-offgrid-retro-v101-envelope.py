#!/usr/bin/env python3
"""Build a production-signed v1.0.1 envelope from a verified Android envelope and a local application build.

The Android native dependency tree is reused from the authenticated Android package.
No private key is copied out of the encrypted production vault.
"""
import argparse
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("base_builder", ROOT / "scripts/build-offgrid-managed-envelope.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
SOURCE = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
TARGET = "14c660c6db171b9a2208a8df8a01fe3b390af7e6"
ARCHIVE = ROOT / "dist/6b-final/offgrid-managed-39032f8-to-3a9bd83.tar.gz"
ARCHIVE_SHA = "075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c"
OUTPUT = ROOT / "dist/6b-final/offgrid-managed-3a9bd83-to-14c660c-v1.0.1.tar.gz"

def verify_signature(manifest, signature, public):
    code = """const c=require('node:crypto'),f=require('node:fs');
    process.exit(c.verify(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[3]),f.readFileSync(process.argv[2]))?0:1);"""
    subprocess.run(["node", "-e", code, str(manifest), str(signature), str(public)], check=True)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", type=Path, required=True)
    parser.add_argument("--tooling-revision", required=True)
    parser.add_argument("--sign", action="store_true", required=True)
    args = parser.parse_args()
    tooling = base.git("rev-parse", args.tooling_revision + "^{commit}").decode().strip()
    base.check(tooling == args.tooling_revision and base.git("rev-parse", TARGET + "^{commit}").decode().strip() == TARGET,
               "Full committed identities required")
    base.check(base.digest(ARCHIVE) == ARCHIVE_SHA and not OUTPUT.exists(), "Base mismatch or output already exists")
    base.check(args.build.is_dir() and not args.build.is_symlink(), "A verified compiled build directory is required")
    base.check(shutil.disk_usage(ROOT).free >= 4 * 1024**3, "Insufficient packaging space")
    key = base.vault_key()
    public = base.VAULT / ("production-signing/" + base.KEY_ID + ".pem")
    with tempfile.TemporaryDirectory(prefix="offgrid-v101-envelope-", dir="/private/tmp") as temp:
        work = Path(temp)
        with tarfile.open(ARCHIVE, "r|gz") as source:
            seen = set()
            for item in source:
                base.check(item.isfile() and item.name in {"manifest.json", "manifest.sig", "payload.tar.gz"}
                           and item.name not in seen, "Invalid base envelope")
                seen.add(item.name)
                with source.extractfile(item) as src, (work / item.name).open("xb") as dst:
                    shutil.copyfileobj(src, dst, 1024 * 1024)
            base.check(len(seen) == 3, "Incomplete base envelope")
        verify_signature(work / "manifest.json", work / "manifest.sig", public)
        old = json.loads((work / "manifest.json").read_bytes())
        base.check(old["revision"] == SOURCE and old["signer"]["keyId"] == base.KEY_ID
                   and base.digest(work / "payload.tar.gz") == old["package"]["sha256"], "Base identity mismatch")
        records = {r["path"]: r for r in old["package"]["files"]}
        symlinks = {r["path"]: r["target"] for r in old["package"]["symlinks"]}
        replacements = {"install/" + n: base.git("show", tooling + ":install/" + n) for n in base.TOOLS}
        provenance = dict(applicationRevision=TARGET, compiledAssetRevision=TARGET, toolingRevision=tooling,
                          androidDependencySourceRevision=SOURCE, androidDependencySourceSha256=ARCHIVE_SHA,
                          releaseDesignation="1.0.1", toolSha256={n: hashlib.sha256(replacements["install/" + n]).hexdigest() for n in base.TOOLS})
        replacements["release-build-provenance.json"] = base.json_bytes(provenance)
        files, links, seen = [], [], set()
        payload = work / "new-payload.tar.gz"
        with payload.open("xb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, compresslevel=6) as gz:
            with tarfile.open(fileobj=gz, mode="w|") as out:
                with tarfile.open(work / "payload.tar.gz", "r|gz") as source:
                    for member in source:
                        name = member.name.rstrip("/")
                        base.check(name and not name.startswith("/") and ".." not in PurePosixPath(name).parts
                                   and name not in seen, "Unsafe or duplicate base member")
                        seen.add(name)
                        if name == "SHA256SUMS" or name == "build" or name.startswith("build/"):
                            continue
                        if member.isdir():
                            info = tarfile.TarInfo(name)
                            info.type, info.mode = tarfile.DIRTYPE, member.mode
                            out.addfile(info)
                        elif member.issym():
                            base.check(symlinks.get(name) == member.linkname, "Base symlink mismatch")
                            info = tarfile.TarInfo(name)
                            info.type, info.linkname = tarfile.SYMTYPE, member.linkname
                            out.addfile(info)
                            links.append(dict(path=name, target=member.linkname))
                        elif member.isfile():
                            base.check(name in records and records[name]["size"] == member.size, "Base file mismatch")
                            with source.extractfile(member) as stream:
                                reader = base.HashReader(stream)
                                data = None
                                if name in replacements:
                                    reader.read()
                                    data = replacements.pop(name)
                                elif name in {"release.json", "runtime-platform.json"}:
                                    meta = json.loads(reader.read())
                                    base.check(meta.get("gitRevision") == SOURCE, "Base metadata mismatch")
                                    meta.update(gitRevision=TARGET, sourceTreeDirty=False, releaseDesignation="1.0.1")
                                    data = base.json_bytes(meta)
                                if data is not None:
                                    files.append(base.add_bytes(out, name, data, member.mode))
                                else:
                                    info = tarfile.TarInfo(name)
                                    info.size, info.mode = member.size, member.mode
                                    out.addfile(info, reader)
                                    files.append(dict(path=name, size=member.size, sha256=reader.hash.hexdigest()))
                                base.check(reader.hash.hexdigest() == records[name]["sha256"], "Base file checksum mismatch")
                        else:
                            raise ValueError("Unsupported base member")
                base.check(not replacements and len(links) == len(symlinks), "Incomplete base inventory")
                for path in sorted(args.build.rglob("*")):
                    base.check(not path.is_symlink(), "Build contains a symlink")
                    if not path.is_file():
                        continue
                    name = "build/" + path.relative_to(args.build).as_posix()
                    info = tarfile.TarInfo(name)
                    info.size, info.mode = path.stat().st_size, path.stat().st_mode & 0o777
                    with path.open("rb") as stream:
                        reader = base.HashReader(stream)
                        out.addfile(info, reader)
                    files.append(dict(path=name, size=info.size, sha256=reader.hash.hexdigest()))
                sums = "".join(f"{r['sha256']}  {r['path']}\n" for r in sorted(files, key=lambda r:r["path"]))
                files.append(base.add_bytes(out, "SHA256SUMS", sums.encode()))
        manifest = dict(format=1, packageFormat=1, version="1.0.1", revision=TARGET, sourceRevision=TARGET,
            platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137,
            requiredRuntime=dict(platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137),
            supportedFrom=[dict(installType="prebuilt", revision=SOURCE)],
            database=dict(schemaFrom=0, schemaTo=0, migrations=[]),
            package=dict(format=1, sha256=base.digest(payload), bytes=payload.stat().st_size, files=files, symlinks=links),
            nativeModules=["better-sqlite3"], optionalServices=dict(preserve=True), signer=dict(keyId=base.KEY_ID),
            releaseProvenance=dict(kind="production-managed-upgrade", keyId=base.KEY_ID,
                applicationRevision=TARGET, compiledAssetRevision=TARGET, toolingRevision=tooling, baseArchiveSha256=ARCHIVE_SHA),
            storage=dict(requiredBytes=1536 * 1024**2, safetyMarginBytes=16 * 1024**2))
        mf, sig = work / "new-manifest.json", work / "new-manifest.sig"
        mf.write_bytes(base.json_bytes(manifest))
        code = """const c=require('node:crypto'),f=require('node:fs');
        f.writeFileSync(process.argv[1],c.sign(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3])),{flag:'wx',mode:0o600});"""
        subprocess.run(["node", "-e", code, str(sig), str(mf), str(key)], check=True)
        verify_signature(mf, sig, public)
        envelope = work / "envelope.tar.gz"
        with envelope.open("xb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as gz:
            with tarfile.open(fileobj=gz, mode="w|") as out:
                for path, name in ((mf, "manifest.json"), (sig, "manifest.sig"), (payload, "payload.tar.gz")):
                    info = tarfile.TarInfo(name)
                    info.size, info.mode = path.stat().st_size, 0o600
                    with path.open("rb") as stream:
                        out.addfile(info, stream)
        with OUTPUT.open("xb") as dst, envelope.open("rb") as src:
            shutil.copyfileobj(src, dst, 1024 * 1024)
        summary = dict(archive=OUTPUT.name, bytes=OUTPUT.stat().st_size, sha256=base.digest(OUTPUT),
                       payloadBytes=payload.stat().st_size, expandedBytes=sum(f["size"] for f in files),
                       files=len(files), symlinks=len(links), signerFingerprint=base.FINGERPRINT,
                       applicationRevision=TARGET, toolingRevision=tooling, sourceRevision=SOURCE,
                       manifestSha256=base.digest(mf), signatureSha256=base.digest(sig))
        with Path(str(OUTPUT) + ".manifest.json").open("x") as f:
            json.dump(summary, f, indent=2)
            f.write("\n")
        with Path(str(OUTPUT) + ".sha256").open("x") as f:
            f.write(summary["sha256"] + "\n")
        print(json.dumps(summary, indent=2))

if __name__ == "__main__":
    main()
