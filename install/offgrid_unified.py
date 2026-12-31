#!/usr/bin/env python3
"""Authenticated enrollment primitives for the unified OFFGRID runtime.

Enrollment is deliberately separate from activation. Callers must authenticate
this tool (signed installer or signed Companion) before invoking it.
"""
from __future__ import annotations
import argparse
import contextlib
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import uuid

FINGERPRINT = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
KEY_ID = "offgrid-prod-43ea1c72102a1b0de058af0b"
LEGACY_REV = "5fe86739853ca0a05781116825dccee11c7712ed"
LEGACY_BUNDLE_SHA = "f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c"
LEGACY_LAUNCHER = "20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339"
UNIFIED_LAUNCHER = "27c36f17e11607018ab5305474696bfcb96ff2e459bb01a9bc47c57867abc3e9"


class Rejected(Exception):
    pass


def require(condition, message):
    if not condition:
        raise Rejected(message)


def digest(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def safe_name(name):
    parts = PurePosixPath(name).parts
    require(parts and not name.startswith("/") and all(p not in (".", "..", "") for p in parts)
            and "/".join(parts) == name, "unsafe archive path")
    return name


def sync_dir(path):
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def atomic_json(path, value):
    fd, tmp = tempfile.mkstemp(prefix=".write-", dir=path.parent)
    try:
        with os.fdopen(fd, "w") as stream:
            json.dump(value, stream, sort_keys=True)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp, path)
        sync_dir(path.parent)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def private_dir(path):
    require(path.is_absolute() and path.resolve(strict=True) == path, "aliased directory")
    s = path.lstat()
    require(stat.S_ISDIR(s.st_mode) and s.st_uid == os.geteuid() and not s.st_mode & 0o077,
            "unsafe private directory")


def regular(path, parent):
    require(path.is_relative_to(parent) and path.resolve(strict=True) == path, "aliased file")
    s = path.lstat()
    require(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid() and not s.st_mode & 0o022,
            "unsafe file")
    return s


