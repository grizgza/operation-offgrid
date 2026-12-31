#!/usr/bin/env python3
"""Exercise the exact clipboard command against disposable home directories."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
COMMAND = (ROOT / "android-companion/app/src/main/assets/termux-permission-command.txt").read_text().strip()

class SetupCommandTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)
        self.bin = self.home / "bin"
        self.bin.mkdir()
        self.reload = self.bin / "termux-reload-settings"
        self.reload.write_text("#!/bin/sh\nexit 0\n")
        self.reload.chmod(0o700)
        self.file = self.home / ".termux/termux.properties"
        self.env = dict(os.environ, HOME=str(self.home), PATH=str(self.bin) + ":" + os.environ["PATH"])

    def run_command(self):
        return subprocess.run(["bash", "-c", COMMAND], env=self.env, text=True,
                              capture_output=True, check=True).stdout

    def put(self, text):
        self.file.parent.mkdir(exist_ok=True)
        self.file.write_text(text)

    def test_new_and_idempotent(self):
        self.assertIn("access enabled", self.run_command())
        first = self.file.read_bytes()
        self.assertEqual(first, b"allow-external-apps=true\n")
        self.run_command()
        self.assertEqual(first, self.file.read_bytes())

    def test_preserves_other_settings_and_removes_duplicates(self):
        self.put("# keep\nfont-size=12\n allow-external-apps : false\n"
                 "allow-external-apps=false\nextra-keys=one\\\n  two\n")
        self.file.chmod(0o640)
        self.run_command()
        data = self.file.read_text()
        self.assertEqual(data.count("allow-external-apps"), 1)
        self.assertIn("# keep\nfont-size=12\n", data)
        self.assertIn("extra-keys=one\\\n  two\n", data)
        self.assertTrue(data.endswith("allow-external-apps=true\n"))
        self.assertEqual(self.file.stat().st_mode & 0o777, 0o640)

    def test_continued_property_and_dangling_line(self):
        self.put("allow-external-apps=fa\\\n lse\nother=value\\")
        self.run_command()
        self.assertEqual(self.file.read_text(), "other=value\\\n\nallow-external-apps=true\n")
        before = self.file.read_bytes()
        self.run_command()
        self.assertEqual(before, self.file.read_bytes())

    def test_escaped_key_is_overridden_by_final_entry(self):
        self.put(r"allow\u002dexternal-apps=false" + "\n")
        self.run_command()
        self.assertTrue(self.file.read_text().endswith("allow-external-apps=true\n"))
        before = self.file.read_bytes()
        self.run_command()
        self.assertEqual(before, self.file.read_bytes())

    def test_symlink_is_not_followed(self):
        self.file.parent.mkdir()
        target = self.home / "other"
        target.write_text("keep")
        self.file.symlink_to(target)
        self.assertIn("Setup failed", self.run_command())
        self.assertEqual(target.read_text(), "keep")
        self.assertTrue(self.file.is_symlink())

    def test_reload_failure_is_reported(self):
        self.reload.write_text("#!/bin/sh\nexit 1\n")
        self.assertIn("Setup failed", self.run_command())
        self.assertNotIn("access enabled", self.file.read_text())

if __name__ == "__main__":
    unittest.main()
