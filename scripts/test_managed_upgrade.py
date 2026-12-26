#!/usr/bin/env python3
"""Focused synthetic tests for the managed production migration driver."""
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
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "install"))
import offgrid_managed_upgrade as u
import offgrid_managed_upgrade_bootstrap as bootstrap

def sha(data):
    return hashlib.sha256(data).hexdigest()

class ManagedUpgradeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="offgrid-managed-test-")
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name).resolve()
        self.root = self.base / "runtime"
        self.root.mkdir(mode=0o700)
        (self.root / "releases").mkdir(mode=0o700)
        self.source = self.root / "releases" / u.SOURCE
        self.source.mkdir(mode=0o700)
        (self.root / "current").symlink_to("releases/" + u.SOURCE)
        (self.root / "update").mkdir(mode=0o700)
        self.config = self.root / "config"
        self.config.mkdir(mode=0o700)
        (self.config / "app-key").write_text("synthetic-key-" * 4)
        (self.config / "app-key").chmod(0o600)
        self.env = self.base / ".nomad_env"
        self.env.write_text("export NOMAD_HOME='test'\n")
        self.env.chmod(0o600)
        self.db = self.root / "app.db"
        with sqlite3.connect(self.db) as con:
            con.execute("CREATE TABLE adonis_schema (id INTEGER PRIMARY KEY, name TEXT)")
            con.execute("INSERT INTO adonis_schema VALUES (1, 'migration')")
        self.db.chmod(0o600)
        self.private = self.base / "test-private.pem"
        self.public = self.root / "update/test-public.pem"
        subprocess.run(["node", "-e", """
          const c=require('node:crypto'), f=require('node:fs');
          const k=c.generateKeyPairSync('ed25519');
          f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});
          f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}),{mode:0o600});
        """, str(self.private), str(self.public)], check=True)
        schema, ledger = u.database_state(self.db)
        self.ctx = dict(root=self.root, release=self.source, envfile=self.env, env={},
                        db=self.db, config=self.config, key=self.public, schema=schema, ledger=ledger)
        self.package = self.make_package()
        # Synthetic payloads contain no Android native addon.
        real_extract = u.update.verify_payload
        self.extract_patch = patch.object(u.update, "verify_payload",
            side_effect=lambda payload, manifest, destination: real_extract(payload, manifest, destination, False))
        self.extract_patch.start()
        self.addCleanup(self.extract_patch.stop)
        self.probe_patch = patch.object(u, "probe_native")
        self.probe_patch.start()
        self.addCleanup(self.probe_patch.stop)

    def make_package(self, target=u.TARGET, link_target="build/file"):
        files = {"release.json": json.dumps({"gitRevision": target}).encode(),
                 "build/file": b"verified content", "supervisor/termux_core.sh": b"#!/bin/sh\n"}
        payload = io.BytesIO()
        with tarfile.open(fileobj=payload, mode="w:gz") as tar:
            for name, data in files.items():
                item = tarfile.TarInfo(name)
                item.size = len(data)
                tar.addfile(item, io.BytesIO(data))
            item = tarfile.TarInfo("link")
            item.type, item.linkname = tarfile.SYMTYPE, link_target
            tar.addfile(item)
        body = payload.getvalue()
        manifest = dict(format=1, packageFormat=1, version="1.0.0", revision=target,
            sourceRevision=target, platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137,
            requiredRuntime=dict(platform="android", architecture="arm64", nodeMajor=24, nodeAbi=137),
            supportedFrom=[dict(installType="prebuilt", revision=u.SOURCE)],
            database=dict(schemaFrom=0, schemaTo=0, migrations=[]),
            package=dict(format=1, sha256=sha(body), bytes=len(body),
                files=[dict(path=n, size=len(d), sha256=sha(d)) for n,d in files.items()],
                symlinks=[dict(path="link", target=link_target)]),
            storage=dict(requiredBytes=1, safetyMarginBytes=0), nativeModules=["better-sqlite3"],
            signer=dict(keyId=u.KEY_ID), releaseProvenance=dict(kind="production-managed-upgrade", keyId=u.KEY_ID))
        raw = u.update.canonical_json(manifest)
        m = self.base / "manifest"
        m.write_bytes(raw)
        sig = subprocess.check_output(["node", "-e",
            "const c=require('node:crypto'),f=require('node:fs');process.stdout.write(c.sign(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2])));",
            str(m), str(self.private)])
        path = self.root / "update/package.tar.gz"
        with tarfile.open(path, "w:gz") as tar:
            for name, data in (("manifest.json", raw), ("manifest.sig", sig), ("payload.tar.gz", body)):
                item = tarfile.TarInfo(name)
                item.size = len(data)
                tar.addfile(item, io.BytesIO(data))
        path.chmod(0o600)
        return path

    def prepared(self):
        return u.prepare(self.ctx, self.package, u.migration.digest(self.package))["id"]

    def test_prepare_and_cancel_retains_artifacts(self):
        ident = self.prepared()
        directory, _, tx = u.read_tx(self.root, ident)
        self.assertEqual(tx["phase"], "prepared")
        self.assertTrue((directory / "release/link").is_symlink())
        self.assertEqual(u.cancel(self.ctx, ident)["phase"], "cancelled")
        self.assertTrue((directory / "release").is_dir())
        self.assertFalse(u.active_transactions(self.root))

    def test_activation_checks_checkpoint_and_preserves_source(self):
        ident = self.prepared()
        calls = []
        with patch.object(u, "supervisor", side_effect=lambda r,e,root,a: calls.append(a)), \
             patch.object(u.migration, "health_check"), \
             patch.object(u.trust, "observe_supervisor_cwd", return_value=self.root / "releases" / u.TARGET):
            run = self.root / "run/core"
            run.mkdir(parents=True)
            (run / "web.pid").write_text("123 1")
            result = u.activate(self.ctx, ident)
        self.assertEqual(result["phase"], "complete")
        self.assertEqual(calls, ["stop", "start"])
        self.assertEqual((self.root / "current").resolve().name, u.TARGET)
        self.assertTrue(self.source.is_dir())
        directory, _, tx = u.read_tx(self.root, ident)
        u.migration.verify_checkpoint(directory, tx["finalCheckpoint"])

    def test_signature_and_checksum_enforced(self):
        with self.assertRaises(u.UpgradeError):
            u.prepare(self.ctx, self.package, "0" * 64)
        with patch.object(u.update, "verify_signature", side_effect=u.update.UpdateError("invalid signature")):
            with self.assertRaises(u.update.UpdateError):
                u.prepare(self.ctx, self.package, u.migration.digest(self.package))
        self.assertFalse((self.root / "current").resolve().name == u.TARGET)

    def test_wrong_target_and_unsafe_links_rejected(self):
        self.make_package(target="0" * 40)
        with self.assertRaises(u.UpgradeError):
            self.prepared()
        self.make_package(link_target="../../escape")
        with self.assertRaises(u.update.UpdateError):
            self.prepared()

    def test_tampered_stage_never_stops_service(self):
        ident = self.prepared()
        directory, _, _ = u.read_tx(self.root, ident)
        file = directory / "release/build/file"
        file.chmod(0o600)
        file.write_bytes(b"tampered")
        with patch.object(u, "supervisor") as service:
            with self.assertRaises(u.migration.MigrationError):
                u.activate(self.ctx, ident)
            service.assert_not_called()

    def test_failure_after_quiescence_requires_recovery(self):
        ident = self.prepared()
        with patch.object(u, "supervisor", side_effect=RuntimeError("stop failed")):
            with self.assertRaises(RuntimeError):
                u.activate(self.ctx, ident)
        _, _, tx = u.read_tx(self.root, ident)
        self.assertEqual(tx["phase"], "recovery-required")
        self.assertEqual((self.root / "current").resolve(), self.source)
        with self.assertRaises(u.UpgradeError):
            u.cancel(self.ctx, ident)

    def test_real_signature_rejects_untrusted_key_and_tampering(self):
        other_private = self.base / "other-private.pem"
        other_public = self.base / "other-public.pem"
        subprocess.run(["node", "-e", """
          const c=require('node:crypto'), f=require('node:fs'), k=c.generateKeyPairSync('ed25519');
          f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});
          f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}),{mode:0o600});
        """, str(other_private), str(other_public)], check=True)
        with self.assertRaises(u.update.UpdateError):
            u.update.read_outer_package(self.package, other_public)
        with tarfile.open(self.package, "r:gz") as tar:
            members = [(m.name, tar.extractfile(m).read()) for m in tar]
        damaged = self.root / "update/damaged.tar.gz"
        with tarfile.open(damaged, "w:gz") as tar:
            for name, data in members:
                if name == "manifest.sig":
                    data = bytes([data[0] ^ 1]) + data[1:]
                info = tarfile.TarInfo(name)
                info.size = len(data)
                tar.addfile(info, io.BytesIO(data))
        with self.assertRaises(u.update.UpdateError):
            u.update.read_outer_package(damaged, self.public)

    def test_tampered_link_never_stops_service(self):
        ident = self.prepared()
        directory, _, _ = u.read_tx(self.root, ident)
        link = directory / "release/link"
        link.unlink()
        link.symlink_to("../../outside")
        with patch.object(u, "supervisor") as service:
            with self.assertRaises(u.migration.MigrationError):
                u.activate(self.ctx, ident)
            service.assert_not_called()

    def test_failed_start_does_not_roll_back(self):
        ident = self.prepared()
        calls = []
        def service(release, env, root, action):
            calls.append(action)
            if action == "start":
                raise RuntimeError("startup failure")
        with patch.object(u, "supervisor", side_effect=service):
            with self.assertRaises(RuntimeError):
                u.activate(self.ctx, ident)
        _, _, tx = u.read_tx(self.root, ident)
        self.assertEqual(tx["phase"], "recovery-required")
        self.assertEqual((self.root / "current").resolve().name, u.TARGET)
        self.assertTrue(self.source.exists())
        self.assertEqual(calls, ["stop", "start"])

    def test_bootstrap_extracts_only_signed_tools(self):
        contents = {"install/" + name: ("synthetic " + name).encode() for name in bootstrap.TOOLS}
        contents["unrelated"] = b"never extracted"
        payload = io.BytesIO()
        with tarfile.open(fileobj=payload, mode="w:gz") as tar:
            for name, data in contents.items():
                member = tarfile.TarInfo(name)
                member.size = len(data)
                tar.addfile(member, io.BytesIO(data))
        body = payload.getvalue()
        manifest = {"revision": u.TARGET, "sourceRevision": u.TARGET,
                    "supportedFrom": [{"installType": "prebuilt", "revision": u.SOURCE}],
                    "signer": {"keyId": u.KEY_ID},
                    "releaseProvenance": {"kind": "production-managed-upgrade", "toolingRevision": "a" * 40},
                    "package": {"sha256": sha(body), "bytes": len(body),
                        "files": [{"path": n, "size": len(d), "sha256": sha(d)} for n,d in contents.items()]}}
        raw = u.update.canonical_json(manifest)
        mf = self.base / "bootstrap-manifest"
        mf.write_bytes(raw)
        sig = subprocess.check_output(["node", "-e",
            "const c=require('node:crypto'),f=require('node:fs');process.stdout.write(c.sign(null,f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2])));",
            str(mf), str(self.private)])
        archive = self.root / "update/bootstrap.tar.gz"
        with tarfile.open(archive, "w:gz") as tar:
            for name, data in (("manifest.json", raw), ("manifest.sig", sig), ("payload.tar.gz", body)):
                member = tarfile.TarInfo(name)
                member.size = len(data)
                tar.addfile(member, io.BytesIO(data))
        fingerprint = subprocess.check_output(["node", "-e",
            "const c=require('node:crypto'),f=require('node:fs');process.stdout.write(c.createHash('sha256').update(c.createPublicKey(f.readFileSync(process.argv[1])).export({type:'spki',format:'der'})).digest('hex'));",
            str(self.public)], text=True)
        work = self.base / "work"
        work.mkdir()
        with patch.object(bootstrap, "FINGERPRINT", fingerprint):
            tools, revision = bootstrap.extract_tools(archive, self.public, u.migration.digest(archive), work)
        self.assertEqual(revision, "a" * 40)
        self.assertEqual({p.name for p in tools.iterdir()}, set(bootstrap.TOOLS))
        with self.assertRaises(ValueError):
            bootstrap.extract_tools(archive, self.public, "0" * 64, work)

    def test_lock_symlink_is_rejected(self):
        outside = self.base / "outside"
        outside.write_text("untouched")
        (self.root / "update/update.lock").symlink_to(outside)
        with self.assertRaises(OSError):
            self.prepared()
        self.assertEqual(outside.read_text(), "untouched")

    def test_native_probe_failure_never_activates(self):
        with patch.object(u, "probe_native", side_effect=u.UpgradeError("native failure")), \
             patch.object(u, "supervisor") as service:
            with self.assertRaises(u.UpgradeError):
                self.prepared()
            service.assert_not_called()
        self.assertEqual((self.root / "current").resolve(), self.source)

    def test_changed_application_key_blocks_activation(self):
        ident = self.prepared()
        (self.config / "app-key").write_text("changed-synthetic-key-" * 4)
        with patch.object(u, "supervisor") as service:
            with self.assertRaises(u.UpgradeError):
                u.activate(self.ctx, ident)
            service.assert_not_called()

    def test_wrong_key_fingerprint_rejected(self):
        directory = self.root / "update/trusted-keys"
        directory.mkdir(mode=0o700)
        (directory / (u.KEY_ID + ".pem")).write_bytes(self.public.read_bytes())
        with self.assertRaises(u.UpgradeError):
            u.trusted_key(self.root)

if __name__ == "__main__":
    unittest.main(verbosity=2)
