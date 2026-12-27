#!/usr/bin/env python3
"""Exercise the fixed shell probe against disposable synthetic paths."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

PROBE = Path(__file__).resolve().parents[1] / "app/src/main/assets/probe.sh"
PIN = "64b12ebc5291688625337f70b861696c4598a951d1f4e173c9658bd8a43d8584"

class ProbeFixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name).resolve()
        self.bin = self.home / "bin"
        self.bin.mkdir()
        self.root = self.home / "fixture-root"
        self.rev = "a" * 40
        self.release = self.root / "releases" / self.rev
        self.release.mkdir(parents=True)
        (self.release / "release.json").write_text(json.dumps({"gitRevision": self.rev, "applicationVersion": "1.0.0"}))
        (self.root / "current").symlink_to(self.release)
        self.command("offgrid", '#!/bin/sh\nroot="$HOME/fixture-root"\nexit 99\n')
        self.command("sha256sum", f"#!/bin/sh\necho '{PIN}  launcher'\n")
        self.env = dict(os.environ, HOME=str(self.home), PREFIX="/data/data/com.termux/files/usr",
                        PATH=str(self.bin) + os.pathsep + os.environ["PATH"])
    def tearDown(self):
        self.tmp.cleanup()
    def command(self, name, text):
        p = self.bin / name
        p.write_text(text)
        p.chmod(0o755)
    def run_probe(self):
        return subprocess.check_output(["bash", str(PROBE)], env=self.env, text=True)
    def test_verified_identity_without_executing_launcher(self):
        result = self.run_probe()
        self.assertIn("installed=yes", result)
        self.assertIn("version=1.0.0", result)
        self.assertIn("managed=not_ready", result)
        self.assertFalse((self.root / "run").exists())
    def test_rejects_unknown_launcher(self):
        self.command("sha256sum", "#!/bin/sh\necho invalid\n")
        self.assertIn("probe=identity_unknown", self.run_probe())
    def test_rejects_pointer_escape(self):
        (self.root / "current").unlink()
        (self.root / "current").symlink_to(self.home)
        self.assertIn("probe=identity_unknown", self.run_probe())
    def test_rejects_unrecognized_environment(self):
        self.env["PREFIX"] = "/not-termux"
        self.assertEqual(self.run_probe().strip(), "probe=unsupported")

if __name__ == "__main__":
    unittest.main()
