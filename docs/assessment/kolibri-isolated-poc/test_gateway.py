import json
import tempfile
import unittest
from pathlib import Path

from gateway import lan_permitted, valid_host


class GatewayPolicyTests(unittest.TestCase):
    def test_lan_requires_explicit_passwordless_confirmation(self):
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "access"
            self.assertFalse(lan_permitted(file))
            for config, expected in [
                ({}, False),
                ({"lanEnabled": True, "authEnabled": True, "unauthenticatedLanConfirmed": True}, False),
                ({"lanEnabled": True, "authEnabled": False}, False),
                ({"lanEnabled": True, "authEnabled": False, "unauthenticatedLanConfirmed": True}, True),
            ]:
                file.write_text(json.dumps(config))
                self.assertEqual(lan_permitted(file), expected)

    def test_host_requires_exact_address_and_port(self):
        self.assertTrue(valid_host("192.168.1.2:18771", "192.168.1.2", 18771))
        self.assertFalse(valid_host("192.168.1.2.evil:18771", "192.168.1.2", 18771))
        self.assertFalse(valid_host("192.168.1.2:18770", "192.168.1.2", 18771))
        self.assertFalse(valid_host("evil.example:18771", "192.168.1.2", 18771))


if __name__ == "__main__":
    unittest.main()
