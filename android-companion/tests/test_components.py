"""Offline fixtures for the fixed Termux adapter. Never invokes host APT/dpkg."""
import os
import pathlib
import subprocess
import tempfile
import unittest
import json
import sys

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "app/src/main/assets/components.sh"
PACKAGES = ["nodejs-lts", "redis", "python", "curl", "tar", "util-linux", "findutils", "gawk", "coreutils", "libc++"]
MOCK = r"""
import os, sys, json, pathlib
name = pathlib.Path(sys.argv[0]).name
args = sys.argv[1:]
root = pathlib.Path(os.environ["FIXTURE"])
state = root / "packages.json"
installed = json.loads(state.read_text())
case = os.environ["CASE"]
if name == "uname": print("aarch64")
elif name == "df": print("Filesystem 1024-blocks Used Available Capacity Mounted\nfixture 9000000 1 " + ("100" if case == "space" else "8000000") + " 1% /")
elif name == "node":
    if case in ("runtime-update", "runtime-blocked", "runtime-failure", "runtime-unsafe", "runtime-missing", "runtime-file-missing", "runtime-package-failure") and not (root / "updated").exists():
        print('CANNOT LINK EXECUTABLE "node": cannot locate symbol "__ndk1__hash_memory"')
        sys.exit(1)
    if case == "runtime-failure" and (root / "updated").exists(): sys.exit(1)
    if case == "damaged": print("execution failed"); sys.exit(1)
    if "process.stdout.write" in args[-1]:
        print("android " + ("x86_64" if case == "architecture" else "arm64") + " " +
              ("26" if case == "incompatible" else "24") + " " + ("128" if case == "abi" else "137"), end="")
    elif case in ("incompatible", "architecture", "abi"): sys.exit(1)
elif name == "dpkg-query":
    if args[-1] in installed:
        if any("Version" in a for a in args):
            print(("27c" if args[-1] == "libc++" and not (root / "updated").exists() else "30") if args[-1] == "libc++" else "24.24.0-1", end="")
        else: print("install ok installed", end="")
    else: sys.exit(1)
elif name == "dpkg":
    if "--audit" in args and case == "audit" and not (root / "repaired").exists(): print("unfinished package")
    if "--configure" in args:
        if case == "repair-fails": sys.exit(1)
        (root / "repaired").touch()
    if "--compare-versions" in args:
        valid = {("2.0", "1.0"), ("3.0", "1.0"), ("1:4.1.1", "1:3.4.1"),
                 ("6.6.20260307+really6.5.20250830-1", "6.5.20240831-2")}
        sys.exit(0 if (args[1], args[3]) in valid or (args[1], args[3]) == ("30", "27c") else 1)
elif name == "apt-cache":
    if "depends" in args: print("libc++\npython\nnodejs-lts\nopenssl3\nopenssl\nncurses")
    else: print("  Candidate: " + ("(none)" if case == "runtime-blocked" else "30" if args[-1] == "libc++" else "26.0.0" if case == "node26" else "24.1.0"))
elif name == "apt-get":
    with (root / "apt-calls").open("a") as f: f.write(" ".join(args) + "\n")
    if case == "lock": print("Could not get lock"); sys.exit(1)
    if case == "network": print("Failed to fetch"); sys.exit(1)
    if "-s" in args:
        if case.startswith("runtime-"):
            print("Remv libc++ [27c]" if case == "runtime-unsafe" else
                  "Inst libc++ (30 termux-main [aarch64])" if case == "runtime-missing" else
                  "Inst libc++ [27c] (30 termux-main [aarch64])")
        elif case == "missing-node":
            print("Inst nodejs-lts (24.1.0 termux-main [aarch64])")
        elif case == "physical":
            print("Inst openssl3 (3.6.5 termux-main [aarch64])")
            print("Inst openssl [1:3.4.1] (1:4.1.1 termux-main [aarch64])")
            print("Inst ncurses [6.5.20240831-2] (6.6.20260307+really6.5.20250830-1 termux-main [aarch64])")
        elif case == "upgrade": print("Inst python [1.0] (2.0)")
        elif case == "unrelated": print("Inst unrelated [1.0] (2.0)")
        elif case == "downgrade": print("Inst python [2.0] (1.0)")
        elif case == "changed-plan":
            calls = (root / "apt-calls").read_text()
            print("Inst python [1.0] (" + ("3.0" if "--download-only" in calls else "2.0") + ")")
        elif case == "remove": print("Remv python [1.0]")
        else: print("Inst " + ("nodejs-lts" if case == "node26" else "libc++") + " (1.0)")
    elif "--no-download" in args:
        if case == "runtime-package-failure": print("Package configuration failed"); sys.exit(1)
        if case.startswith("runtime-"): (root / "updated").touch()
        if case == "missing-node": (root / "prefix/bin/node").symlink_to(root / "mock")
        installed += [p for p in ["libc++", "nodejs-lts"] if p not in installed]
        state.write_text(json.dumps(installed))
        (root / "prefix/lib/libc++_shared.so").touch()
elif name == "timeout":
    os.execvp(args[1], args[1:])
"""

