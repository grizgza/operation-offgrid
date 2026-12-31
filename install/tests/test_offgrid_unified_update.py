"""Signed isolated update qualification using temporary keys and fake services."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import unittest
from unittest.mock import patch

import test_offgrid_unified as fixtures
import offgrid_unified as u
import offgrid_unified_update as driver


class UpdateTests(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.EnrollmentTests("test_idempotent_and_preserves_data")
        self.fixture.setUp()
        self.addCleanup(self.fixture.doCleanups)
        f = self.fixture
        f.enroll()
        (f.root / "config/runtime.env").write_text("export PORT='8080'\n")
        (f.root / "config/runtime.env").chmod(0o600)
        self.f = f
        self.core = u.digest(f.root / "supervisor/termux_core.sh")
        self.pins = patch.object(u, "LEGACY_LAUNCHER", u.digest(f.launcher))
        self.pins.start()
        self.addCleanup(self.pins.stop)
        self.ctx = self.context()
        self.target = f.base / "target"
        shutil.copytree(f.release, self.target)
        (self.target / "install").mkdir()
        shutil.copyfile(Path(__file__).resolve().parents[1] / "offgrid-unified-launcher.sh",
                        self.target / "install/offgrid-unified-launcher.sh")
        self.revision = "b" * 40
        (self.target / "release.json").write_text(json.dumps(
            dict(gitRevision=self.revision, applicationVersion="1.0.4")))
        self.archive = self.make_package()

    def context(self):
        f = self.f
        return driver.context(f.root, f.launcher, f.binding, self.fixture.pins["fingerprint"], self.core)

    def make_package(self, source_revision=None, version="1.0.4", **changes):
        f = self.f
        payload = f.base / "update-payload.tar.gz"
        with tarfile.open(payload, "w:gz") as tar:
            for path in self.target.iterdir():
                tar.add(path, arcname=path.name)
        files = [dict(path=p.relative_to(self.target).as_posix(), size=p.stat().st_size, sha256=u.digest(p))
                 for p in self.target.rglob("*") if p.is_file()]
        manifest = dict(format=1, packageFormat=1, version=version, revision=self.revision,
            sourceRevision=self.revision, platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137,
            requiredRuntime=dict(platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137),
            supportedFrom=[dict(installType="prebuilt", revision=source_revision or f.rev)],
            database=dict(schemaFrom=0, schemaTo=0, migrations=[]),
            package=dict(format=1, sha256=u.digest(payload), bytes=payload.stat().st_size, files=files, symlinks=[]),
            nativeModules=["better-sqlite3"], optionalServices={"preserve": True}, signer=dict(keyId=u.KEY_ID),
            releaseProvenance=dict(kind="unified-production-update", keyId=u.KEY_ID),
            storage=dict(requiredBytes=1, safetyMarginBytes=0))
        manifest.update(changes)
        mf, sig = f.base / "update.json", f.base / "update.sig"
        mf.write_text(json.dumps(manifest))
        subprocess.run(["node", "-e", """
          const c=require('node:crypto'),f=require('node:fs');
          f.writeFileSync(process.argv[3],c.sign(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2])));
        """, str(mf), str(f.base / "private"), str(sig)], check=True)
        archive = f.base / "update.tar.gz"
        with tarfile.open(archive, "w:gz") as tar:
            for p, name in ((mf, "manifest.json"), (sig, "manifest.sig"), (payload, "payload.tar.gz")):
                tar.add(p, arcname=name)
        return archive

    def test_signed_update_and_preservation(self):
        f = self.f
        db_hash = u.digest(f.root / "data/nomad.db")
        config = (f.root / "config/runtime.env").read_bytes()
        state = driver.prepare(self.ctx, self.archive, u.digest(self.archive), probe_native=False)
        calls = []
        with patch.object(driver.checkpoint, "health_check"):
            result = driver.activate(self.ctx, state["id"], "ACTIVATE " + state["id"],
                                     run_supervisor=lambda ctx, action: calls.append(action),
                                     verify_process=lambda ctx, target: None)
        self.assertEqual(result["phase"], "complete")
        self.assertEqual(calls, ["stop", "start"])
        self.assertEqual(self.context()["descriptor"]["revision"], self.revision)
        self.assertEqual(db_hash, u.digest(f.root / "data/nomad.db"))
        self.assertEqual(config, (f.root / "config/runtime.env").read_bytes())

    def test_incompatible_source_and_tampered_signature_rejected(self):
        bad = self.make_package(supportedFrom=[dict(installType="prebuilt", revision="c" * 40)])
        with self.assertRaises(Exception):
            driver.prepare(self.ctx, bad, u.digest(bad), probe_native=False)
        self.assertFalse((self.f.root / "update/transactions").exists())
        with self.assertRaises(u.Rejected):
            driver.prepare(self.ctx, bad, "0" * 64, probe_native=False)

    def test_interrupted_activation_requires_recovery(self):
        state = driver.prepare(self.ctx, self.archive, u.digest(self.archive), probe_native=False)
        def fail(ctx, action):
            raise RuntimeError("interrupted")
        with self.assertRaises(RuntimeError):
            driver.activate(self.ctx, state["id"], "ACTIVATE " + state["id"], run_supervisor=fail)
        journal = self.f.root / "update/transactions" / state["id"] / "journal.json"
        self.assertEqual(json.loads(journal.read_bytes())["phase"], "recovery-required")
        self.assertEqual((self.f.root / "current").resolve(), self.f.release)
        with self.assertRaises(u.Rejected):
            driver.prepare(self.ctx, self.archive, u.digest(self.archive), probe_native=False)

    def test_untrusted_key_and_identity(self):
        key = self.f.root / "update/trusted-keys" / (u.KEY_ID + ".pem")
        key.write_text("invalid")
        with self.assertRaises(u.Rejected):
            self.context()

    def test_forward_recovery_and_sequential_update(self):
        state = driver.prepare(self.ctx, self.archive, u.digest(self.archive), probe_native=False)
        def fail_start(ctx, action):
            if action == "start":
                raise RuntimeError("interrupted after switch")
        with self.assertRaises(RuntimeError):
            driver.activate(self.ctx, state["id"], "ACTIVATE " + state["id"],
                            run_supervisor=fail_start, verify_process=lambda *args: None)
        with patch.object(driver.checkpoint, "health_check"):
            result = driver.recover(self.f.root, self.f.launcher, self.f.binding, state["id"],
                "RECOVER " + state["id"], fingerprint=self.f.pins["fingerprint"], core_sha=self.core,
                get_service_state=lambda ctx: "stopped", run_supervisor=lambda *args: None,
                verify_process=lambda *args: None)
        self.assertEqual("complete", result["phase"])
        ctx = self.context()
        previous = self.revision
        self.revision = "c" * 40
        (self.target / "release.json").write_text(json.dumps(
            dict(gitRevision=self.revision, applicationVersion="1.0.5")))
        archive = self.make_package(source_revision=previous, version="1.0.5")
        second = driver.prepare(ctx, archive, u.digest(archive), probe_native=False)
        with patch.object(driver.checkpoint, "health_check"):
            driver.activate(ctx, second["id"], "ACTIVATE " + second["id"],
                            run_supervisor=lambda *args: None, verify_process=lambda *args: None)
        self.assertEqual(self.revision, self.context()["descriptor"]["revision"])

    def test_tampered_signature_and_insufficient_storage(self):
        with tarfile.open(self.archive, "r:gz") as tar:
            parts = {m.name: tar.extractfile(m).read() for m in tar}
        parts["manifest.sig"] = b"invalid"
        with tarfile.open(self.archive, "w:gz") as tar:
            import io
            for name, data in parts.items():
                info = tarfile.TarInfo(name); info.size = len(data)
                tar.addfile(info, io.BytesIO(data))
        with self.assertRaises(Exception):
            driver.prepare(self.ctx, self.archive, u.digest(self.archive), probe_native=False)
        self.assertFalse((self.f.root / "update/transactions").exists())
        self.archive = self.make_package()
        with patch.object(driver.shutil, "disk_usage") as usage:
            usage.return_value.free = 0
            with self.assertRaises(u.Rejected):
                driver.prepare(self.ctx, self.archive, u.digest(self.archive), probe_native=False)


if __name__ == "__main__":
    unittest.main()
