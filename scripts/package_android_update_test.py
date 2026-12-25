#!/usr/bin/env python3
"""Build a signed, non-activating update rehearsal package from one Termux release."""
from __future__ import annotations
import argparse, hashlib, io, json, os, pathlib, re, subprocess, tarfile, tempfile

def digest(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

class HashingReader:
    """Hash bytes as tar.addfile consumes them, without rewinding gzip."""
    def __init__(self, source):
        self.source = source
        self.hash = hashlib.sha256()

    def read(self, size=-1):
        data = self.source.read(size)
        self.hash.update(data)
        return data

def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--release", required=True, type=pathlib.Path)
    p.add_argument("--overlay-build", type=pathlib.Path,
                   help="Safely replace the base release build/ tree from a verified build-only tar.gz without copying node_modules.")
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
        dirs[:] = sorted(d for d in dirs if not (base / d).is_symlink() and not (a.overlay_build and base == release and d == 'build'))
        names = [n for n in names if not (base == release and n in {'offgrid-build.json', 'update-manifest.json'}) and
                 not (a.overlay_build and base == release and n == 'release.json')]
        entries.extend(base / n for n in names)
        entries.extend(base / d for d in dirs if (base / d).is_symlink())
    entries.sort(key=lambda x: x.relative_to(release).as_posix())
    a.out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="offgrid-6b3a-package-") as td:
        tmp = pathlib.Path(td)
        payload = tmp / "payload.tar.gz"
        build_metadata = tmp / "offgrid-build.json"
        release_metadata = tmp / "release.json"
        overlay_members: list[tarfile.TarInfo] = []
        for reserved in ("offgrid-build.json", "update-manifest.json"):
            reserved_path = release / reserved
            if reserved_path.is_symlink():
                raise SystemExit(f"Source release has an unsafe symlink at reserved updater metadata path: {reserved}")
        if a.overlay_build:
            overlay_path = a.overlay_build.resolve(strict=True)
            seen: set[str] = set()
            with tarfile.open(overlay_path, "r:gz") as overlay:
                for member in overlay.getmembers():
                    rel = pathlib.PurePosixPath(member.name)
                    if rel.is_absolute() or not rel.parts or rel.parts[0] != "build" or any(part in ("", ".", "..") for part in rel.parts):
                        raise SystemExit(f"Unsafe overlay build path: {member.name}")
                    if member.name in seen:
                        raise SystemExit(f"Duplicate overlay build path: {member.name}")
                    if not (member.isfile() or member.isdir()):
                        raise SystemExit(f"Unsupported overlay build entry: {member.name}")
                    if member.isfile() and overlay.extractfile(member) is None:
                        raise SystemExit(f"Unreadable overlay build file: {member.name}")
                    seen.add(member.name)
                    overlay_members.append(member)
            if "build/bin/server.js" not in seen or "build/resources/update/browser_update_runner.py" not in seen:
                raise SystemExit("Overlay build is incomplete or lacks update resources.")
        metadata_copy = dict(metadata)
        if a.overlay_build:
            metadata_copy["gitRevision"] = a.revision
            metadata_copy["sourceTreeDirty"] = False
            metadata = metadata_copy
            release_metadata.write_text(json.dumps(metadata_copy, sort_keys=True, separators=(",", ":")) + "\n")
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
            if a.overlay_build:
                tar.add(release_metadata, arcname="release.json", recursive=False)
                files.append({"path": "release.json", "size": release_metadata.stat().st_size,
                              "sha256": digest(release_metadata)})
                with tarfile.open(a.overlay_build, "r:gz") as overlay:
                    for member in overlay_members:
                        if member.isdir():
                            tar.addfile(member)
                            continue
                        source = overlay.extractfile(member)
                        if source is None:
                            raise SystemExit(f"Unreadable overlay build file: {member.name}")
                        with source:
                            content = HashingReader(source)
                            tar.addfile(member, content)
                        files.append({"path": member.name, "size": member.size, "sha256": content.hash.hexdigest()})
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
            # Bind the isolated rehearsal package to the explicitly marked
            # runtime's actual layout. Legacy source installations must not be
            # mislabeled as prebuilt; the updater validates this exact pair.
            "supportedFrom": [{"installType": descriptor["installType"], "revision": descriptor["revision"]}],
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
    if a.overlay_build:
        print(f"Build overlay: {a.overlay_build.resolve(strict=True)} ({len(overlay_members)} validated entries; base dependencies reused)")
    print(f"Source revision: {manifest['sourceRevision']}; target runtime revision: {descriptor['revision']}")

if __name__ == "__main__":
    main()
