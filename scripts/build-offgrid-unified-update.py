#!/usr/bin/env python3
"""Build a source-specific signed unified update from a verified Android archive.

Run only after isolated qualification. Never activates an installation.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import runpy
import shutil
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SIGNING = ROOT / "scripts/build-offgrid-managed-envelope.py"


def sha(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


class HashReader:
    def __init__(self, stream):
        self.stream, self.hash = stream, hashlib.sha256()

    def read(self, size=-1):
        data = self.stream.read(size)
        self.hash.update(data)
        return data


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--archive", type=Path, required=True)
    p.add_argument("--sha256", required=True)
    p.add_argument("--revision", required=True)
    p.add_argument("--version", required=True)
    p.add_argument("--from-revision", action="append", required=True)
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("--qualification", type=Path, required=True,
                   help="Reviewed JSON report binding qualification to this source revision")
    p.add_argument("--source-qualification", type=Path, action="append", default=[],
                   help="Per-source PASS report including recoveryVerified for multi-source packages")
    p.add_argument("--migration-plans", type=Path,
                   help="Reviewed JSON migration plans keyed by exact source revision")
    p.add_argument("--sign", action="store_true", required=True)
    a = p.parse_args()
    valid_rev = lambda s: re.fullmatch(r"[a-f0-9]{40}", s) is not None
    if not valid_rev(a.revision) or not all(map(valid_rev, a.from_revision)):
        p.error("full revisions required")
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", a.version) or tuple(map(int, a.version.split("."))) < (1, 0, 5):
        p.error("new unified version required")
    if len(set(a.from_revision)) != len(a.from_revision) or a.revision in a.from_revision:
        p.error("source revisions must be unique and differ from the target")
    qualification = json.loads(a.qualification.read_text())
    if (qualification.get("revision") != a.revision or qualification.get("result") != "PASS"
            or qualification.get("androidPayloadSha256") != a.sha256):
        p.error("passing revision-bound isolated qualification required")
    plans = json.loads(a.migration_plans.read_text()) if a.migration_plans else None
    if len(a.from_revision) > 1 or plans is not None:
        reports = [json.loads(path.read_text()) for path in a.source_qualification]
        qualified = [r.get("sourceRevision") for r in reports if r.get("result") == "PASS"
                     and r.get("revision") == a.revision and r.get("androidPayloadSha256") == a.sha256
                     and r.get("databasePreserved") is True and r.get("recoveryVerified") is True
                     and r.get("supportedFrom") == sorted(a.from_revision)]
        if len(qualified) != len(a.from_revision) or set(qualified) != set(a.from_revision):
            p.error("every source needs a matching recovery-qualified report")
        # Older installed drivers reject multi-source manifests during recovery.
        # A new target alone cannot repair an interrupted update on an old source.
        for source in a.from_revision:
            driver = subprocess.check_output(["git", "-C", str(ROOT), "show",
                                              source + ":install/offgrid_unified_update.py"])
            if b"MULTI_SOURCE_RECOVERY_VERSION = 1" not in driver:
                p.error("source lacks multi-source recovery; use a source-specific bridge: " + source)
        if plans is not None:
            plan_hash = hashlib.sha256(json.dumps(plans, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
            if any(r.get("migrationPlansSha256") != plan_hash for r in reports):
                p.error("migration plans differ from qualified plans")
            for source in a.from_revision:
                engine = subprocess.check_output(["git", "-C", str(ROOT), "show",
                                                  source + ":install/offgrid_release_migrations.py"])
                if b"MIGRATION_ENGINE_VERSION = 1" not in engine:
                    p.error("source lacks migration engine; use a bridge: " + source)
    if a.output.exists() or sha(a.archive) != a.sha256:
        p.error("output exists or archive checksum differs")
    validate = runpy.run_path(str(ROOT / "scripts/test-android-production-archive.py"))["validate_archive"]
    identity = validate(str(a.archive))
    if identity["gitRevision"] != a.revision or identity["applicationVersion"] != a.version:
        p.error("archive revision or version differs")
    inspect = runpy.run_path(str(ROOT / "scripts/check-offgrid-release-content.py"))["inspect_payload"]
    with a.archive.open("rb") as stream:
        _, findings = inspect(stream)
    if findings:
        p.error("production payload failed release-content inspection")
    signing = runpy.run_path(str(SIGNING))
    key = signing["vault_key"]()
    public = signing["vault_location"]() / ("production-signing/" + signing["KEY_ID"] + ".pem")
    with tempfile.TemporaryDirectory(prefix="offgrid-unified-package-") as tmp:
        work = Path(tmp)
        payload = work / "payload.tar.gz"
        files, links, seen = [], [], set()
        prefix = "offgrid-android-arm64-" + a.revision[:7] + "/"
        with tarfile.open(a.archive, "r|gz") as source, payload.open("xb") as raw, \
             gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as gz, tarfile.open(fileobj=gz, mode="w|") as out:
            for member in source:
                if member.name.rstrip("/") == prefix.rstrip("/") and member.isdir():
                    continue
                if not member.name.startswith(prefix):
                    raise ValueError("Unexpected archive root")
                name = member.name[len(prefix):].rstrip("/")
                if not name or str(PurePosixPath(name)) != name or ".." in PurePosixPath(name).parts or name in seen:
                    raise ValueError("Unsafe archive member")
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
                    reader = HashReader(source.extractfile(member))
                    out.addfile(item, reader)
                    files.append(dict(path=name, size=member.size, sha256=reader.hash.hexdigest()))
                else:
                    raise ValueError("Unsupported archive member")
        if not any(f["path"] == "install/offgrid-unified-launcher.sh" for f in files):
            raise ValueError("Unified launcher missing")
        runtime = dict(platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137)
        manifest = dict(format=1, packageFormat=1, version=a.version, revision=a.revision,
            sourceRevision=a.revision, **runtime, requiredRuntime=runtime,
            supportedFrom=[dict(installType="prebuilt", revision=r) for r in sorted(set(a.from_revision))],
            database=dict(schemaFrom=0, schemaTo=0, migrations=[]),
            package=dict(format=1, sha256=sha(payload), bytes=payload.stat().st_size, files=files, symlinks=links),
            nativeModules=["better-sqlite3"], optionalServices={"preserve": True},
            signer=dict(keyId=signing["KEY_ID"]),
            releaseProvenance=dict(kind="unified-production-update", keyId=signing["KEY_ID"],
                                   applicationRevision=a.revision, baseArchiveSha256=a.sha256),
            storage=dict(requiredBytes=max(2 * 1024**3, sum(f["size"] for f in files) * 2
                                           + payload.stat().st_size * 3 + 256 * 1024**2),
                         safetyMarginBytes=64 * 1024**2))
        if plans is not None:
            sys.path.insert(0, str(ROOT / "install"))
            import offgrid_release_migrations as migration
            if not isinstance(plans, dict) or set(plans) != set(a.from_revision):
                p.error("migration plans must cover exactly the sources")
            targets = set()
            for source, plan in plans.items():
                migration.plan_for(dict(manifest, migrationPlans=plans), source, plan["database"]["schemaFrom"])
                targets.add(plan["database"]["schemaTo"])
            if len(targets) != 1:
                p.error("all sources must reach the same target schema")
            target = targets.pop()
            manifest["database"] = dict(schemaFrom=target, schemaTo=target, migrations=[])
            manifest["migrationPlans"] = plans
        mf, sig = work / "manifest.json", work / "manifest.sig"
        mf.write_text(json.dumps(manifest, sort_keys=True, separators=(",", ":")) + "\n")
        subprocess.run(["node", "-e",
            "const c=require('node:crypto'),f=require('node:fs');"
            "f.writeFileSync(process.argv[1],c.sign(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3])),{flag:'wx',mode:384})",
            str(sig), str(mf), str(key)], check=True)
        subprocess.run(["node", "-e",
            "const c=require('node:crypto'),f=require('node:fs');"
            "process.exit(c.verify(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3]))?0:1)",
            str(mf), str(public), str(sig)], check=True)
        a.output.parent.mkdir(parents=True, exist_ok=True)
        with a.output.open("xb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as gz, tarfile.open(fileobj=gz, mode="w|") as out:
            for path in (mf, sig, payload):
                member = tarfile.TarInfo(path.name)
                member.size, member.mode = path.stat().st_size, 0o600
                with path.open("rb") as stream:
                    out.addfile(member, stream)
    print(json.dumps(dict(archive=a.output.name, bytes=a.output.stat().st_size, sha256=sha(a.output),
                          revision=a.revision, signerFingerprint=signing["FINGERPRINT"]), indent=2))


if __name__ == "__main__":
    main()
