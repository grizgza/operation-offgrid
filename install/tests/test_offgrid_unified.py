"""Isolated enrollment tests. No Termux or production keys required."""
import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import offgrid_unified as u


class EnrollmentTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name).resolve()
        self.root = self.base / "runtime"
        self.root.mkdir(mode=0o700)
        self.rev = "a" * 40
        self.release = self.root / "releases" / self.rev
        (self.release / "supervisor").mkdir(parents=True)
        self.supervisors = ("termux_core.sh", "termux_watchdog.sh", "termux_boot.sh",
                            "start_termux.sh", "stop_termux.sh", "nomad_termux.sh")
        for name in self.supervisors:
            (self.release / "supervisor" / name).write_text("core " + name)
        (self.release / "release.json").write_text(json.dumps({"gitRevision": self.rev, "applicationVersion": "1.0.3"}))
        (self.root / "supervisor").mkdir()
        for name in self.supervisors:
            (self.root / "supervisor" / name).write_text("core " + name)
        (self.root / "current").symlink_to("releases/" + self.rev)
        (self.root / "config").mkdir()
        (self.root / "config/runtime.env").write_text("private")
        (self.root / "data").mkdir()
        sqlite3.connect(self.root / "data/nomad.db").close()
        self.launcher = self.base / "launcher"
        self.launcher.write_text("launcher")
        self.binding = self.base / "binding"
        self.binding.write_text(str(self.root))
        subprocess.run(["node", "-e", """
          const c=require('node:crypto'),f=require('node:fs');
          const k=c.generateKeyPairSync('ed25519');
          f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}));
          f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}));
        """, str(self.base / "private"), str(self.base / "public")], check=True)
        payload = self.base / "payload"
        with tarfile.open(payload, "w:gz") as tar:
            tar.add(self.release, arcname="release")
        manifest = dict(format=1, platform="android", architecture="arm64", nodeAbi=137,
                        revision=self.rev, files={"offgrid-android-arm64.tar.gz": u.digest(payload),
                        "offgrid-command.sh": u.digest(self.launcher)})
        mf = self.base / "manifest"
        mf.write_text(json.dumps(manifest))
        subprocess.run(["node", "-e", """
          const c=require('node:crypto'),f=require('node:fs');
          f.writeFileSync(process.argv[3],c.sign(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2])));
        """, str(mf), str(self.base / "private"), str(self.base / "sig")], check=True)
        self.bundle = self.base / "bundle.tar.gz"
        with tarfile.open(self.bundle, "w:gz") as tar:
            for source, name in [(mf, "distribution.json"), (self.base / "sig", "distribution.sig"),
                                 (self.base / "public", "public-key.pem"),
                                 (payload, "offgrid-android-arm64.tar.gz")]:
                tar.add(source, arcname="bundle/" + name)
        self.pins = dict(fingerprint=u.key_fingerprint(self.base / "public"), source_revision=self.rev,
                         bundle_sha=u.digest(self.bundle), launcher_sha=u.digest(self.launcher))

    def enroll(self, **kw):
        return u.enroll(self.root, self.bundle, self.launcher, self.binding, **self.pins, **kw)

    def test_idempotent_and_preserves_data(self):
        before = u.digest(self.root / "data/nomad.db")
        a, b = self.enroll(), self.enroll()
        self.assertEqual(a, b)
        self.assertEqual(before, u.digest(self.root / "data/nomad.db"))
        self.assertEqual("private", (self.root / "config/runtime.env").read_text())

    def test_interrupted_planned_and_staged_resume(self):
        for phase in ("planned", "staged"):
            with self.assertRaises(u.Rejected):
                self.enroll(interrupt=phase)
        self.assertEqual("complete", self.enroll()["phase"])

    def test_changed_release_rejected_without_enrollment(self):
        (self.release / "release.json").write_text("changed")
        with self.assertRaises(u.Rejected):
            self.enroll()
        self.assertFalse((self.root / "update").exists())

    def test_wrong_key_and_binding_rejected(self):
        self.pins["fingerprint"] = "0" * 64
        with self.assertRaises(u.Rejected):
            self.enroll()
        self.pins["fingerprint"] = u.key_fingerprint(self.base / "public")
        self.binding.write_text("/wrong")
        with self.assertRaises(u.Rejected):
            self.enroll()

    def test_tampered_trust_rejected(self):
        self.enroll()
        (self.root / "update/trusted-keys" / (u.KEY_ID + ".pem")).write_text("bad")
        with self.assertRaises(u.Rejected):
            self.enroll()

    def test_wrong_source_revision_rejected(self):
        self.pins["source_revision"] = "b" * 40
        with self.assertRaises(u.Rejected):
            self.enroll()
        self.assertFalse((self.root / "update").exists())

    def test_invalid_signature_rejected(self):
        directory = self.base / "invalid-signature"
        directory.mkdir()
        with tarfile.open(self.bundle, "r:gz") as tar:
            for member in tar:
                (directory / Path(member.name).name).write_bytes(tar.extractfile(member).read())
        (directory / "distribution.sig").write_bytes(b"invalid")
        with self.assertRaisesRegex(u.Rejected, "signature or pinned key"):
            with u.authenticated_distribution(directory, self.pins["fingerprint"]):
                self.fail("Invalid signature accepted")

    def test_missing_and_unexpected_release_entries_rejected(self):
        extra = self.release / "unexpected"
        extra.write_text("unexpected")
        with self.assertRaisesRegex(u.Rejected, "release entries"):
            self.enroll()
        extra.unlink()
        (self.release / "release.json").unlink()
        with self.assertRaises((u.Rejected, OSError)):
            self.enroll()
        self.assertFalse((self.root / "update").exists())

    def test_fresh_signed_distribution_enrolls(self):
        launcher_source = Path(__file__).resolve().parents[1] / "offgrid-unified-launcher.sh"
        self.launcher.write_bytes(launcher_source.read_bytes())
        directory = self.base / "fresh-distribution"
        directory.mkdir()
        with tarfile.open(self.bundle, "r:gz") as tar:
            for member in tar:
                (directory / Path(member.name).name).write_bytes(tar.extractfile(member).read())
        manifest = json.loads((directory / "distribution.json").read_bytes())
        manifest["version"] = "1.0.5"
        manifest["files"]["offgrid-command.sh"] = u.digest(self.launcher)
        (directory / "distribution.json").write_text(json.dumps(manifest))
        subprocess.run(["node", "-e", """
          const c=require('node:crypto'),f=require('node:fs');
          f.writeFileSync(process.argv[3],c.sign(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2])));
        """, str(directory / "distribution.json"), str(self.base / "private"),
             str(directory / "distribution.sig")], check=True)
        result = u.enroll(self.root, directory, self.launcher, self.binding,
                          fingerprint=self.pins["fingerprint"], source_revision=self.rev,
                          bundle_sha=None, launcher_sha=u.UNIFIED_LAUNCHER)
        self.assertEqual("complete", result["phase"])


if __name__ == "__main__":
    unittest.main()
