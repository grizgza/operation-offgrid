"""Verify the pinned managed launcher against the signed installer when available."""
import hashlib
from pathlib import Path
import tarfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
LAUNCHER_SHA = "20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339"
BUNDLE_SHA = "f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c"
BUNDLE = ROOT.parent / "dist/apk6b/offgrid-v1.0.3-android-arm64.tar.gz"

class LauncherBindingTest(unittest.TestCase):
    def test_probe_and_control_pin_the_managed_launcher(self):
        for name in ("probe.sh", "control.sh"):
            script = (ROOT / "app/src/main/assets" / name).read_text()
            self.assertIn(LAUNCHER_SHA + ")", script)
            self.assertIn('$root == "$HOME/offgrid-prebuilt"', script)
        probe = (ROOT / "app/src/main/assets/probe.sh").read_text()
        self.assertIn("$hash == " + LAUNCHER_SHA, probe)
        self.assertIn('envfile="$root/config/runtime.env"', probe)

    @unittest.skipUnless(BUNDLE.is_file(), "signed candidate not present locally")
    def test_signed_candidate_launcher_matches_pin(self):
        digest = hashlib.sha256()
        with BUNDLE.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        self.assertEqual(digest.hexdigest(), BUNDLE_SHA)
        with tarfile.open(BUNDLE, "r|gz") as archive:
            for member in archive:
                if member.name == "offgrid-v1.0.3-android-arm64/offgrid-command.sh":
                    self.assertEqual(hashlib.sha256(archive.extractfile(member).read()).hexdigest(), LAUNCHER_SHA)
                    return
        self.fail("signed launcher missing")

if __name__ == "__main__":
    unittest.main()
