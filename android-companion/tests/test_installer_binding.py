"""Keep the Termux installer adapter bound to the same signed candidate as the UI."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1] / "app/src/main"

class InstallerBindingTest(unittest.TestCase):
    def test_all_installer_pins_match(self):
        policy = (ROOT / "java/com/glowview/offgrid/SetupPolicy.kt").read_text()
        script = (ROOT / "assets/setup-install.sh").read_text()
        def pin(name):
            return re.search(r'const val ' + name + r' = "([^"]+)"', policy).group(1)
        size = re.search(r'const val bytes = (\d+)L', policy).group(1)
        self.assertIn("--max-filesize " + size, script)
        self.assertIn(pin("sha256") + "  ", script)
        self.assertIn("offgrid-v" + pin("version") + "-android-arm64", script)
        self.assertIn("m.version!=='" + pin("version") + "'", script)
        self.assertIn("m.revision!=='" + pin("revision") + "'", script)
        self.assertIn("$root/releases/" + pin("revision"), script)

if __name__ == "__main__":
    unittest.main()
