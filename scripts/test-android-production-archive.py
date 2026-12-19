#!/usr/bin/env python3
"""Validate an Android Termux package and exercise archive/ELF safety guards."""
import hashlib
import io
import json
import os
import posixpath
import sys
import tarfile
import unittest


def safe_member(name):
    return bool(name) and not name.startswith("/") and all(
        part not in ("", ".", "..") for part in name.split("/")[:-1]
    ) and ".." not in name.split("/")


def elf_is_android_arm64(data):
    return (
        len(data) >= 20
        and data[:4] == b"\x7fELF"
        and data[4] == 2
        and data[5] == 1
        and int.from_bytes(data[18:20], "little") == 183
    )


def safe_link_target(root, member_name, link_name, is_symlink):
    if link_name.startswith("/"):
        return False
    base = posixpath.dirname(member_name) if is_symlink else ""
    resolved = posixpath.normpath(posixpath.join(base, link_name))
    return resolved == root or resolved.startswith(root + "/")


def is_private_or_test_fixture(name):
    parts = name.split("/")
    filename = parts[-1].lower()
    if filename.startswith(".env") and filename != ".env.example":
        return True
    test_directory = any(part in ("test", "tests", "fixtures") for part in parts[:-1])
    return test_directory and filename.endswith((".pem", ".key", ".p12", ".pfx"))


REQUIRED_PACKAGE_FILES = (
    "runtime-platform.json", "release.json", "package.json", "SHA256SUMS", "native-modules.txt",
    "DEPENDENCIES.txt", "INSTALL.txt", "supervisor/termux_core.sh", "supervisor/nomad_termux.sh",
    "install/install_prebuilt_termux.sh", "install/prebuilt_install_lib.sh",
    "install/install_offgrid_termux.sh", "install/ANDROID_INSTALL.txt",
)


def validate_required_package_files(files):
    missing = [name for name in REQUIRED_PACKAGE_FILES if name not in files]
    if missing:
        raise ValueError(f"required package file is absent: {missing[0]}")


class SafetyTests(unittest.TestCase):
    def test_requires_prebuilt_installer_safety_library(self):
        files = set(REQUIRED_PACKAGE_FILES)
        files.remove("install/prebuilt_install_lib.sh")
        with self.assertRaisesRegex(ValueError, "install/prebuilt_install_lib.sh"):
            validate_required_package_files(files)

    def test_accepts_package_member(self):
        self.assertTrue(safe_member("runtime/node_modules/addon.node"))

    def test_rejects_archive_traversal_and_absolute_paths(self):
        for value in ("../escape", "runtime/../../escape", "/absolute/path"):
            with self.subTest(value=value):
                self.assertFalse(safe_member(value))

    def test_accepts_and_rejects_elf_targets(self):
        android = bytearray(20)
        android[:4] = b"\x7fELF"
        android[4:6] = bytes((2, 1))
        android[18:20] = (183).to_bytes(2, "little")
        self.assertTrue(elf_is_android_arm64(android))
        android[18:20] = (62).to_bytes(2, "little")
        self.assertFalse(elf_is_android_arm64(android))
        self.assertFalse(elf_is_android_arm64(b"not an ELF"))

    def test_link_targets_stay_inside_package(self):
        self.assertTrue(safe_link_target("runtime", "runtime/node_modules/.bin/app", "../app/bin.js", True))
        self.assertFalse(safe_link_target("runtime", "runtime/node_modules/file", "../../../../escape", True))
        self.assertFalse(safe_link_target("runtime", "runtime/file", "/absolute/escape", False))

    def test_rejects_private_environment_and_test_tls_material(self):
        for value in (
            "runtime/node_modules/libzim/.env",
            "runtime/.env.production",
            "runtime/node_modules/ssh2/test/fixtures/https_key.pem",
            "runtime/node_modules/pkg/tests/fixtures/client.p12",
        ):
            with self.subTest(value=value):
                self.assertTrue(is_private_or_test_fixture(value))
        self.assertFalse(is_private_or_test_fixture("runtime/node_modules/pkg/.env.example"))
        self.assertFalse(is_private_or_test_fixture("runtime/node_modules/pkg/certs/ca.pem"))


