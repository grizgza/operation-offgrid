#!/usr/bin/env python3
"""Build the signed layout maintenance upgrade from the verified Android envelope."""
import gzip
import hashlib
import importlib.util
import json
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("base", ROOT / "scripts/build-offgrid-managed-envelope.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
SOURCE = "14c660c6db171b9a2208a8df8a01fe3b390af7e6"
TARGET = "6e9598abd22ae98ac1abacb841fa558ff673015c"
ARCHIVE = ROOT / "dist/6b-final/offgrid-managed-3a9bd83-to-14c660c-v1.0.1.tar.gz"
ARCHIVE_SHA = "76fc2fa5b9bff91ff762c04425381725cd9a5a4691e5b45b229eb190fe23289e"
OUTPUT = ROOT / "dist/6b-final/offgrid-managed-14c660c-to-6e9598a-layout.tar.gz"


def verify(manifest, signature, public):
    code = """const c=require('node:crypto'),f=require('node:fs');
    process.exit(c.verify(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[3]),f.readFileSync(process.argv[2]))?0:1);"""
    subprocess.run(["node", "-e", code, str(manifest), str(signature), str(public)], check=True)


def main():
    import argparse
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--tooling-revision", required=True)
    p.add_argument("--sign", action="store_true", required=True)
    args = p.parse_args()
    tooling = base.git("rev-parse", args.tooling_revision + "^{commit}").decode().strip()
    base.check(tooling == args.tooling_revision and base.git("rev-parse", TARGET + "^{commit}").decode().strip() == TARGET,
               "Full committed identities required.")
    base.check(base.digest(ARCHIVE) == ARCHIVE_SHA and not OUTPUT.exists(), "Base mismatch or output exists.")
    base.check(shutil.disk_usage(ROOT).free >= 4 * 1024**3, "Insufficient packaging space.")
    key = base.vault_key()
    public = base.VAULT / ("production-signing/" + base.KEY_ID + ".pem")
    with tempfile.TemporaryDirectory(prefix="offgrid-layout-envelope-", dir="/private/tmp") as temp:
        work = Path(temp)
        with tarfile.open(ARCHIVE, "r|gz") as source:
            seen = set()
            for member in source:
                base.check(member.isfile() and member.name in {"manifest.json", "manifest.sig", "payload.tar.gz"}
                           and member.name not in seen, "Invalid envelope member.")
                seen.add(member.name)
                with source.extractfile(member) as src, (work / member.name).open("xb") as dst:
                    shutil.copyfileobj(src, dst)
            base.check(len(seen) == 3, "Incomplete envelope.")
        verify(work / "manifest.json", work / "manifest.sig", public)
        old = json.loads((work / "manifest.json").read_bytes())
        base.check(old["revision"] == SOURCE and old["signer"]["keyId"] == base.KEY_ID
                   and base.digest(work / "payload.tar.gz") == old["package"]["sha256"], "Base identity mismatch.")
        records = {r["path"]: r for r in old["package"]["files"]}
        symlinks = {r["path"]: r["target"] for r in old["package"]["symlinks"]}
        replacements = {"install/" + n: base.git("show", tooling + ":install/" + n) for n in base.TOOLS}
        for name in ("library.js", "library.css"):
            replacements["build/resources/native/emulatorjs/" + name] = base.git(
                "show", TARGET + ":admin/resources/native/emulatorjs/" + name)
        provenance = dict(applicationRevision=TARGET, compiledAssetRevision=SOURCE, toolingRevision=tooling,
                          androidDependencySourceRevision=SOURCE, androidDependencySourceSha256=ARCHIVE_SHA,
                          releaseDesignation="1.0.1-layout", toolSha256={
                              n: hashlib.sha256(replacements["install/" + n]).hexdigest() for n in base.TOOLS})
        replacements["release-build-provenance.json"] = base.json_bytes(provenance)
        files, links, seen = [], [], set()
        payload = work / "new-payload.tar.gz"
        with payload.open("xb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, compresslevel=6) as gz:
            with tarfile.open(fileobj=gz, mode="w|") as out, tarfile.open(work / "payload.tar.gz", "r|gz") as source:
                for member in source:
                    name = member.name.rstrip("/")
                    base.check(name and not name.startswith("/") and ".." not in PurePosixPath(name).parts
                               and name not in seen, "Unsafe or duplicate base member.")
                    seen.add(name)
                    if name == "SHA256SUMS":
                        continue
                    if member.isdir():
                        info = tarfile.TarInfo(name)
                        info.type, info.mode = tarfile.DIRTYPE, member.mode
                        out.addfile(info)
                    elif member.issym():
                        base.check(symlinks.get(name) == member.linkname, "Unexpected symlink.")
                        info = tarfile.TarInfo(name)
                        info.type, info.linkname = tarfile.SYMTYPE, member.linkname
                        out.addfile(info)
                        links.append(dict(path=name, target=member.linkname))
                    elif member.isfile():
                        base.check(name in records and records[name]["size"] == member.size, "Base file mismatch.")
                        with source.extractfile(member) as stream:
                            reader = base.HashReader(stream)
                            if name in replacements:
                                reader.read()
                                files.append(base.add_bytes(out, name, replacements.pop(name), member.mode))
                            elif name in {"release.json", "runtime-platform.json"}:
                                meta = json.loads(reader.read())
                                base.check(meta.get("gitRevision") == SOURCE, "Base metadata mismatch.")
                                meta.update(gitRevision=TARGET, sourceTreeDirty=False, releaseDesignation="1.0.1-layout")
                                files.append(base.add_bytes(out, name, base.json_bytes(meta), member.mode))
                            else:
                                info = tarfile.TarInfo(name)
                                info.size, info.mode = member.size, member.mode
                                out.addfile(info, reader)
                                files.append(dict(path=name, size=member.size, sha256=reader.hash.hexdigest()))
                            base.check(reader.hash.hexdigest() == records[name]["sha256"], "Base file checksum mismatch.")
                    else:
                        raise ValueError("Unsupported base member.")
                base.check(not replacements and len(links) == len(symlinks), "Incomplete base inventory.")
                sums = "".join(f"{r['sha256']}  {r['path']}\n" for r in sorted(files, key=lambda r: r["path"]))
                files.append(base.add_bytes(out, "SHA256SUMS", sums.encode()))
        manifest = dict(format=1, packageFormat=1, version="1.0.1", revision=TARGET, sourceRevision=TARGET,
            platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137,
            requiredRuntime=dict(platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137),
            supportedFrom=[dict(installType="prebuilt", revision=SOURCE)],
            database=dict(schemaFrom=0, schemaTo=0, migrations=[]),
            package=dict(format=1, sha256=base.digest(payload), bytes=payload.stat().st_size, files=files, symlinks=links),
            nativeModules=["better-sqlite3"], optionalServices=dict(preserve=True), signer=dict(keyId=base.KEY_ID),
            releaseProvenance=dict(kind="production-managed-upgrade", keyId=base.KEY_ID,
                applicationRevision=TARGET, compiledAssetRevision=SOURCE, toolingRevision=tooling, baseArchiveSha256=ARCHIVE_SHA),
            storage=dict(requiredBytes=1536 * 1024**2, safetyMarginBytes=16 * 1024**2))
        mf, sig = work / "new-manifest.json", work / "new-manifest.sig"
        mf.write_bytes(base.json_bytes(manifest))
        code = """const c=require('node:crypto'),f=require('node:fs');
        f.writeFileSync(process.argv[1],c.sign(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3])),{flag:'wx',mode:0o600});"""
        subprocess.run(["node", "-e", code, str(sig), str(mf), str(key)], check=True)
        verify(mf, sig, public)
        with OUTPUT.open("xb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, compresslevel=6) as gz:
            with tarfile.open(fileobj=gz, mode="w|") as out:
                for path, name in ((mf, "manifest.json"), (sig, "manifest.sig"), (payload, "payload.tar.gz")):
                    info = tarfile.TarInfo(name)
                    info.size, info.mode = path.stat().st_size, 0o600
                    with path.open("rb") as src:
                        out.addfile(info, src)
        summary = dict(archive=OUTPUT.name, bytes=OUTPUT.stat().st_size, sha256=base.digest(OUTPUT),
                       source=SOURCE, applicationRevision=TARGET, toolingRevision=tooling,
                       signerFingerprint=base.FINGERPRINT, files=len(files), symlinks=len(links),
                       manifestSha256=base.digest(mf), signatureSha256=base.digest(sig))
        with Path(str(OUTPUT) + ".manifest.json").open("x") as f:
            json.dump(summary, f, indent=2)
            f.write("\n")
        with Path(str(OUTPUT) + ".sha256").open("x") as f:
            f.write(summary["sha256"] + "\n")
        print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