def verify_signature(public, manifest, signature, fingerprint):
    code = """const c=require('node:crypto'),f=require('node:fs');
    const [p,m,s,fp]=process.argv.slice(1),k=c.createPublicKey(f.readFileSync(p));
    const h=c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex');
    if(k.asymmetricKeyType!=='ed25519'||h!==fp||!c.verify(null,f.readFileSync(m),k,f.readFileSync(s)))process.exit(1);"""
    result = subprocess.run(["node", "-e", code, str(public), str(manifest), str(signature), fingerprint],
                            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    require(result.returncode == 0, "distribution signature or pinned key rejected")


def key_fingerprint(public):
    code = """const c=require('node:crypto'),f=require('node:fs');
    const k=c.createPublicKey(f.readFileSync(process.argv[1]));
    if(k.asymmetricKeyType!=='ed25519')process.exit(1);
    process.stdout.write(c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex'));"""
    result = subprocess.run(["node", "-e", code, str(public)], capture_output=True, text=True)
    require(result.returncode == 0, "invalid signing key")
    return result.stdout


@contextlib.contextmanager
def authenticated_distribution(bundle, fingerprint=FINGERPRINT, expected_sha=None):
    """Verify signed distribution before reading its payload as an inventory."""
    if bundle.is_dir():
        require(expected_sha is None, "directory cannot satisfy archive pin")
        for name in ("public-key.pem", "distribution.json", "distribution.sig", "offgrid-android-arm64.tar.gz"):
            regular(bundle / name, bundle)
        verify_signature(bundle / "public-key.pem", bundle / "distribution.json",
                         bundle / "distribution.sig", fingerprint)
        manifest = json.loads((bundle / "distribution.json").read_bytes())
        require(manifest.get("format") == 1 and manifest.get("platform") == "android"
                and manifest.get("architecture") == "arm64" and manifest.get("nodeAbi") == 137
                and re.fullmatch(r"[a-f0-9]{40}", manifest.get("revision", "")), "unsupported distribution")
        require(manifest.get("files", {}).get("offgrid-android-arm64.tar.gz") ==
                digest(bundle / "offgrid-android-arm64.tar.gz"), "signed payload checksum mismatch")
        yield bundle, manifest
        return
    if expected_sha:
        require(digest(bundle) == expected_sha, "source distribution checksum mismatch")
    with tempfile.TemporaryDirectory(prefix="offgrid-trust-") as temp:
        work = Path(temp)
        wanted = {"distribution.json", "distribution.sig", "public-key.pem", "offgrid-android-arm64.tar.gz"}
        seen, root = set(), None
        with tarfile.open(bundle, "r|gz") as tar:
            for member in tar:
                name = member.name.rstrip("/")
                parts = safe_name(name).split("/")
                if root is None:
                    root = parts[0]
                require(parts[0] == root and len(parts) == 2 and member.isfile(), "invalid distribution member")
                name = parts[1]
                require(name not in seen, "duplicate distribution member")
                seen.add(name)
                if name in wanted:
                    limit = 512 * 1024**2 if name.endswith(".tar.gz") else 1024**2
                    require(member.size <= limit, "distribution member too large")
                    with tar.extractfile(member) as src, (work / name).open("xb") as dst:
                        shutil.copyfileobj(src, dst, 1024**2)
        require(wanted <= seen, "incomplete signed distribution")
        verify_signature(work / "public-key.pem", work / "distribution.json", work / "distribution.sig", fingerprint)
        manifest = json.loads((work / "distribution.json").read_bytes())
        require(manifest.get("format") == 1 and manifest.get("platform") == "android"
                and manifest.get("architecture") == "arm64" and manifest.get("nodeAbi") == 137
                and re.fullmatch(r"[a-f0-9]{40}", manifest.get("revision", "")), "unsupported distribution")
        require(manifest.get("files", {}).get("offgrid-android-arm64.tar.gz") ==
                digest(work / "offgrid-android-arm64.tar.gz"), "signed payload checksum mismatch")
        yield work, manifest


def verify_release(payload, release, flat=False):
    """Compare every signed archive file and link with the installed immutable release."""
    require(release.resolve(strict=True) == release and release.is_dir(), "aliased release")
    seen, archive_root = set(), None
    with tarfile.open(payload, "r|gz") as tar:
        for member in tar:
            parts = safe_name(member.name.rstrip("/")).split("/")
            if archive_root is None:
                archive_root = parts[0]
            if not flat:
                require(parts[0] == archive_root, "multiple payload roots")
            if not flat and len(parts) == 1:
                require(member.isdir(), "invalid payload root")
                continue
            name = "/".join(parts if flat else parts[1:])
            require(name not in seen, "duplicate release member")
            seen.add(name)
            path = release / name
            if member.isdir():
                require(path.resolve(strict=True) == path and path.is_dir(), "release directory mismatch")
            elif member.issym():
                require(path.is_symlink() and os.readlink(path) == member.linkname, "release link mismatch")
                require(path.parent.resolve(strict=True) == path.parent, "aliased link parent")
                require(path.resolve(strict=True).is_relative_to(release), "escaping release link")
            elif member.isfile():
                s = regular(path, release)
                require(s.st_size == member.size, "release file size mismatch")
                h = hashlib.sha256()
                with tar.extractfile(member) as src:
                    for chunk in iter(lambda: src.read(1024 * 1024), b""):
                        h.update(chunk)
                require(h.hexdigest() == digest(path), "release file content mismatch")
            else:
                raise Rejected("unsupported release member")
    actual = set()
    for base, dirs, files in os.walk(release, followlinks=False):
        for name in dirs + files:
            actual.add((Path(base) / name).relative_to(release).as_posix())
    require(actual == seen, "unexpected or missing release entries")


def inspect(root, bundle, launcher, binding, *, fingerprint=FINGERPRINT,
            source_revision=LEGACY_REV, bundle_sha=LEGACY_BUNDLE_SHA, launcher_sha=LEGACY_LAUNCHER):
    """Read-only source qualification. Pins are supplied by trusted callers, never CLI input."""
    private_dir(root)
    regular(launcher, launcher.parent)
    regular(binding, binding.parent)
    require(digest(launcher) == launcher_sha and binding.read_text().strip() == str(root),
            "launcher binding mismatch")
    pointer = root / "current"
    require(pointer.is_symlink() and pointer.resolve(strict=True) == root / "releases" / source_revision,
            "source pointer mismatch")
    release = root / "releases" / source_revision
    with authenticated_distribution(bundle, fingerprint, bundle_sha) as (work, manifest):
        require(manifest["revision"] == source_revision, "source revision mismatch")
        require(manifest["files"].get("offgrid-command.sh") == launcher_sha, "signed launcher mismatch")
        verify_release(work / "offgrid-android-arm64.tar.gz", release)
        supervisor_names = {"termux_core.sh", "termux_watchdog.sh", "termux_boot.sh",
                            "start_termux.sh", "stop_termux.sh", "nomad_termux.sh"}
        require(set(p.name for p in (root / "supervisor").iterdir()) == supervisor_names,
                "missing or unexpected supervisor")
        for path in (root / "supervisor").iterdir():
            regular(path, root)
            require(digest(path) == digest(release / "supervisor" / path.name), "supervisor mismatch")
        for name in ("config/runtime.env", "data/nomad.db"):
            regular(root / name, root)
        return dict(revision=source_revision, signer=KEY_ID, schemaVersion=database_schema(root / "data/nomad.db"))


def bundle_identity(bundle):
    return digest(bundle / "distribution.json" if bundle.is_dir() else bundle)


def database_schema(db):
    import sqlite3
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True) as conn:
        require(conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok", "database integrity failed")
        return conn.execute("PRAGMA user_version").fetchone()[0]


@contextlib.contextmanager
def enrollment_lock(root):
    lock = root / ".unified-enrollment.lock"
    fd = os.open(lock, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        s = os.fstat(fd)
        require(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid() and not s.st_mode & 0o077
                and s.st_nlink == 1, "unsafe enrollment lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(fd)


def enroll(root, bundle, launcher, binding, *, interrupt=None, **pins):
    """Journal enrollment; never overwrite an existing identity or alter application data."""
    facts = inspect(root, bundle, launcher, binding, **pins)
    fingerprint = pins.get("fingerprint", FINGERPRINT)
    with enrollment_lock(root):
        journal = root / ".unified-enrollment.json"
        target = root / "update"
        if journal.exists():
            regular(journal, root)
            state = json.loads(journal.read_bytes())
            require(state.get("format") == 1 and state.get("revision") == facts["revision"]
                    and state.get("bundleSha256") == bundle_identity(bundle), "conflicting enrollment journal")
            uuid.UUID(state["runtimeId"])
        else:
            require(not target.exists() and not target.is_symlink(), "unrecognized existing update metadata")
            state = dict(format=1, runtimeId=str(uuid.uuid4()), revision=facts["revision"],
                         bundleSha256=bundle_identity(bundle), phase="planned")
            atomic_json(journal, state)
        if interrupt == "planned":
            raise Rejected("simulated interruption")
        # Staging is private and bound to the journal identity. A complete directory
        # is published atomically; unknown partial staging requires owner inspection.
        stage = root / (".unified-stage-" + state["runtimeId"])
        def validate_metadata(directory):
            private_dir(directory)
            private_dir(directory / "trusted-keys")
            private_dir(directory / "release-auth")
            regular(directory / "runtime.json", directory)
            descriptor = json.loads((directory / "runtime.json").read_bytes())
            require(descriptor.get("runtimeId") == state["runtimeId"]
                    and descriptor.get("canonicalRoot") == str(root)
                    and descriptor.get("revision") == facts["revision"], "conflicting runtime descriptor")
            key = directory / "trusted-keys" / (KEY_ID + ".pem")
            regular(key, directory)
            require(key_fingerprint(key) == fingerprint
                    and digest(key) == descriptor.get("keyFileSha256"),
                    "trusted key changed")
            require(descriptor.get("signingFingerprint") == fingerprint, "trusted fingerprint mismatch")
            auth = directory / "release-auth"
            mf, sig = auth / (facts["revision"] + ".json"), auth / (facts["revision"] + ".sig")
            regular(mf, directory)
            regular(sig, directory)
            verify_signature(key, mf, sig, fingerprint)
            require(json.loads(mf.read_bytes()).get("revision") == facts["revision"], "release authorization mismatch")
            payload = auth / (facts["revision"] + ".tar.gz")
            regular(payload, directory)
            signed = json.loads(mf.read_bytes())
            require(digest(payload) == signed["files"]["offgrid-android-arm64.tar.gz"],
                    "retained source payload mismatch")
            require(set(p.name for p in auth.iterdir()) == {mf.name, sig.name, payload.name}
                    and set(p.name for p in directory.iterdir()) == {"runtime.json", "trusted-keys", "release-auth"}
                    and set(p.name for p in key.parent.iterdir()) == {key.name}, "unexpected enrollment metadata")
        if not target.exists() and not target.is_symlink() and stage.exists():
            try:
                validate_metadata(stage)
            except (Rejected, OSError, ValueError, KeyError):
                # Retain incomplete task-owned staging for audit. Never remove it.
                private_dir(stage)
                allowed = {"runtime.json", "trusted-keys", "release-auth"}
                require(set(p.name for p in stage.iterdir()) <= allowed, "unknown enrollment staging")
                for base, dirs, files in os.walk(stage, followlinks=False):
                    for name in dirs + files:
                        require(not (Path(base) / name).is_symlink(), "unsafe enrollment staging")
                retained = root / (".unified-enrollment-recovery-" + str(uuid.uuid4()))
                state["retainedIncompleteStage"] = retained.name
                atomic_json(journal, state)
                os.rename(stage, retained)
                sync_dir(root)
        if target.exists() or target.is_symlink():
            validate_metadata(target)
        elif stage.exists() or stage.is_symlink():
            validate_metadata(stage)
            os.rename(stage, target)
            sync_dir(root)
        else:
            with authenticated_distribution(bundle, fingerprint, pins.get("bundle_sha", LEGACY_BUNDLE_SHA)) as (work, _):
                stage.mkdir(mode=0o700)
                (stage / "trusted-keys").mkdir(mode=0o700)
                auth = stage / "release-auth"
                auth.mkdir(mode=0o700)
                for source, suffix in (("distribution.json", ".json"), ("distribution.sig", ".sig")):
                    destination = auth / (facts["revision"] + suffix)
                    shutil.copyfile(work / source, destination)
                    destination.chmod(0o600)
                shutil.copyfile(work / "offgrid-android-arm64.tar.gz", auth / (facts["revision"] + ".tar.gz"))
                (auth / (facts["revision"] + ".tar.gz")).chmod(0o600)
                key = stage / "trusted-keys" / (KEY_ID + ".pem")
                shutil.copyfile(work / "public-key.pem", key)
                key.chmod(0o600)
                descriptor = dict(format=1, runtimeId=state["runtimeId"], canonicalRoot=str(root),
                                  installType="prebuilt", revision=facts["revision"], platform="android",
                                  architecture="arm64", nodeMajor=24, nodeAbi=137,
                                  schemaVersion=facts["schemaVersion"], activePointer="current",
                                  signingFingerprint=fingerprint, keyFileSha256=digest(key))
                atomic_json(stage / "runtime.json", descriptor)
                sync_dir(stage / "trusted-keys")
                sync_dir(auth)
                sync_dir(stage)
            state["phase"] = "staged"
            atomic_json(journal, state)
            if interrupt == "staged":
                raise Rejected("simulated interruption")
            os.rename(stage, target)
            sync_dir(root)
        state["phase"] = "complete"
        atomic_json(journal, state)
        return dict(runtimeId=state["runtimeId"], phase="complete")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("preflight", "enroll", "enroll-fresh"))
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--confirm", default="")
    args = parser.parse_args()
    home = Path.home()
    require(os.environ.get("PREFIX") == "/data/data/com.termux/files/usr"
            and home == Path("/data/data/com.termux/files/home"), "Termux required")
    launcher = Path(os.environ["PREFIX"]) / "bin/offgrid"
    binding = home / ".offgrid-command-root"
    root = home / "offgrid-prebuilt"
    if args.action == "enroll-fresh":
        regular(binding, home)
        root = Path(binding.read_text().strip())
        require(root.parent == home and root.name not in {"nomad", "nomad-m2b", "nomad-src"},
                "unsupported fresh root")
        with authenticated_distribution(args.bundle) as (_, manifest):
            version = manifest.get("version", "")
            require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version)
                    and tuple(map(int, version.split("."))) >= (1, 0, 5),
                    "unified distribution required")
            revision = manifest["revision"]
        require(args.confirm == "ENROLL OFFGRID", "explicit enrollment confirmation required")
        result = enroll(root, args.bundle, launcher, binding, source_revision=revision,
                        bundle_sha=None, launcher_sha=UNIFIED_LAUNCHER)
        print(json.dumps(result))
        return
    if args.action == "preflight":
        result = inspect(root, args.bundle, launcher, binding)
    else:
        require(args.confirm == "ENROLL OFFGRID", "explicit enrollment confirmation required")
        result = enroll(root, args.bundle, launcher, binding)
    print(json.dumps(result))


if __name__ == "__main__":
    try:
        main()
    except (Rejected, OSError, ValueError, tarfile.TarError) as exc:
        print("OFFGRID enrollment rejected: " + str(exc), file=sys.stderr)
        sys.exit(1)
