#!/usr/bin/env python3
"""Exercise a source-specific managed update in an isolated synthetic installation."""
import argparse
import gzip
import hashlib
import json
import shutil
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import uuid
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "install"))
import offgrid_unified as u
import offgrid_unified_update as d


class Reader:
    def __init__(self, stream):
        self.stream = stream
        self.hash = hashlib.sha256()

    def read(self, size=-1):
        data = self.stream.read(size)
        self.hash.update(data)
        return data


def sign(manifest, key, signature):
    subprocess.run(["node", "-e",
        "const c=require('node:crypto'),f=require('node:fs');"
        "f.writeFileSync(process.argv[3],c.sign(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2])),{flag:'wx',mode:384});",
        str(manifest), str(key), str(signature)], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("source-update", "source-key", "archive", "report"):
        parser.add_argument("--" + option, type=Path, required=True)
    for option in ("source-sha256", "archive-sha256", "revision", "version"):
        parser.add_argument("--" + option, required=True)
    args = parser.parse_args()
    assert u.digest(args.source_update) == args.source_sha256
    assert u.key_fingerprint(args.source_key) == u.FINGERPRINT
    assert u.digest(args.archive) == args.archive_sha256
    assert len(args.revision) == 40 and all(c in "0123456789abcdef" for c in args.revision)
    assert not args.report.exists()
    with tempfile.TemporaryDirectory(prefix="offgrid-source-qualification-", dir="/private/tmp") as temp:
        t = Path(temp)
        key, public = t / "private.pem", t / "public.pem"
        subprocess.run(["node", "-e",
            "const c=require('node:crypto'),f=require('node:fs'),k=c.generateKeyPairSync('ed25519');"
            "f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:384});"
            "f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}));",
            str(key), str(public)], check=True)
        fingerprint = u.key_fingerprint(public)
        source, scratch, source_payload = d.package.read_outer_package(args.source_update, args.source_key)
        try:
            source_revision = source["revision"]
            root = t / "installation"
            root.mkdir(mode=0o700)
            (root / "releases").mkdir()
            release = root / "releases" / source_revision
            d.package.verify_payload(source_payload, source, release, probe_native_modules=False)
            shutil.copytree(release / "supervisor", root / "supervisor")
            launcher, binding = t / "offgrid", t / "binding"
            shutil.copyfile(release / "install/offgrid-unified-launcher.sh", launcher)
            binding.write_text(str(root))
            (root / "current").symlink_to("releases/" + source_revision)
            (root / "config").mkdir()
            environment = root / "config/runtime.env"
            environment.write_text("export PORT='8080'\n")
            environment.chmod(0o600)
            (root / "data").mkdir()
            db = root / "data/nomad.db"
            with sqlite3.connect(db) as conn:
                conn.execute("CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT)")
                conn.execute("INSERT INTO accounts VALUES (1, 'fixture')")
            db_hash = u.digest(db)
            update = root / "update"
            (update / "trusted-keys").mkdir(parents=True, mode=0o700)
            (update / "release-auth").mkdir(mode=0o700)
            update.chmod(0o700)
            trusted = update / "trusted-keys" / (u.KEY_ID + ".pem")
            shutil.copyfile(public, trusted)
            auth = update / "release-auth" / source_revision
            mf, sig, payload = (Path(str(auth) + ext) for ext in (".json", ".sig", ".tar.gz"))
            mf.write_text(json.dumps(source))
            sign(mf, key, sig)
            shutil.copyfile(source_payload, payload)
            u.atomic_json(update / "runtime.json", dict(format=1, runtimeId=str(uuid.uuid4()),
                canonicalRoot=str(root), installType="prebuilt", revision=source_revision,
                platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137,
                schemaVersion=0, activePointer="current", signingFingerprint=fingerprint,
                keyFileSha256=u.digest(trusted)))
        finally:
            shutil.rmtree(scratch)
        ctx = d.context(root, launcher, binding, fingerprint)
        payload = t / "payload.tar.gz"
        files, links, seen = [], [], set()
        prefix = "offgrid-android-arm64-" + args.revision[:7] + "/"
        with tarfile.open(args.archive, "r|gz") as src, payload.open("xb") as raw, \
             gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, compresslevel=1) as gz, \
             tarfile.open(fileobj=gz, mode="w|") as out:
            for member in src:
                if member.name.rstrip("/") == prefix.rstrip("/"):
                    continue
                assert member.name.startswith(prefix)
                name = member.name[len(prefix):].rstrip("/")
                assert name and name not in seen and ".." not in Path(name).parts
                seen.add(name)
                item = tarfile.TarInfo(name)
                item.mode = member.mode
                if member.isdir():
                    item.type = tarfile.DIRTYPE
                    out.addfile(item)
                elif member.issym():
                    item.type, item.linkname = tarfile.SYMTYPE, member.linkname
                    out.addfile(item)
                    links.append(dict(path=name, target=member.linkname))
                elif member.isfile():
                    item.size = member.size
                    reader = Reader(src.extractfile(member))
                    out.addfile(item, reader)
                    files.append(dict(path=name, size=member.size, sha256=reader.hash.hexdigest()))
                else:
                    raise ValueError("Unsupported archive member")
        runtime = dict(platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137)
        manifest = dict(format=1, packageFormat=1, version=args.version, revision=args.revision,
            sourceRevision=args.revision, **runtime, requiredRuntime=runtime,
            supportedFrom=[dict(installType="prebuilt", revision=source_revision)],
            database=dict(schemaFrom=0, schemaTo=0, migrations=[]),
            package=dict(format=1, sha256=u.digest(payload), bytes=payload.stat().st_size,
                         files=files, symlinks=links),
            nativeModules=["better-sqlite3"], optionalServices={"preserve": True},
            signer=dict(keyId=u.KEY_ID),
            releaseProvenance=dict(kind="unified-production-update", keyId=u.KEY_ID),
            storage=dict(requiredBytes=2 * 1024**3, safetyMarginBytes=64 * 1024**2))
        mf, sig, envelope = t / "manifest.json", t / "manifest.sig", t / "update.tar.gz"
        mf.write_text(json.dumps(manifest))
        sign(mf, key, sig)
        with tarfile.open(envelope, "w:gz", compresslevel=1) as tar:
            for path in (mf, sig, payload):
                tar.add(path, arcname=path.name, recursive=False)
        state = d.prepare(ctx, envelope, u.digest(envelope), probe_native=False)
        with patch.object(d.checkpoint, "health_check"):
            d.activate(ctx, state["id"], "ACTIVATE " + state["id"],
                run_supervisor=lambda *a: None, verify_process=lambda *a: None)
        final = d.context(root, launcher, binding, fingerprint)
        assert final["descriptor"]["revision"] == args.revision
        assert u.digest(db) == db_hash
        result = dict(result="PASS", revision=args.revision, sourceRevision=source_revision,
            androidPayloadSha256=args.archive_sha256, files=len(files), symlinks=len(links),
            databasePreserved=True, limitation="Synthetic installation, ephemeral signing key, mocked services and native probes")
        args.report.parent.mkdir(parents=True, exist_ok=True)
        with args.report.open("x") as report:
            json.dump(result, report, indent=2)
            report.write("\n")
        print(json.dumps(result))


if __name__ == "__main__":
    main()
