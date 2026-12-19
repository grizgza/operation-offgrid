#!/usr/bin/env python3
"""Build a signed, non-activating update rehearsal package from one Termux release."""
from __future__ import annotations
import argparse, hashlib, json, os, pathlib, re, subprocess, tarfile, tempfile

def digest(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--release", required=True, type=pathlib.Path)
    p.add_argument("--runtime", required=True, type=pathlib.Path)
    p.add_argument("--revision", required=True)
    p.add_argument("--build-id", required=True, help="Unique isolated rehearsal build identity.")
    p.add_argument("--purpose", default="isolated-android-update-test",
                   help="Purpose recorded in the signed test build metadata.")
    p.add_argument("--out", required=True, type=pathlib.Path)
    p.add_argument("--private-key", required=True, type=pathlib.Path)
    p.add_argument("--public-key", required=True, type=pathlib.Path)
    a = p.parse_args()
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{2,79}", a.revision):
        raise SystemExit("Release revision must be a safe single-component identifier.")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{2,79}", a.build_id):
        raise SystemExit("Build ID must be a safe single-component identifier.")
    release, root = a.release.resolve(strict=True), a.runtime.resolve(strict=True)
    metadata = json.loads((release / "release.json").read_text())
    descriptor = json.loads((root / "offgrid-runtime.json").read_text())
    if descriptor.get("productionTargetingDisabled") is not True or descriptor.get("canonicalRoot") != str(root):
        raise SystemExit("Refusing to package for a runtime without the isolated-test marker.")
    db = pathlib.Path(descriptor["databasePath"])
    db = (db if db.is_absolute() else root / db).resolve(strict=True)
    if not db.is_file() or not db.is_relative_to(root):
        raise SystemExit("Refusing ambiguous or out-of-root database path.")
    native_modules = ["better-sqlite3"]
    files: list[dict] = []
    links: list[dict] = []
    entries: list[pathlib.Path] = []
    for current, dirs, names in os.walk(release, followlinks=False):
        base = pathlib.Path(current)
        dirs[:] = sorted(d for d in dirs if not (base / d).is_symlink())
        entries.extend(base / n for n in names)
        entries.extend(base / d for d in dirs if (base / d).is_symlink())
    entries.sort(key=lambda x: x.relative_to(release).as_posix())
    a.out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="offgrid-6b3a-package-") as td:
        tmp = pathlib.Path(td)
        payload = tmp / "payload.tar.gz"
        build_metadata = tmp / "offgrid-build.json"
        build_metadata.write_text(json.dumps({
            "buildId": a.build_id,
            "releaseRevision": a.revision,
            "sourceRevision": str(metadata.get("gitRevision", "unknown")),
            "purpose": a.purpose,
        }, sort_keys=True, separators=(",", ":")) + "\n")
        with tarfile.open(payload, "w:gz", compresslevel=6) as tar:
            for path in entries:
                rel = path.relative_to(release).as_posix()
                resolved = path.resolve(strict=True)
                if not resolved.is_relative_to(release):
                    raise SystemExit(f"Release symlink escapes source: {rel}")
                tar.add(path, arcname=rel, recursive=False)
                if path.is_symlink():
                    links.append({"path": rel, "target": os.readlink(path)})
                elif path.is_file():
                    files.append({"path": rel, "size": path.stat().st_size, "sha256": digest(path)})
                else:
                    raise SystemExit(f"Unsupported release entry: {rel}")
            if "offgrid-build.json" in {x["path"] for x in files} or "offgrid-build.json" in {x["path"] for x in links}:
                raise SystemExit("Source release already contains the reserved rehearsal metadata path.")
            tar.add(build_metadata, arcname="offgrid-build.json", recursive=False)
            files.append({"path": "offgrid-build.json", "size": build_metadata.stat().st_size,
                          "sha256": digest(build_metadata)})
        manifest = {
            "format": 1, "version": str(metadata.get("version") or metadata.get("packageVersion") or "unknown"), "revision": a.revision,
            "sourceRevision": str(metadata.get("gitRevision", "unknown")),
            "platform": "android", "architecture": "arm64", "nodeMajor": 24, "nodeAbi": 137,
            "packageFormat": 1, "requiredRuntime": {"platform": "android", "architecture": "arm64", "nodeMajor": 24, "nodeAbi": 137},
            "supportedFrom": [{"installType": "prebuilt", "revision": descriptor["revision"]}],
            "database": {"schemaFrom": int(descriptor["schemaVersion"]), "schemaTo": int(descriptor["schemaVersion"]), "migrations": []},
            "package": {"format": 1, "sha256": digest(payload), "bytes": payload.stat().st_size, "files": files, "symlinks": links},
            "storage": {"requiredBytes": payload.stat().st_size + db.stat().st_size + 2_000_000_000, "safetyMarginBytes": 16 * 1024 * 1024},
            "nativeModules": native_modules, "optionalServices": {"preserve": True},
            "releaseProvenance": {"kind": "isolated-6b3a-test-signature", "keyId": descriptor["runtimeId"]},
        }
        manifest_path, signature = tmp / "manifest.json", tmp / "manifest.sig"
        manifest_path.write_text(json.dumps(manifest, sort_keys=True, separators=(",", ":")) + "\n")
        if not a.private_key.exists():
            a.private_key.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            keygen = "const c=require('node:crypto'),f=require('node:fs');const k=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}),{mode:0o600});"
            subprocess.run(["node", "-e", keygen, str(a.private_key), str(a.public_key)], check=True)
        signer = "const c=require('node:crypto'),f=require('node:fs');f.writeFileSync(process.argv[1],c.sign(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3])));"
        subprocess.run(["node", "-e", signer, str(signature), str(manifest_path), str(a.private_key)], check=True)
        with tarfile.open(a.out, "w:gz", compresslevel=6) as out:
            for path, name in ((manifest_path, "manifest.json"), (signature, "manifest.sig"), (payload, "payload.tar.gz")):
                out.add(path, arcname=name, recursive=False)
    print(f"Signed isolated update package: {a.out} ({a.out.stat().st_size} bytes)")
    print(f"Payload regular files: {len(files)}; safe internal symlinks: {len(links)}")
    print(f"Source revision: {manifest['sourceRevision']}; target runtime revision: {descriptor['revision']}")

if __name__ == "__main__":
    main()
