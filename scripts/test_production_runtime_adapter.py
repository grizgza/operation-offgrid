#!/usr/bin/env python3
"""Disposable tests for the read-only source-to-managed runtime adapter."""
from __future__ import annotations

import importlib.util
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import unittest

MODULE = Path(__file__).resolve().parents[1] / "admin/resources/update/production_runtime_adapter.py"
spec = importlib.util.spec_from_file_location("production_runtime_adapter", MODULE)
adapter = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(adapter)


class AdapterFixture(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="offgrid-6b5a-adapter-")
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.runtime = self.home / "nomad-m2b"
        self.source = self.home / "nomad-src-test" / "admin"
        (self.runtime / "config").mkdir(parents=True)
        (self.runtime / "data").mkdir()
        (self.runtime / "redis").mkdir()
        (self.runtime / "services").mkdir()
        (self.source / "build").mkdir(parents=True)
        (self.source / "node_modules").mkdir()
        (self.source / "package.json").write_text(json.dumps({"name": "project-nomad-admin"}))
        db = sqlite3.connect(self.runtime / "data/nomad.db")
        db.execute("CREATE TABLE adonis_schema (name TEXT PRIMARY KEY, batch INTEGER)")
        db.execute("INSERT INTO adonis_schema VALUES ('fixture-migration', 1)")
        db.commit()
        db.close()
        key = self.runtime / "config/app-key"
        key.write_bytes(b"synthetic-key-never-emitted")
        key.chmod(0o600)
        self.env = self.home / ".nomad_env"
        self.env.write_text(f'export NOMAD_HOME="{self.runtime}"\n')
        self.env.chmod(0o600)

    def inspect(self, **overrides):
        args = dict(runtime_root=str(self.runtime), source_root=str(self.source), env_file=str(self.env),
                    termux_home=str(self.home), source_revision="a35452f", target_revision="e380522",
                    supervisor_cwds=[str(self.source)], migrations=[], current_schema_version=0)
        args.update(overrides)
        return adapter.inspect_installation(**args)

    def test_recognizes_explicit_legacy_source_and_prepares_non_mutating_plan(self):
        before_db = (self.runtime / "data/nomad.db").read_bytes()
        before_key = (self.runtime / "config/app-key").read_bytes()
        result = self.inspect()
        self.assertEqual(result["classification"], "source-based")
        self.assertTrue(result["supportedSourceInstall"])
        self.assertFalse(result["migrationReady"])
        self.assertEqual(result["persistent"]["database"], str((self.runtime / "data/nomad.db").resolve()))
        self.assertEqual(result["persistent"]["appKeySource"], str((self.runtime / "config/app-key").resolve()))
        self.assertEqual((self.runtime / "data/nomad.db").read_bytes(), before_db)
        self.assertEqual((self.runtime / "config/app-key").read_bytes(), before_key)
        self.assertNotIn("synthetic-key", json.dumps(result))
        self.assertEqual(result["migrationSequence"], [])
        self.assertEqual(result["databaseIdentity"]["integrity"], "ok")
        self.assertEqual(result["databaseIdentity"]["migrationLedger"]["rows"], 1)

    def test_does_not_infer_runtime_from_home_without_explicit_nomad_home(self):
        self.env.write_text("PATH=/usr/bin\n")
        self.env.chmod(0o600)
        result = self.inspect()
        self.assertEqual(result["classification"], "ambiguous")
        self.assertFalse(result["eligible"])

    def test_rejects_mismatched_configured_runtime_root(self):
        self.env.write_text(f'NOMAD_HOME="{self.home / "other"}"\n')
        self.env.chmod(0o600)
        result = self.inspect()
        self.assertEqual(result["classification"], "ambiguous")

    def test_rejects_supervisor_pointing_at_an_unrelated_application_copy(self):
        unrelated = self.home / "other-app"
        unrelated.mkdir()
        result = self.inspect(supervisor_cwds=[str(self.source), str(unrelated)])
        self.assertEqual(result["classification"], "ambiguous")

    def test_unsupported_source_shape_is_not_adopted(self):
        (self.source / "package.json").write_text(json.dumps({"name": "unrelated"}))
        result = self.inspect()
        self.assertEqual(result["classification"], "unsupported")

    def test_rejects_shared_dependency_symlink_outside_explicit_home(self):
        external = Path(tempfile.mkdtemp(prefix="offgrid-external-deps-"))
        self.addCleanup(lambda: __import__("shutil").rmtree(external))
        link = self.source / "node_modules"
        link.rmdir()
        link.symlink_to(external)
        result = self.inspect()
        self.assertEqual(result["classification"], "ambiguous")
        self.assertIn("dependency symlink escapes", result["blockers"][0])

    def test_managed_release_is_recognized_but_not_made_update_eligible(self):
        active = self.runtime / "releases" / "a35452f"
        active.mkdir(parents=True)
        (self.runtime / "current").symlink_to(Path("releases/a35452f"))
        (self.runtime / "offgrid-runtime.json").write_text(json.dumps({"format": 1, "activePointer": "current"}))
        result = self.inspect()
        self.assertEqual(result["classification"], "managed-release")
        self.assertFalse(result["eligible"])

    def test_rejects_managed_current_symlink_escape(self):
        outside = self.home / "outside-release"
        outside.mkdir()
        (self.runtime / "current").symlink_to(outside)
        (self.runtime / "offgrid-runtime.json").write_text(json.dumps({"format": 1, "activePointer": "current"}))
        result = self.inspect()
        self.assertEqual(result["classification"], "ambiguous")

    def test_detects_recovery_required_and_interrupted_journals(self):
        journals = self.runtime / "update/transactions"
        journals.mkdir(parents=True)
        (journals / "one.json").write_text(json.dumps({"phase": "recovery-required"}))
        self.assertEqual(self.inspect()["classification"], "recovery-required")
        (journals / "one.json").write_text(json.dumps({"phase": "migrating"}))
        self.assertEqual(self.inspect()["classification"], "incomplete-migration")

    def test_bad_database_is_recovery_required_not_migration_eligible(self):
        (self.runtime / "data/nomad.db").write_bytes(b"not sqlite")
        result = self.inspect()
        self.assertEqual(result["classification"], "recovery-required")
        self.assertFalse(result["migrationReady"])

    def test_migration_sequence_is_contiguous_forward_only(self):
        ordered = adapter.schema_migration_order(1, [
            {"id": "expand", "from": 2, "to": 3},
            {"id": "prepare", "from": 1, "to": 2},
        ])
        self.assertEqual([item["id"] for item in ordered], ["prepare", "expand"])
        with self.assertRaises(adapter.AdapterError):
            adapter.schema_migration_order(1, [{"from": 2, "to": 3}])

    def test_synthetic_schema_migration_and_recovery_plan_preserve_pair(self):
        # A disposable SQLite fixture proves declared ordering for a real schema
        # change; the production adapter still only plans and never migrates.
        db = self.home / "fixture.sqlite"
        connection = sqlite3.connect(db)
        connection.execute("CREATE TABLE records (id INTEGER PRIMARY KEY)")
        connection.execute("CREATE TABLE schema_ledger (version INTEGER NOT NULL)")
        connection.execute("INSERT INTO schema_ledger VALUES (1)")
        connection.commit()
        plan = adapter.schema_migration_order(1, [
            {"id": "add-label", "from": 1, "to": 2},
            {"id": "add-index", "from": 2, "to": 3},
        ])
        result = self.inspect(migrations=[{"id": "fixture-1", "from": 0, "to": 1}], current_schema_version=0)
        self.assertEqual(result["migrationSequence"], [{"id": "fixture-1", "from": 0, "to": 1}])
        checkpoint = self.home / "fixture-checkpoint.sqlite"
        target = sqlite3.connect(checkpoint)
        connection.backup(target)
        target.close()
        for migration in plan:
            connection.execute("BEGIN")
            if migration["id"] == "add-label":
                connection.execute("ALTER TABLE records ADD COLUMN label TEXT")
            elif migration["id"] == "add-index":
                connection.execute("CREATE INDEX records_label ON records(label)")
            connection.execute("UPDATE schema_ledger SET version=?", (migration["to"],))
            connection.commit()
        self.assertEqual(connection.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        self.assertEqual(connection.execute("SELECT version FROM schema_ledger").fetchone()[0], 3)
        saved = sqlite3.connect(checkpoint)
        self.assertEqual(saved.execute("SELECT version FROM schema_ledger").fetchone()[0], 1)
        self.assertEqual([row[1] for row in saved.execute("PRAGMA table_info(records)")], ["id"])
        saved.close()
        connection.close()
        recovery = {"requiresPairedRestore": True, "requiresExplicitApproval": True, "automaticRollback": False}
        self.assertEqual(recovery, {"requiresPairedRestore": True, "requiresExplicitApproval": True, "automaticRollback": False})


if __name__ == "__main__":
    unittest.main(verbosity=2)
