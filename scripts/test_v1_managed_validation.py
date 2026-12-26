#!/usr/bin/env python3
"""Focused tests for synthetic-only validation fixture preparation."""
import importlib.util
from pathlib import Path
import sqlite3
import unittest

spec = importlib.util.spec_from_file_location(
    "validation", Path(__file__).with_name("termux_v1_managed_validation.py"))
validation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(validation)

class SyntheticFixtureTests(unittest.TestCase):
    def test_integer_card_dates_are_normalized_only_in_copy(self):
        with sqlite3.connect(":memory:") as original, sqlite3.connect(":memory:") as copy:
            original.execute("create table custom_service_cards(id integer primary key, created_at timestamp, updated_at timestamp)")
            original.execute("insert into custom_service_cards values(1, 1798040000000, '2026-12-25 12:00:00')")
            original.commit()
            original.backup(copy)
            self.assertEqual(validation.normalize_synthetic_card_timestamps(copy), 1)
            self.assertEqual(original.execute("select typeof(created_at) from custom_service_cards").fetchone()[0], "integer")
            self.assertEqual(copy.execute("select typeof(created_at), updated_at from custom_service_cards").fetchone(),
                             ("text", "2026-12-25 12:00:00"))

    def test_out_of_range_fixture_date_fails(self):
        with sqlite3.connect(":memory:") as copy:
            copy.execute("create table custom_service_cards(id integer primary key, created_at timestamp, updated_at timestamp)")
            copy.execute("insert into custom_service_cards values(1, 999999999999999999, null)")
            with self.assertRaises(RuntimeError):
                validation.normalize_synthetic_card_timestamps(copy)

if __name__ == "__main__":
    unittest.main(verbosity=2)
