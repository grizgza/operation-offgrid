#!/usr/bin/env python3
"""Build a separate final Android distribution using the verified Android dependency tree."""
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
BASE = ROOT / "dist/6b5b1/offgrid-android-arm64-39032f8.tar.gz"
BASE_SHA = "f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde"
LOCK_SHA = "6df391280d681f454372ba33a72c2d62336677ad9b6e1ae63b9dc13ce33175dd"
BASE_REV = "39032f83a24bffdc21ccaec3dfd79b0011860a84"
SUPERVISOR = ("termux_core.sh", "nomad_termux.sh", "start_termux.sh", "stop_termux.sh",
              "termux_boot.sh", "termux_watchdog.sh")
INSTALL = ("ANDROID_INSTALL.txt", "install_prebuilt_termux.sh", "prebuilt_install_lib.sh",
           "install_offgrid_termux.sh", *SUPERVISOR, "offgrid_production_trust_adapter.py",
           "offgrid_update_prototype.py", "offgrid_termux_migration_driver.py")

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def run(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", required=True, help="full committed Git revision")
    parser.add_argument("--build", action="store_true")
    parser.add_argument("--unified", action="store_true", help="Include unified enrollment and stable launcher")
    parser.add_argument("--base-archive", type=Path, default=BASE,
                        help="Verified Android dependency archive (checksum is always enforced)")
    parser.add_argument("--node-modules", type=Path, default=ROOT / "admin/node_modules",
                        help="Existing host build dependencies")
    parser.add_argument("--release-version", help="Optional application version for a new distribution")
    parser.add_argument("--output-directory", type=Path, default=ROOT / "dist/8-final")
    args = parser.parse_args()
    if args.release_version:
        import re
        if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", args.release_version):
            parser.error("release version must be a numeric semantic version")
    if not args.build:
        parser.error("--build is required")
    revision = subprocess.check_output(["git", "-C", str(ROOT), "rev-parse", args.revision + "^{commit}"], text=True).strip()
    if revision != args.revision:
        parser.error("provide the full immutable commit ID")
    name = "offgrid-android-arm64-" + revision[:7] + ".tar.gz"
    out = args.output_directory.resolve()
    if (out / name).exists() or (out / (name + ".sha256")).exists():
        raise SystemExit("Refusing to overwrite a release artifact.")
    if shutil.disk_usage(ROOT).free < 10 * 1024**3:
        raise SystemExit("At least 10 GiB of free build space is required.")
    node = subprocess.check_output(["node", "-p", "process.versions.node"], text=True).strip()
    if node.split(".")[0] != "24":
        raise SystemExit("Use the isolated Node 24 toolchain.")
    base = args.base_archive.resolve()
    modules = args.node_modules.resolve()
    if not modules.is_dir():
        raise SystemExit("Host build dependencies are unavailable.")
    if digest(base) != BASE_SHA:
        raise SystemExit("Verified Android dependency archive checksum mismatch.")
    validate = runpy.run_path(str(ROOT / "scripts/test-android-production-archive.py"))["validate_archive"]
    validate(str(base))
    env = dict(os.environ, COPYFILE_DISABLE="1")
    with tempfile.TemporaryDirectory(prefix="offgrid-final-", dir="/private/tmp") as tmp:
        work = Path(tmp)
        src = work / "source"
        src.mkdir()
        install_files = (*INSTALL, "offgrid_unified.py", "offgrid_unified_update.py",
                         "offgrid_release_migrations.py", "offgrid-unified-launcher.sh") if args.unified else INSTALL
        export = subprocess.Popen(["git", "-C", str(ROOT), "archive", revision, "admin", "LICENSE", *("install/" + f for f in install_files)], stdout=subprocess.PIPE)
        try:
            run(["tar", "-xf", "-", "-C", str(src)], stdin=export.stdout, env=env)
        finally:
            export.stdout.close()
        if export.wait():
            raise SystemExit("Source export failed.")
        if digest(src / "admin/package-lock.json") != LOCK_SHA:
            raise SystemExit("Dependency lock differs from the verified Android tree.")
        # A matching lock alone is insufficient if the root package declaration changed.
        base_pkg = json.loads(subprocess.check_output(["git", "-C", str(ROOT), "show", BASE_REV + ":admin/package.json"], text=True))
        new_pkg = json.loads((src / "admin/package.json").read_text())
        for key in ("dependencies", "optionalDependencies", "engines"):
            if base_pkg.get(key) != new_pkg.get(key):
                raise SystemExit("Dependency declarations differ: " + key)
        (src / "admin/node_modules").symlink_to(modules, target_is_directory=True)
        run(["npm", "run", "build"], cwd=src / "admin", env=env)
        run(["node", str(ROOT / "scripts/verify-production-resources.mjs"), str(src / "admin/build")], env=env)
        payload = work / "payload"
        payload.mkdir()
        run(["tar", "-xzf", str(base), "-C", str(payload)], env=env)
        roots = list(payload.iterdir())
        if len(roots) != 1 or not roots[0].is_dir():
            raise SystemExit("Unexpected dependency archive layout.")
        package = roots[0].rename(payload / name.removesuffix(".tar.gz"))
        if digest(package / "package-lock.json") != LOCK_SHA:
            raise SystemExit("Packaged dependency lock mismatch.")
        # SSH2 ships upstream test keys. Its test suite is not a runtime dependency.
        # Remove only this subtree from the newly extracted production staging copy.
        ssh_tests = package / "node_modules/ssh2/test"
        if ssh_tests.is_symlink():
            raise SystemExit("Unexpected SSH2 test directory link")
        if ssh_tests.exists():
            shutil.rmtree(ssh_tests)
        # All removals here are confined to the newly created temporary extraction.
        shutil.rmtree(package / "build")
        shutil.copytree(src / "admin/build", package / "build", symlinks=True)
        for path in (package / "build").rglob("*.map"):
            path.unlink()
        if (package / "build/tests").exists():
            shutil.rmtree(package / "build/tests")
        for filename in install_files:
            shutil.copy2(src / "install" / filename, package / "install" / filename)
        for filename in SUPERVISOR:
            shutil.copy2(src / "install" / filename, package / "supervisor" / filename)
        shutil.copy2(src / "install/ANDROID_INSTALL.txt", package / "INSTALL.txt")
        for filename in ("release.json", "runtime-platform.json"):
            path = package / filename
            data = json.loads(path.read_text())
            data.update(gitRevision=revision, sourceTreeDirty=False)
            if filename == "release.json" and args.release_version:
                data["applicationVersion"] = args.release_version
            path.write_text(json.dumps(data, indent=2) + "\n")
        shutil.copy2(src / "LICENSE", package / "LICENSE")
        (package / "NOTICE").write_text(
            "Operation OFFGRID is derived from Project N.O.M.A.D., originally authored and maintained "
            "by Crosstalk Solutions LLC. This independent project is not affiliated with or endorsed "
            "by the upstream maintainers. Third-party components retain their respective licenses.\n")
        inventory = []
        for path in (package / "node_modules").rglob("package.json"):
            if path.is_symlink() or not path.is_file():
                continue
            try:
                meta = json.loads(path.read_text())
                if isinstance(meta.get("name"), str) and isinstance(meta.get("version"), str):
                    inventory.append({"name": meta["name"], "version": meta["version"],
                                      "license": meta.get("license"), "path": path.parent.relative_to(package).as_posix()})
            except (ValueError, UnicodeError):
                continue
        (package / "THIRD-PARTY-INVENTORY.json").write_text(json.dumps(inventory, indent=2) + "\n")
        provenance = {
            "applicationRevision": revision, "buildNode": node,
            "androidDependencySourceRevision": BASE_REV, "androidDependencySourceSha256": BASE_SHA,
            "packageLockSha256": LOCK_SHA, "productionSigned": False,
            "physicalStartupVerified": False, "migrationTargetUnchanged": BASE_REV,
            "releaseDesignation": args.release_version,
        }
        (package / "release-build-provenance.json").write_text(json.dumps(provenance, indent=2) + "\n")
        files = []
        for directory in ("build", "node_modules", "supervisor", "install"):
            for base, _, names in os.walk(package / directory, followlinks=False):
                for filename in names:
                    path = Path(base) / filename
                    if not path.is_symlink() and path.is_file():
                        files.append(path)
        files += [package / n for n in ("package.json", "package-lock.json", "runtime-platform.json",
                  "release.json", "native-modules.txt", "INSTALL.txt", "DEPENDENCIES.txt",
                  "release-build-provenance.json", "LICENSE", "NOTICE", "THIRD-PARTY-INVENTORY.json")]
        with (package / "SHA256SUMS").open("w") as stream:
            for path in sorted(files):
                stream.write(f"{digest(path)}  {path.relative_to(package).as_posix()}\n")
        result = work / name
        run(["tar", "-czf", str(result), "-C", str(payload), package.name], env=env)
        summary = validate(str(result))
        if summary["gitRevision"] != revision:
            raise SystemExit("Release identity validation failed.")
        checksum = digest(result)
        out.mkdir(parents=True, exist_ok=True)
        with result.open("rb") as source, (out / name).open("xb") as target:
            shutil.copyfileobj(source, target, 1024 * 1024)
        with (out / (name + ".sha256")).open("x") as sidecar:
            sidecar.write(checksum + "\n")
        with (out / (name + ".manifest.json")).open("x") as manifest:
            json.dump({**summary, "sha256": checksum, "provenance": provenance}, manifest, indent=2)
            manifest.write("\n")
        print(json.dumps({**summary, "sha256": checksum, "archive": str(out / name)}, indent=2))

if __name__ == "__main__":
    main()
