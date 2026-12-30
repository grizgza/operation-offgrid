#!/usr/bin/env python3
"""Run the fixed lifecycle adapter against a disposable, non-Termux tree."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

CONTROL = Path(__file__).resolve().parents[1] / "app/src/main/assets/control.sh"
REV = "b" * 40
LAUNCHER_PIN = "64b12ebc5291688625337f70b861696c4598a951d1f4e173c9658bd8a43d8584"
CORE_PIN = "6dd3294842e14d2e91b19c27ec678af839d7701fc6cf68225371f77d91a090ec"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class ControlFixture(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.home = Path(self.temp.name).resolve()
        self.prefix = self.home / "prefix"
        self.bin = self.prefix / "bin"
        self.bin.mkdir(parents=True)
        self.root = self.home / "nomad-m2b"
        self.release = self.root / "releases" / REV
        (self.release / "supervisor").mkdir(parents=True)
        (self.root / "run").mkdir()
        (self.root / "current").symlink_to(self.release)
        (self.release / "release.json").write_text(json.dumps({"gitRevision": REV}))
        self.core = self.release / "supervisor/termux_core.sh"
        self.core.write_text("fixture supervisor\n")
        self.launcher = self.bin / "offgrid"
        self.launcher.write_text('#!/bin/sh\nroot="$HOME/nomad-m2b"\necho "$1" >> "$HOME/actions"\n')
        self.launcher.chmod(0o755)
        # macOS does not ship flock. This shim implements only the flags used
        # by the adapter and holds an OS lock while the fixture child runs.
        shim = self.bin / "flock"
        shim.write_text("""#!/usr/bin/env python3
import fcntl, subprocess, sys
assert sys.argv[1:4] == ['--close', '--nonblock', '--conflict-exit-code']
with open(sys.argv[5], 'a') as lock:
    try: fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError: sys.exit(int(sys.argv[4]))
    sys.exit(subprocess.run(sys.argv[6:], close_fds=True).returncode)
""")
        shim.chmod(0o755)
        self.script = self.home / "control.sh"
        self.script.write_text(CONTROL.read_text()
            .replace("/data/data/com.termux/files/usr", str(self.prefix))
            .replace(LAUNCHER_PIN, digest(self.launcher)).replace(CORE_PIN, digest(self.core)))
        self.env = dict(os.environ, HOME=str(self.home), PREFIX=str(self.prefix),
                        PATH=str(self.bin) + os.pathsep + os.environ["PATH"])

    def tearDown(self):
        self.temp.cleanup()

    def execute(self, action):
        return subprocess.run(["bash", str(self.script), action], env=self.env,
                              text=True, capture_output=True)

    def test_fixed_actions_and_receipts(self):
        for action in ("start", "stop", "restart"):
            result = self.execute(action)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, f"operation={action}\nresult=completed\n")
        self.assertEqual((self.home / "actions").read_text().splitlines(), ["start", "stop", "restart"])

    def test_invalid_action_and_identity(self):
        self.assertEqual(self.execute("status; echo bad").returncode, 2)
        self.core.write_text("modified")
        self.assertEqual(self.execute("start").returncode, 3)
        self.assertFalse((self.home / "actions").exists())

    def test_pointer_and_symlink_escape(self):
        self.core.unlink()
        self.core.symlink_to(self.launcher)
        self.assertEqual(self.execute("start").returncode, 3)
        self.core.unlink()
        (self.root / "current").unlink()
        (self.root / "current").symlink_to(self.home)
        self.assertEqual(self.execute("start").returncode, 3)

    def test_fresh_install_requires_exact_private_binding(self):
        fresh = self.home / "offgrid-prebuilt"
        self.root.rename(fresh)
        (fresh / "current").unlink()
        (fresh / "current").symlink_to(Path("releases") / REV)
        self.launcher.write_text('#!/bin/sh\necho "$1" >> "$HOME/actions"\n# fresh\n')
        binding = self.home / ".offgrid-command-root"
        binding.write_text(str(fresh) + "\n")
        fresh_pin = "42dc5dec1119a1537a4eae17bd16af5bf755f69944d718611a496e00a9ad6e08"
        self.script.write_text(self.script.read_text().replace(fresh_pin, digest(self.launcher)))
        self.assertEqual(self.execute("start").returncode, 0)
        binding.write_text(str(self.home) + "\n")
        self.assertEqual(self.execute("stop").returncode, 3)
        binding.unlink()
        binding.symlink_to(self.home / "actions")
        self.assertEqual(self.execute("stop").returncode, 3)

    def test_metadata_mismatch_refused(self):
        (self.release / "release.json").write_text(json.dumps({"gitRevision": "c" * 40}))
        self.assertEqual(self.execute("start").returncode, 3)
        self.assertFalse((self.home / "actions").exists())

    def test_unsafe_launcher_root_refused(self):
        self.launcher.write_text('#!/bin/sh\nroot="$HOME/../outside"\n')
        self.script.write_text(self.script.read_text().replace(LAUNCHER_PIN, digest(self.launcher)))
        self.assertEqual(self.execute("start").returncode, 3)

    def test_concurrent_operation_refused(self):
        with (self.root / "run/companion-control.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.assertEqual(self.execute("restart").returncode, 75)
        self.assertFalse((self.home / "actions").exists())


if __name__ == "__main__":
    unittest.main()
