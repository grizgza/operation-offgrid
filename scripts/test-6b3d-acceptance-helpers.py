#!/usr/bin/env python3
"""Focused regressions for the 6B.3D journal, cache and package findings."""
import importlib.util
import pathlib
import sqlite3
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


journal = load("journal_checks", ROOT / "termux_6b3d_transaction.py")
state = load("state_checks", ROOT / "termux_6b3d_state.py")


class AcceptanceHelperTests(unittest.TestCase):
    def test_optional_migration_started_field_may_be_absent(self):
        tx = {"updateId": "tx-1", "phase": "prepared", "proposedRevision": "new-release",
              "previousRevision": "old-release", "schemaBefore": 33, "schemaAfter": 33}
        self.assertTrue(journal.validate_pre_migration_transaction(tx, "tx-1", "new-release", "old-release"))

    def test_explicit_migration_started_blocks_code_only_transition(self):
        tx = {"updateId": "tx-1", "phase": "prepared", "proposedRevision": "new-release",
              "previousRevision": "old-release", "schemaBefore": 33, "schemaAfter": 33, "migrationStarted": True}
        with self.assertRaisesRegex(ValueError, "migration has already started"):
            journal.validate_pre_migration_transaction(tx, "tx-1", "new-release", "old-release")

    def test_maps_catalog_cache_delta_is_reported_but_user_rows_stay_strict(self):
        with tempfile.TemporaryDirectory() as directory:
            db = pathlib.Path(directory) / "state.sqlite"
            connection = sqlite3.connect(db)
            connection.executescript("CREATE TABLE adonis_schema(name TEXT PRIMARY KEY); INSERT INTO adonis_schema VALUES ('001'); CREATE TABLE notes(id INTEGER PRIMARY KEY, body TEXT); INSERT INTO notes VALUES (1,'fixture');")
            connection.commit()
            before = state.database_state(db)
            connection.execute("CREATE TABLE collection_manifests(id INTEGER PRIMARY KEY, name TEXT)")
            connection.executemany("INSERT INTO collection_manifests(name) VALUES (?)", [("map-a",), ("map-b",), ("map-c",)])
            connection.commit()
            after = state.database_state(db)
            result = state.compare_states(before, after)
            self.assertTrue(result["preserved"])
            self.assertEqual(result["changedUserTables"], [])
            self.assertEqual(result["derivedCacheDeltas"]["collection_manifests"]["after"]["count"], 3)
            connection.execute("UPDATE notes SET body='changed' WHERE id=1")
            connection.commit()
            changed = state.compare_states(before, state.database_state(db))
            self.assertFalse(changed["preserved"])
            self.assertEqual(changed["changedUserTables"], ["notes"])
            connection.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
