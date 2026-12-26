#!/usr/bin/env python3
"""Disposable tests for the pinned Termux production migration driver."""
from __future__ import annotations

import hashlib
import importlib.util
import io
import json
from pathlib import Path
import os
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import types
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "install"))
import offgrid_termux_migration_driver as driver


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


class SupervisorPathCase(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="offgrid-legacy-layout-")
        self.addCleanup(self.temp.cleanup)
        self.checkout = Path(self.temp.name).resolve() / "legacy-checkout"
        self.source = self.checkout / "admin"
        self.source.mkdir(mode=0o700, parents=True)
        self.script = self.checkout / "install/termux_core.sh"
        self.script.parent.mkdir(mode=0o700)
        self.script.write_text("#!/bin/bash\nexit 0\n")
        self.script.chmod(0o600)
        pinned = patch.object(driver, "SOURCE_SUPERVISOR_SHA256", sha(self.script.read_bytes()))
        pinned.start()
        self.addCleanup(pinned.stop)

    def test_legacy_checkout_supervisor_is_used_for_lifecycle(self):
        self.assertEqual(driver.verified_supervisor(self.source), self.script)
        with patch.object(driver.subprocess, "run", return_value=types.SimpleNamespace(returncode=0)) as run:
            driver.invoke_supervisor(self.source, Path(self.temp.name) / ".nomad_env", "stop")
        self.assertEqual(run.call_args.args[0], ["bash", str(self.script), "stop"])
        self.assertEqual(run.call_args.kwargs["cwd"], self.checkout)

    def test_missing_or_invalid_supervisor_is_rejected(self):
        self.script.unlink()
        # A file under admin/ must never be accepted as a fallback.
        decoy = self.source / "install/termux_core.sh"
        decoy.parent.mkdir()
        decoy.write_text("#!/bin/bash\nexit 0\n")
        with self.assertRaises(driver.MigrationError):
            driver.verified_supervisor(self.source)
        self.script.symlink_to(decoy)
        with self.assertRaises(driver.MigrationError):
            driver.verified_supervisor(self.source)
        self.script.unlink()
        self.script.write_text("#!/bin/bash\nexit 1\n")
        self.script.chmod(0o600)
        with self.assertRaises(driver.MigrationError):
            driver.verified_supervisor(self.source)

    def test_writable_checkout_or_aliased_source_is_rejected(self):
        self.script.parent.chmod(0o777)
        with self.assertRaises(driver.MigrationError):
            driver.verified_supervisor(self.source)
        self.script.parent.chmod(0o700)
        alias = Path(self.temp.name) / "admin-alias"
        alias.symlink_to(self.source, target_is_directory=True)
        with self.assertRaises(driver.MigrationError):
            driver.verified_supervisor(alias)


