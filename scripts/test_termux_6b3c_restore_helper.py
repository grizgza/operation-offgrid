#!/usr/bin/env python3
"""Regression guard for transaction-scoped 6B.3C restore verification."""
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
HELPER = ROOT / "scripts/termux_6b3c_approved_restore.sh"


class RestoreHelperRegressionTests(unittest.TestCase):
    def test_restore_uses_paired_checkpoint_and_captured_state(self) -> None:
        source = HELPER.read_text()
        self.assertIn("logical_state(db_live, descriptor) == logical_state(checkpoint_db, descriptor)", source)
        self.assertIn('logical_content(restored_state) == logical_content(pre_state)', source)

    def test_restore_does_not_compare_against_stale_rehearsal_baseline(self) -> None:
        source = HELPER.read_text()
        self.assertNotIn("matches_prior_baseline", source)
        self.assertNotIn('baseline["database"]', source)


if __name__ == "__main__":
    unittest.main()