def validate_archive(path):
    actual_hashes = {}
    small_files = {}
    roots = set()
    total = 0
    file_count = 0
    with tarfile.open(path, "r|gz") as archive:
        for member in archive:
            if not safe_member(member.name):
                raise ValueError(f"archive contains an unsafe member path: {member.name}")
            if is_private_or_test_fixture(member.name):
                raise ValueError(f"archive includes private configuration or test TLS material: {member.name}")
            root = member.name.split("/", 1)[0]
            roots.add(root)
            if len(roots) > 1:
                raise ValueError("archive must have one top-level runtime directory")
            if member.issym() or member.islnk():
                if not safe_link_target(root, member.name, member.linkname, member.issym()):
                    raise ValueError(f"archive link escapes package root: {member.name}")
                continue
            if not member.isfile():
                continue
            stream = archive.extractfile(member)
            if stream is None:
                raise ValueError(f"cannot read package member: {member.name}")
            digest = hashlib.sha256()
            capture = (
                member.name.endswith(".node")
                or member.name.endswith("/node_modules/@esbuild/android-arm64/bin/esbuild")
                or member.name.endswith("/supervisor/termux_core.sh")
                or member.name.endswith("/supervisor/nomad_termux.sh")
                or member.name.endswith("/install/install_prebuilt_termux.sh")
                or member.name.endswith("/install/prebuilt_install_lib.sh")
                or member.name.endswith("/install/install_offgrid_termux.sh")
                or member.size <= 8 * 1024 * 1024
                and (
                    member.name.endswith(".json")
                    or member.name.endswith(".txt")
                    or member.name == f"{root}/SHA256SUMS"
                )
            )
            content = bytearray() if capture else None
            while chunk := stream.read(1024 * 1024):
                digest.update(chunk)
                if content is not None:
                    content.extend(chunk)
            relative = member.name[len(root) + 1 :] if member.name.startswith(root + "/") else ""
            actual_hashes[relative] = digest.hexdigest()
            if content is not None:
                small_files[relative] = bytes(content)
            total += member.size
            file_count += 1

    if len(roots) != 1:
        raise ValueError("archive must have one top-level runtime directory")
    root = roots.pop()
    validate_required_package_files(small_files)
    runtime = json.loads(small_files["runtime-platform.json"])
    release = json.loads(small_files["release.json"])
    package = json.loads(small_files["package.json"])
    if runtime.get("platform") != "android" or runtime.get("architecture") != "arm64":
        raise ValueError("runtime metadata is not Android ARM64")
    if not runtime.get("nodeModuleAbi") or not release.get("gitRevision"):
        raise ValueError("Node ABI or source revision metadata is missing")
    if package.get("devDependencies"):
        raise ValueError("development dependencies remain in package.json")
    if "node_modules/better-sqlite3/prebuilds/" in "\n".join(actual_hashes):
        raise ValueError("foreign-platform better-sqlite3 prebuilds were included")
    addon = small_files.get("node_modules/better-sqlite3/build/Release/better_sqlite3.node")
    if addon is None or not elf_is_android_arm64(addon):
        raise ValueError("better-sqlite3 is not a verified Android ARM64 ELF addon")
    for name, data in small_files.items():
        if (name.endswith(".node") or name.endswith("/node_modules/@esbuild/android-arm64/bin/esbuild")) and not elf_is_android_arm64(data):
            raise ValueError(f"non-Android ARM64 native dependency included: {name}")
    native_manifest = small_files["native-modules.txt"].decode("utf-8")
    for name in ("node_modules/@esbuild/android-arm64/bin/esbuild", "node_modules/better-sqlite3/build/Release/better_sqlite3.node"):
        if name not in native_manifest:
            raise ValueError(f"platform-specific native dependency missing from manifest: {name}")

    manifest = small_files["SHA256SUMS"].decode("utf-8").splitlines()
    checked = 0
    for line in manifest:
        digest, name = line.split("  ", 1)
        if actual_hashes.get(name) != digest:
            raise ValueError(f"missing or invalid checksum: {name}")
        checked += 1

    sidecar = path + ".sha256"
    if os.path.exists(sidecar):
        expected = open(sidecar, encoding="utf-8").read().split()[0]
        archive_digest = hashlib.sha256()
        with open(path, "rb") as package_file:
            while chunk := package_file.read(1024 * 1024):
                archive_digest.update(chunk)
        package_hash = archive_digest.hexdigest()
        if expected != package_hash:
            raise ValueError("archive SHA-256 does not match sidecar")

    return {
        "applicationVersion": release["applicationVersion"],
        "gitRevision": release["gitRevision"],
        "node": runtime["node"],
        "nodeModuleAbi": runtime["nodeModuleAbi"],
        "files": file_count,
        "checksummedFiles": checked,
        "extractedBytes": total,
        "archiveBytes": os.path.getsize(path),
    }


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "--self-test":
        suite = unittest.defaultTestLoader.loadTestsFromTestCase(SafetyTests)
        result = unittest.TextTestRunner(verbosity=2).run(suite)
        sys.exit(0 if result.wasSuccessful() else 1)
    if len(sys.argv) != 2:
        sys.exit("usage: test-android-production-archive.py --self-test | ANDROID_ARCHIVE")
    print(json.dumps(validate_archive(sys.argv[1]), indent=2))
