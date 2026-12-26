#!/usr/bin/env python3
"""Exercise the signed candidate's link topology using disposable file contents."""
import hashlib
import json
import os
from pathlib import Path
import posixpath
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'install'))
import offgrid_termux_migration_driver as driver


class StagedVerifier(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='offgrid-staged-verifier-')
        self.addCleanup(self.tmp.cleanup)
        self.stage = Path(self.tmp.name).resolve() / 'stage'
        self.stage.mkdir()
        fixture = json.loads((ROOT / 'scripts/fixtures/39032f8-signed-symlinks.json').read_text())
        self.links = fixture['symlinks']
        self.files = []
        targets = {posixpath.normpath(posixpath.join(posixpath.dirname(x['path']), x['target']))
                   for x in self.links}
        for target in sorted(targets):
            path = self.stage / target
            path.parent.mkdir(parents=True, exist_ok=True)
            data = ('synthetic target ' + target).encode()
            path.write_bytes(data)
            self.files.append({'path': target, 'size': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
        for link in self.links:
            path = self.stage / link['path']
            path.parent.mkdir(parents=True, exist_ok=True)
            path.symlink_to(link['target'])
        self.manifest = {'package': {'files': self.files, 'symlinks': self.links}}

    def test_signed_candidate_link_topology(self):
        self.assertEqual(len(self.links), 59)
        driver.verify_staged_release(self.stage, self.manifest)

    def test_tampered_and_missing_link(self):
        path = self.stage / self.links[0]['path']
        path.unlink()
        path.symlink_to('/etc/passwd')
        with self.assertRaises(driver.MigrationError):
            driver.verify_staged_release(self.stage, self.manifest)
        path.unlink()
        with self.assertRaises(driver.MigrationError):
            driver.verify_staged_release(self.stage, self.manifest)

    def test_signed_escape_and_link_chain_rejected(self):
        link = self.links[0]
        original = link['target']
        path = self.stage / link['path']
        for target in ('../../../../outside', '/etc/passwd', Path(self.links[1]['path']).name):
            with self.subTest(target=target):
                link['target'] = target
                path.unlink()
                path.symlink_to(target)
                with self.assertRaises(driver.MigrationError):
                    driver.verify_staged_release(self.stage, self.manifest)
        link['target'] = original

    def test_target_tampering_and_extra_file_rejected(self):
        target = self.stage / self.files[0]['path']
        target.write_bytes(b'tampered')
        with self.assertRaises(driver.MigrationError):
            driver.verify_staged_release(self.stage, self.manifest)

    def test_unexpected_files_and_hardlinks_rejected(self):
        extra = self.stage / 'unexpected'
        extra.write_text('extra')
        with self.assertRaises(driver.MigrationError):
            driver.verify_staged_release(self.stage, self.manifest)
        extra.unlink()
        os.link(self.stage / self.files[0]['path'], extra)
        with self.assertRaises(driver.MigrationError):
            driver.verify_staged_release(self.stage, self.manifest)


if __name__ == '__main__':
    unittest.main(verbosity=2)