class DriverCase(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="offgrid-termux-migration-")
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name).resolve()
        self.root = self.home / "nomad-m2b"
        self.source = self.home / "admin"
        self.root.mkdir(mode=0o700)
        self.source.mkdir(mode=0o700)
        (self.source / "build/bin").mkdir(parents=True)
        (self.source / "build/bin/server.js").write_text("// source\n")
        (self.source / "node_modules").mkdir()
        (self.source / "package.json").write_text(json.dumps({"name": "project-nomad-admin"}))
        (self.source / "release.json").write_text(json.dumps({"gitRevision": driver.SOURCE_REVISION}))
        (self.source / "install").mkdir()
        (self.source / "install/termux_core.sh").write_text("#!/bin/bash\nexit 0\n")
        self.env = self.home / ".nomad_env"
        self.env.write_text(f"export NOMAD_HOME='{self.root}'\nexport DB_FILENAME='{self.root}/data/nomad.db'\nexport PORT='8080'\n")
        self.env.chmod(0o600)
        (self.root / "config").mkdir(mode=0o700)
        (self.root / "config/runtime.env").write_text("TEST_SETTING=kept\n")
        self.db = self.root / "data/nomad.db"
        self.db.parent.mkdir(mode=0o700)
        con = sqlite3.connect(self.db)
        con.execute("CREATE TABLE adonis_schema (id TEXT PRIMARY KEY)")
        con.execute("INSERT INTO adonis_schema VALUES ('baseline')")
        con.commit()
        con.close()
        self.update = self.root / "update"
        self.incoming = self.update / "incoming"
        self.incoming.mkdir(mode=0o700, parents=True)
        self.key_id = "offgrid-prod-test-key"
        self.private = self.home / "test-private.pem"
        self.public = self.home / "trusted-public.pem"
        js = "const c=require('node:crypto'),f=require('node:fs');const k=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}));f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}));"
        subprocess.run(["node", "-e", js, str(self.private), str(self.public)], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.ctx = {"home": self.home, "root": self.root, "env": self.env, "source": self.source,
                    "key": self.public, "observedCwds": [str(self.source)]}
        self.events: list[str] = []
        self.patches = [
            patch.object(driver, "production_context", return_value=(self.ctx, self.public)),
            patch.object(driver, "live_state", side_effect=self.fake_live_state),
            patch.object(driver.trust, "verify_production_package", side_effect=self.verify_signature),
            patch.object(driver, "invoke_supervisor", side_effect=lambda source, env, action: self.events.append(action)),
            patch.object(driver, "health_check", side_effect=lambda env: None),
        ]
        for item in self.patches:
            item.start()
            self.addCleanup(item.stop)

    def fake_live_state(self, ctx):
        with sqlite3.connect(f"file:{self.db}?mode=ro", uri=True) as con:
            schema = int(con.execute("PRAGMA user_version").fetchone()[0])
            count = con.execute('SELECT COUNT(*) FROM "adonis_schema"').fetchone()[0]
        return self.db, self.root / "config", driver.trust.read_env(self.env), schema, f"ledger:{count}"

    def verify_signature(self, archive, key_id, **context):
        self.assertEqual(key_id, self.key_id)
        manifest, scratch, payload = driver.updater.read_outer_package(Path(archive), self.public)
        self.addCleanup(__import__("shutil").rmtree, scratch, True)
        return {"valid": True, "revision": manifest["revision"], "packageSha256": driver.digest(Path(archive))}

    def make_package(self, name="candidate.tar.gz", *, revision=None, provenance="production-candidate"):
        payload_path = self.home / "payload.tar.gz"
        payload_files = {
            "release.json": json.dumps({"gitRevision": revision or driver.TARGET_REVISION}).encode(),
            "build/bin/server.js": b"// candidate\n",
            "node_modules/fixture/index.js": b"module.exports = true\n",
        }
        records = [{"path": path, "size": len(data), "sha256": sha(data)} for path, data in payload_files.items()]
        with tarfile.open(payload_path, "w:gz") as archive:
            for path, data in payload_files.items():
                info = tarfile.TarInfo(path)
                info.size = len(data)
                archive.addfile(info, io.BytesIO(data))
        payload_bytes = payload_path.read_bytes()
        manifest = {"format": 1, "packageFormat": 1, "version": "test", "revision": revision or driver.TARGET_REVISION,
            "sourceRevision": driver.SOURCE_REVISION, "platform": "android", "architecture": "arm64",
            "nodeMajor": 24, "nodeAbi": 137,
            "requiredRuntime": {"platform": "android", "architecture": "arm64", "nodeMajor": 24, "nodeAbi": 137},
            "supportedFrom": [{"installType": "source", "revision": driver.SOURCE_REVISION}],
            "database": {"schemaFrom": 0, "schemaTo": 0, "migrations": []},
            "package": {"format": 1, "bytes": len(payload_bytes), "sha256": sha(payload_bytes), "files": records, "symlinks": []},
            "storage": {"requiredBytes": 32 * 1024 * 1024, "safetyMarginBytes": 0}, "nativeModules": [],
            "optionalServices": {"preserve": True},
            "releaseProvenance": {"kind": provenance, "keyId": self.key_id},
            "signer": {"keyId": self.key_id}}
        manifest_bytes = (json.dumps(manifest, sort_keys=True, separators=(",", ":")) + "\n").encode()
        manifest_path, signature_path = self.home / "manifest.json", self.home / "manifest.sig"
        manifest_path.write_bytes(manifest_bytes)
        sign = "const c=require('node:crypto'),f=require('node:fs');f.writeFileSync(process.argv[1],c.sign(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3])));"
        subprocess.run(["node", "-e", sign, str(signature_path), str(manifest_path), str(self.private)], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        destination = self.incoming / name
        with tarfile.open(destination, "w:gz") as outer:
            for file, member in ((manifest_path, "manifest.json"), (signature_path, "manifest.sig"), (payload_path, "payload.tar.gz")):
                outer.add(file, arcname=member, recursive=False)
        destination.chmod(0o600)
        return destination

    def args(self, package=None, confirm=None, update_id=None):
        return types.SimpleNamespace(home=str(self.home), runtime_root=str(self.root), environment_file=str(self.env),
            source_admin=str(self.source), supervisor_pid=[1234], key_id=self.key_id,
            package=str(package) if package else None, confirm=confirm, update_id=update_id)

    def test_prepare_requires_confirmation_before_staging(self):
        package = self.make_package()
        with self.assertRaises(driver.MigrationError):
            driver.prepare(self.args(package, "no"))
        self.assertFalse((self.root / "update/transactions").exists())

    def test_signed_target_binding_and_extraction_prepare_paired_checkpoint(self):
        package = self.make_package()
        result = driver.prepare(self.args(package, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        self.assertEqual(result["phase"], "prepared")
        tx_path, tx = driver.read_transaction(self.root, result["updateId"])
        self.assertTrue((self.root / tx["stagePath"] / "build/bin/server.js").is_file())
        self.assertEqual(tx["checkpoint"]["schemaVersion"], 0)
        driver.verify_checkpoint(tx_path.parent, tx["checkpoint"])

    def test_wrong_candidate_and_isolated_provenance_rejected(self):
        wrong = self.make_package("wrong.tar.gz", revision="85f4c82")
        with self.assertRaises(driver.MigrationError):
            driver.prepare(self.args(wrong, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        isolated = self.make_package("isolated.tar.gz", provenance="isolated-test-signature")
        with self.assertRaises(driver.MigrationError):
            driver.prepare(self.args(isolated, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        self.assertFalse((self.root / "update/transactions").exists())

    def test_activation_success_records_checkpoint_and_pointer(self):
        package = self.make_package()
        prepared = driver.prepare(self.args(package, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        result = driver.activate(self.args(confirm=f"ACTIVATE {prepared['updateId']}", update_id=prepared["updateId"]))
        self.assertEqual(result["phase"], "complete")
        self.assertEqual((self.root / "current").resolve(), self.root / "releases" / driver.TARGET_REVISION)
        _, tx = driver.read_transaction(self.root, prepared["updateId"])
        self.assertTrue(tx["finalCheckpoint"])
        self.assertEqual(self.events, ["stop", "start"])

    def test_explicit_pre_activation_cancel_retains_transaction_artifacts(self):
        package = self.make_package()
        prepared = driver.prepare(self.args(package, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        result = driver.cancel(self.args(confirm=f"CANCEL {prepared['updateId']}", update_id=prepared["updateId"]))
        self.assertEqual(result["phase"], "cancelled")
        self.assertTrue((self.root / "update/transactions" / prepared["updateId"] / "signed-package.tar.gz").is_file())
        self.assertFalse((self.root / "current").exists())

    def test_interrupted_extraction_records_failure_and_releases_lock(self):
        package = self.make_package()
        with patch.object(driver.updater, "verify_payload", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt):
                driver.prepare(self.args(package, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        journals = list((self.root / "update/transactions").glob("*/transaction.json"))
        self.assertEqual(len(journals), 1)
        self.assertEqual(json.loads(journals[0].read_text())["phase"], "failed-preparation")
        self.assertFalse(driver.active_transaction(self.root))
        fd = driver.acquire_lock(self.root)
        os.close(fd)
        self.assertFalse((self.root / "current").exists())
        self.assertEqual(self.events, [])

    def test_reconcile_revalidates_retained_stage_without_starting_services(self):
        package = self.make_package()
        prepared = driver.prepare(self.args(package, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        txid = prepared["updateId"]
        path, tx = driver.read_transaction(self.root, txid)
        tx.update(phase="failed-preparation", failureType="MigrationError")
        driver.atomic_json(path, tx)
        result = driver.reconcile(self.args(confirm=f"RECONCILE {txid}", update_id=txid))
        self.assertEqual(result["phase"], "prepared")
        self.assertEqual(self.events, [])
        _, saved = driver.read_transaction(self.root, txid)
        self.assertEqual(saved["reconciliation"]["previousPhase"], "failed-preparation")
        self.assertEqual(saved["checkpoint"], tx["checkpoint"])
        self.assertFalse((self.root / "current").exists())

    def test_reconcile_rejects_interruption_and_tampered_stage(self):
        package = self.make_package()
        prepared = driver.prepare(self.args(package, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        txid = prepared["updateId"]
        path, tx = driver.read_transaction(self.root, txid)
        tx.update(phase="failed-preparation", failureType="MigrationError", serviceInterrupted=True)
        driver.atomic_json(path, tx)
        args = self.args(confirm=f"RECONCILE {txid}", update_id=txid)
        with self.assertRaises(driver.MigrationError):
            driver.reconcile(args)
        tx["serviceInterrupted"] = False
        driver.atomic_json(path, tx)
        target = self.root / tx["stagePath"] / "build/bin/server.js"
        target.chmod(0o600)
        target.write_text("tampered")
        with self.assertRaises(driver.MigrationError):
            driver.reconcile(args)
        self.assertEqual(driver.read_transaction(self.root, txid)[1]["phase"], "failed-preparation")
        self.assertEqual(self.events, [])

    def test_post_switch_failure_is_recovery_required_without_auto_rollback(self):
        package = self.make_package()
        prepared = driver.prepare(self.args(package, f"PREPARE {driver.SOURCE_REVISION[:7]} TO {driver.TARGET_REVISION[:7]}"))
        with patch.object(driver, "health_check", side_effect=[None, driver.MigrationError("synthetic health failure")]):
            with self.assertRaises(driver.MigrationError):
                driver.activate(self.args(confirm=f"ACTIVATE {prepared['updateId']}", update_id=prepared["updateId"]))
        _, tx = driver.read_transaction(self.root, prepared["updateId"])
        self.assertEqual(tx["phase"], "recovery-required")
        self.assertEqual((self.root / "current").resolve(), self.root / "releases" / driver.TARGET_REVISION)
        self.assertEqual(self.events, ["stop", "start", "stop"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