class ComponentsTest(unittest.TestCase):
    def fixture(self, case, mode="install"):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            prefix = root / "prefix"
            (prefix / "lib").mkdir(parents=True)
            (prefix / "tmp").mkdir()
            home = root / "home"
            home.mkdir()
            if case == "conflict": (home / "offgrid-existing").mkdir()
            bin = root / "bin"
            bin.mkdir()
            mock = root / "mock"
            mock.write_text("#!" + sys.executable + "\n" + MOCK)
            mock.chmod(0o755)
            for name in ["uname", "df", "node", "dpkg", "dpkg-query", "apt-cache", "apt-get", "timeout", "curl"]:
                if name == "node" and case in ("node26", "missing-node"): continue
                (bin / name).symlink_to(mock)
            (prefix / "bin").mkdir()
            if case not in ("node26", "missing-node"): (prefix / "bin/node").symlink_to(mock)
            # Host utilities only, with no host package manager on PATH.
            for name in ["grep", "awk", "mktemp", "mkdir", "rmdir", "rm", "bash", "redis-server", "redis-cli",
                         "python", "tar", "flock", "find", "sha256sum", "realpath", "du", "cp", "chmod", "mv", "ln"]:
                if name in ("redis-server", "redis-cli", "python", "flock"):
                    (bin / name).symlink_to(mock)
                else:
                    import shutil
                    (bin / name).symlink_to(shutil.which(name))
            installed = [p for p in PACKAGES if p != "libc++"]
            if case in ("node26", "missing-node"): installed.remove("nodejs-lts")
            if case == "ready":
                installed.append("libc++")
                (prefix / "lib/libc++_shared.so").touch()
            if case.startswith("runtime-") and case != "runtime-missing":
                installed.append("libc++")
                if case != "runtime-file-missing": (prefix / "lib/libc++_shared.so").touch()
            (root / "packages.json").write_text(json.dumps(installed))
            # Replace only the fixed production identity guard in a disposable copy.
            script = SCRIPT.read_text().replace(
                "${PREFIX:-} == /data/data/com.termux/files/usr && ${HOME:-} == /data/data/com.termux/files/home",
                '${PREFIX:-} == "' + str(prefix) + '" && ${HOME:-} == "' + str(home) + '"')
            adapter = root / "adapter.sh"
            adapter.write_text(script)
            env = dict(os.environ, PATH=str(prefix / "bin") + ":" + str(bin), PREFIX=str(prefix), HOME=str(home), FIXTURE=tmp, CASE=case,
                       TMPDIR=str(prefix / "tmp"))
            args = ["/bin/bash", str(adapter), mode]
            if mode != "probe": args += ["12345", "a" * 64]
            result = subprocess.run(args, env=env, text=True, capture_output=True, timeout=15)
            calls = (root / "apt-calls").read_text() if (root / "apt-calls").exists() else ""
            return result, calls

    def test_missing_runtime_only(self):
        result, calls = self.fixture("missing")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("libc++=missing", result.stdout)
        self.assertIn("--download-only", calls)
        self.assertIn("--no-download", calls)
        self.assertNotIn("nodejs-lts", calls)

    def test_existing_skips_package_manager(self):
        result, calls = self.fixture("ready")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(calls, "")

    def test_runtime_linker_repair(self):
        probe, calls = self.fixture("runtime-update", "probe")
        self.assertIn("node=runtime-update", probe.stdout)
        self.assertEqual(calls, "")
        result, calls = self.fixture("runtime-update")
        self.assertEqual(result.returncode, 0, (result.stdout, result.stderr, calls))
        self.assertIn("libc++", calls)
        self.assertNotIn("nodejs-lts", calls)
        self.assertIn("--force-confold", calls)
        self.assertEqual(self.fixture("runtime-unsafe")[0].returncode, 30)
        self.assertEqual(self.fixture("runtime-failure")[0].returncode, 38)
        self.assertEqual(self.fixture("runtime-package-failure")[0].returncode, 24)
        self.assertEqual(self.fixture("runtime-missing")[0].returncode, 0)
        self.assertEqual(self.fixture("runtime-file-missing")[0].returncode, 0)
        self.assertIn("node=runtime-blocked", self.fixture("runtime-blocked", "probe")[0].stdout)

    def test_missing_node(self):
        probe, calls = self.fixture("missing-node", "probe")
        self.assertIn("node=missing", probe.stdout)
        self.assertEqual(calls, "")
        result, calls = self.fixture("missing-node")
        self.assertEqual(result.returncode, 0, (result.stdout, result.stderr, calls))
        self.assertIn("nodejs-lts", calls)

    def test_node_failure_categories(self):
        for case, reason in [("incompatible", "version-unsupported"), ("architecture", "architecture-unsupported"),
                             ("abi", "abi-unsupported"), ("damaged", "damaged")]:
            with self.subTest(case=case):
                self.assertIn("node=" + reason, self.fixture(case, "probe")[0].stdout)

    def test_dependency_upgrade_keeps_configuration(self):
        result, calls = self.fixture("upgrade")
        self.assertEqual(result.returncode, 0, (result.stdout, result.stderr, calls))
        self.assertIn("--force-confold", calls)
        self.assertIn("--no-remove", calls)

    def test_physical_upgrade_entries(self):
        result, calls = self.fixture("physical")
        self.assertEqual(result.returncode, 0, (result.stdout, result.stderr, calls))
        self.assertIn("--no-download", calls)

    def test_fail_closed(self):
        for case, code in [("incompatible", 22), ("node26", 22), ("lock", 21), ("network", 23),
                           ("downgrade", 29), ("changed-plan", 32), ("remove", 30), ("unrelated", 31),
                           ("space", 25), ("audit", 28), ("conflict", 27)]:
            with self.subTest(case=case):
                result, calls = self.fixture(case)
                self.assertEqual(result.returncode, code, (result.stdout, result.stderr, calls))
                self.assertNotIn("--no-download", calls)

    def test_probe_never_installs(self):
        result, calls = self.fixture("missing", "probe")
        self.assertEqual(result.returncode, 0)
        self.assertIn("busy=no", result.stdout)
        self.assertEqual(calls, "")

    def test_guided_repair_is_separate(self):
        result, calls = self.fixture("audit", "probe")
        self.assertIn("audit=pending", result.stdout)
        self.assertEqual(calls, "")
        result, calls = self.fixture("audit", "repair")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("install", calls)

if __name__ == "__main__":
    unittest.main()
