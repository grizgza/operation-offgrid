#!/usr/bin/env python3
"""Build the separate, exact-source recovery package using verified Android dependencies."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "a35452f499538117374483e21d0d40764a9324a6"
DEPENDENCY_PACKAGE = ROOT / "dist/6b5b1/offgrid-android-arm64-39032f8.tar.gz"
DEPENDENCY_SHA = "f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde"
LOCK_SHA = "6df391280d681f454372ba33a72c2d62336677ad9b6e1ae63b9dc13ce33175dd"

def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def run(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true", help="create a new package in dist/6d-recovery")
    args = parser.parse_args()
    if not args.build:
        parser.error("pass --build to create the separate recovery package")
    out = ROOT / "dist/6d-recovery"
    name = "offgrid-android-arm64-a35452f.tar.gz"
    if (out / name).exists() or (out / (name + ".sha256")).exists():
        raise SystemExit("Recovery output already exists; refusing to overwrite it.")
    if shutil.disk_usage(ROOT).free < 4 * 1024**3:
        raise SystemExit("At least 4 GiB of temporary build space is required.")
    if digest(DEPENDENCY_PACKAGE) != DEPENDENCY_SHA:
        raise SystemExit("Android dependency source checksum mismatch.")
    validate = runpy.run_path(str(ROOT / "scripts/test-android-production-archive.py"))["validate_archive"]
    validate(str(DEPENDENCY_PACKAGE))
    node_version = subprocess.check_output(["node", "-p", "process.versions.node"], text=True).strip()
    if node_version.split(".")[0] != "24":
        raise SystemExit("Use an isolated Node 24 PATH for this build.")
    env = dict(os.environ, COPYFILE_DISABLE="1")
    with tempfile.TemporaryDirectory(prefix="offgrid-6d-recovery-", dir="/private/tmp") as tmp:
        work = Path(tmp)
        src = work / "source"
        src.mkdir()
        archive = subprocess.Popen(["git", "-C", str(ROOT), "archive", SOURCE, "admin"], stdout=subprocess.PIPE)
        try:
            run(["tar", "-xf", "-", "-C", str(src)], stdin=archive.stdout, env=env)
        finally:
            archive.stdout.close()
        if archive.wait():
            raise SystemExit("Could not export the pinned source revision.")
        if digest(src / "admin/package-lock.json") != LOCK_SHA:
            raise SystemExit("Source lockfile does not match the verified Android dependency tree.")
        (src / "admin/node_modules").symlink_to(ROOT / "admin/node_modules", target_is_directory=True)
        run(["npm", "run", "build"], cwd=src / "admin", env=env)
        payload = work / "payload"
        payload.mkdir()
        run(["tar", "-xzf", str(DEPENDENCY_PACKAGE), "-C", str(payload)], env=env)
        roots = list(payload.iterdir())
        if len(roots) != 1 or not roots[0].is_dir():
            raise SystemExit("Unexpected Android package layout.")
        package = roots[0]
        if digest(package / "package-lock.json") != LOCK_SHA:
            raise SystemExit("Packaged dependency lockfile mismatch.")
        shutil.rmtree(package / "build")
        shutil.copytree(src / "admin/build", package / "build", symlinks=True)
        for path in (package / "build").rglob("*.map"):
            path.unlink()
        if (package / "build/tests").exists():
            shutil.rmtree(package / "build/tests")
        metadata = json.loads((package / "release.json").read_text())
        metadata["gitRevision"] = SOURCE
        metadata["sourceTreeDirty"] = False
        (package / "release.json").write_text(json.dumps(metadata, indent=2) + "\n")
        platform = json.loads((package / "runtime-platform.json").read_text())
        platform.update(gitRevision=SOURCE, sourceTreeDirty=False,
                        contents="production dependencies; recovery source build with verified Android dependency tree")
        (package / "runtime-platform.json").write_text(json.dumps(platform, indent=2) + "\n")
        provenance = {
            "applicationRevision": SOURCE, "buildNode": node_version,
            "dependencySourceRevision": "39032f83a24bffdc21ccaec3dfd79b0011860a84",
            "dependencySourceSha256": DEPENDENCY_SHA, "packageLockSha256": LOCK_SHA,
            "installerSourceRevision": "39032f83a24bffdc21ccaec3dfd79b0011860a84",
            "purpose": "Fresh isolated recovery of the a35452f backup; no production upgrade",
            "physicalStartupVerified": False,
        }
        (package / "recovery-build-provenance.json").write_text(json.dumps(provenance, indent=2) + "\n")
        files = []
        for dirname in ("build", "node_modules", "supervisor", "install"):
            for base, _, names in os.walk(package / dirname, followlinks=False):
                for filename in names:
                    path = Path(base) / filename
                    if not path.is_symlink() and path.is_file():
                        files.append(path)
        files += [package / n for n in ("package.json", "package-lock.json", "runtime-platform.json",
                   "release.json", "native-modules.txt", "INSTALL.txt", "DEPENDENCIES.txt",
                   "recovery-build-provenance.json")]
        with (package / "SHA256SUMS").open("w") as f:
            for path in sorted(files):
                f.write(f"{digest(path)}  {path.relative_to(package).as_posix()}\n")
        result = work / name
        run(["tar", "-czf", str(result), "-C", str(payload), package.name], env=env)
        summary = validate(str(result))
        if summary["gitRevision"] != SOURCE:
            raise SystemExit("Built archive revision failed validation.")
        checksum = digest(result)
        out.mkdir(parents=True, exist_ok=True)
        # Exclusive creation prevents overwriting an existing recovery deliverable.
        with result.open("rb") as source, (out / name).open("xb") as target:
            shutil.copyfileobj(source, target, 1024 * 1024)
        with (out / (name + ".sha256")).open("x") as sidecar:
            sidecar.write(checksum + "\n")
        print(json.dumps({"archive": str(out / name), "bytes": (out / name).stat().st_size,
                          "sha256": checksum, "validation": summary}, indent=2))

if __name__ == "__main__":
    main()
