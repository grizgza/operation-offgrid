#!/usr/bin/env python3
"""Sign a separately identified Android fresh installer using the existing vault key.

The input is a locally built Android archive, never a managed-update envelope.
The signed distribution manifest binds the complete installer and its scripts.
"""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
OLD_REV = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
KEY_ID = "offgrid-prod-43ea1c72102a1b0de058af0b"
FINGERPRINT = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
REQUIRED = {
    "build/resources/backup/" + n for n in (
        "backup-engine.mjs", "service-state-adapters.mjs",
        "backup-workspace.mjs", "backup-workspace-worker.mjs")
} | {"build/resources/update/" + n for n in (
    "browser_update_runner.py", "issue_browser_authorization.py", "termux_runtime_paths.py",
    "production_runtime_adapter.py", "offgrid_production_trust_adapter.py", "offgrid_update_prototype.py")}


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def require_resources(archive):
    found = set()
    root = None
    with tarfile.open(archive, "r|gz") as tar:
        for m in tar:
            parts = m.name.split("/", 1)
            if len(parts) != 2:
                continue
            if root is None:
                root = parts[0]
            if parts[0] != root:
                raise ValueError("Multiple archive roots")
            name = parts[1]
            if name in REQUIRED:
                if not m.isfile() or m.size == 0 or name in found:
                    raise ValueError("Invalid maintenance resource: " + name)
                found.add(name)
    if found != REQUIRED:
        raise ValueError("Missing maintenance resources: " + ", ".join(sorted(REQUIRED - found)))


def git_file(revision, name):
    return subprocess.check_output(["git", "-C", str(ROOT), "show", revision + ":" + name])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--version", default="1.0.2")
    parser.add_argument("--installer-protocol", type=int, default=1)
    parser.add_argument("--minimum-companion", default="1.0.16")
    parser.add_argument("--sign", action="store_true", required=True)
    parser.add_argument("--unified", action="store_true", help="Use unified installer and launcher")
    args = parser.parse_args()
    import re
    component = r"(?:0|[1-9][0-9]{0,4})"
    version_pattern = rf"{component}[.]{component}[.]{component}"
    if not re.fullmatch(version_pattern, args.version):
        parser.error("version must be a numeric semantic version")
    if args.installer_protocol != 1 or not re.fullmatch(version_pattern, args.minimum_companion):
        parser.error("supported installer protocol and numeric minimum Companion version required")
    version = args.version
    if args.unified and tuple(map(int, version.split("."))) < (1, 0, 5):
        parser.error("unified packages require version 1.0.5 or later")
    name_root = "offgrid-v" + version + "-android-arm64"
    revision = subprocess.check_output(["git", "-C", str(ROOT), "rev-parse", args.revision + "^{commit}"], text=True).strip()
    if revision != args.revision or digest(args.archive) != args.sha256:
        raise SystemExit("Immutable revision and independently recorded archive checksum required")
    if args.output.exists():
        raise SystemExit("Refusing to overwrite output")
    validate = runpy.run_path(str(ROOT / "scripts/test-android-production-archive.py"))["validate_archive"]
    identity = validate(str(args.archive))
    if identity["gitRevision"] != revision or identity["applicationVersion"] != version:
        raise SystemExit("Android archive revision or version mismatch")
    require_resources(args.archive)
    inspect = runpy.run_path(str(ROOT / "scripts/check-offgrid-release-content.py"))["inspect_payload"]
    with args.archive.open("rb") as stream:
        _, findings = inspect(stream)
    if findings:
        raise SystemExit("Production payload failed release-content inspection")
    signing = runpy.run_path(str(ROOT / "scripts/build-offgrid-managed-envelope.py"))
    key = signing["vault_key"]()  # verifies mounted encrypted vault and pinned key
    vault = signing["vault_location"]()
    public = vault / ("production-signing/" + KEY_ID + ".pem")
    with tempfile.TemporaryDirectory(prefix="offgrid-fresh-manifest-") as tmp:
        work = Path(tmp)
        for name in ("install_offgrid_termux.sh", "install_prebuilt_termux.sh", "offgrid-command.sh", "install.sh"):
            source_name = ("install/public/install-unified.sh" if name == "install.sh" else
                           "install/offgrid-unified-launcher.sh" if name == "offgrid-command.sh" else
                           "install/public/" + name) if args.unified else "install/public/" + name
            data = git_file(revision, source_name)
            if name == "install.sh" or (name == "offgrid-command.sh" and not args.unified):
                if OLD_REV.encode() not in data:
                    raise SystemExit("Unexpected installer revision template")
                data = data.replace(OLD_REV.encode(), revision.encode()).replace(b"1.0.0", version.encode())
            (work / name).write_bytes(data)
        (work / "prebuilt_install_lib.sh").write_bytes(git_file(revision, "install/prebuilt_install_lib.sh"))
        (work / "public-key.pem").write_bytes(public.read_bytes())
        payload_name = "offgrid-android-arm64.tar.gz"
        (work / (payload_name + ".sha256")).write_text(args.sha256 + "\n")
        names = [payload_name, payload_name + ".sha256", "install.sh", "offgrid-command.sh",
                 "install_offgrid_termux.sh", "install_prebuilt_termux.sh", "prebuilt_install_lib.sh", "public-key.pem"]
        files = {n: digest(work / n) for n in names if n != payload_name}
        files[payload_name] = args.sha256
        manifest = dict(format=1, version=version, revision=revision, platform="android",
                        architecture="arm64", nodeMajor=24, nodeAbi=137, signer=KEY_ID,
                        installerProtocol=args.installer_protocol, minimumCompanionVersion=args.minimum_companion,
                        releaseChannel="stable",
                        sourceArchiveSha256=args.sha256, files=files)
        (work / "distribution.json").write_text(json.dumps(manifest, sort_keys=True, separators=(",", ":")) + "\n")
        subprocess.run(["node", "-e",
            "const c=require('node:crypto'),f=require('node:fs');const [s,m,k]=process.argv.slice(1);"
            "f.writeFileSync(s,c.sign(null,f.readFileSync(m),f.readFileSync(k)),{flag:'wx',mode:384})",
            str(work / "distribution.sig"), str(work / "distribution.json"), str(key)], check=True)
        subprocess.run(["node", "-e",
            "const c=require('node:crypto'),f=require('node:fs');const [m,s,k]=process.argv.slice(1);"
            "if(!c.verify(null,f.readFileSync(m),f.readFileSync(k),f.readFileSync(s)))process.exit(1)",
            str(work / "distribution.json"), str(work / "distribution.sig"), str(work / "public-key.pem")], check=True)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with args.output.open("xb") as raw, tarfile.open(fileobj=raw, mode="w:gz", compresslevel=1) as tar:
            for name in [*names, "distribution.json", "distribution.sig"]:
                path = args.archive if name == payload_name else work / name
                info = tarfile.TarInfo(name_root + "/" + name)
                info.size = path.stat().st_size
                info.mode = 0o755 if name.endswith(".sh") else 0o644
                with path.open("rb") as stream:
                    tar.addfile(info, stream)
    print(json.dumps(dict(archive=args.output.name, bytes=args.output.stat().st_size,
                          sha256=digest(args.output), revision=revision, signerSpkiSha256=FINGERPRINT), indent=2))


if __name__ == "__main__":
    main()
