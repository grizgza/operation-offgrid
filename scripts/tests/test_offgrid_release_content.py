import io
from pathlib import Path
import runpy
import tarfile
import unittest

CHECK = runpy.run_path(str(Path(__file__).resolve().parents[1] / "check-offgrid-release-content.py"))


def payload(files):
    result = io.BytesIO()
    with tarfile.open(fileobj=result, mode="w:gz") as archive:
        for name, data in files.items():
            member = tarfile.TarInfo(name)
            member.size = len(data)
            archive.addfile(member, io.BytesIO(data))
    result.seek(0)
    return result


class ReleaseContentTest(unittest.TestCase):
    def test_public_key_is_allowed(self):
        count, findings = CHECK["inspect_payload"](payload({
            "public-key.pem": b"-----BEGIN PUBLIC KEY-----\npublic\n"
        }))
        self.assertEqual(count, 1)
        self.assertEqual(findings, [])

    def test_private_key_and_ssh_test_files_are_rejected(self):
        _, findings = CHECK["inspect_payload"](payload({
            "runtime/key": b"-----BEGIN OPENSSH PRIVATE KEY-----\nfixture\n",
            "node_modules/ssh2/test/fixture": b"test data",
        }))
        self.assertEqual(len(findings), 2)

    def test_header_across_read_boundary(self):
        _, findings = CHECK["inspect_payload"](payload({
            "runtime/key": b"x" * (1024 * 1024 - 8) + b"\n-----BEGIN PRIVATE KEY-----\n"
        }))
        self.assertEqual(len(findings), 1)


if __name__ == "__main__":
    unittest.main()
