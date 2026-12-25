#!/usr/bin/env python3
"""Focused archive-order, integrity and containment tests for the updater."""
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "install"))
import offgrid_update_prototype as updater


def sha(data):
    return hashlib.sha256(data).hexdigest()


class SequentialExtraction(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="offgrid-sequential-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.payload = self.root / "payload.tar.gz"
        self.dest = self.root / "release"
        self.files = {"a/first": b"first", "b/second": b"second", "c/third": b"third"}
        self.manifest = {"package": {
            "files": [{"path": n, "size": len(b), "sha256": sha(b)} for n, b in self.files.items()],
            "symlinks": [{"path": "bin/link", "target": "../a/first"}],
        }}

    def archive(self, extra=(), link_target="../a/first", corrupt=False):
        with tarfile.open(self.payload, "w:gz") as t:
            for name in reversed(list(self.files)):
                data = self.files[name] if not corrupt or name != "b/second" else b"SECoND"
                m = tarfile.TarInfo(name); m.size = len(data)
                t.addfile(m, io.BytesIO(data))
            m = tarfile.TarInfo("bin/link"); m.type = tarfile.SYMTYPE; m.linkname = link_target
            t.addfile(m)
            for m, data in extra:
                t.addfile(m, io.BytesIO(data) if data is not None else None)

    def extract(self):
        updater.verify_payload(self.payload, self.manifest, self.dest, probe_native_modules=False)

    def test_reverse_order_uses_one_stream_without_getmembers(self):
        self.archive()
        real_open = tarfile.open
        with patch.object(updater.tarfile, "open", wraps=real_open) as opened, \
             patch.object(tarfile.TarFile, "getmembers", side_effect=AssertionError("random access")):
            self.extract()
        self.assertEqual(opened.call_count, 1)
        self.assertEqual(opened.call_args.args[1], "r|gz")
        for name, data in self.files.items():
            self.assertEqual((self.dest / name).read_bytes(), data)
        self.assertTrue((self.dest / "bin/link").is_symlink())
        self.assertEqual((self.dest / "bin/link").read_bytes(), b"first")

    def test_traversal_duplicate_and_unexpected_members_rejected(self):
        for name in ("../escape", "a/first", "unexpected"):
            with self.subTest(name=name):
                m = tarfile.TarInfo(name); m.size = 1
                self.archive(extra=[(m, b"x")])
                with self.assertRaises(updater.UpdateError):
                    self.extract()
                # Each attempt uses a distinct destination, retaining partial output.
                self.dest = self.dest.with_name(self.dest.name + "-next")

    def test_symlink_escape_and_manifest_overlap_rejected(self):
        self.archive(link_target="../../escape")
        self.manifest["package"]["symlinks"][0]["target"] = "../../escape"
        with self.assertRaises(updater.UpdateError):
            self.extract()
        self.assertFalse(self.dest.exists())
        self.manifest["package"]["symlinks"][0]["target"] = "../a/first"
        self.manifest["package"]["files"].append(self.manifest["package"]["files"][0])
        with self.assertRaises(updater.UpdateError):
            self.extract()

    def test_digest_mismatch_rejected(self):
        self.archive(corrupt=True)
        with self.assertRaises(updater.UpdateError):
            self.extract()

    def test_outer_container_is_also_single_pass(self):
        payload = b"compressed-payload"
        manifest = {"package": {"format": 1, "bytes": len(payload), "sha256": sha(payload)}}
        outer = self.root / "outer.tar.gz"
        with tarfile.open(outer, "w:gz") as t:
            for name, data in (("payload.tar.gz", payload), ("manifest.sig", b"sig"),
                               ("manifest.json", json.dumps(manifest).encode())):
                m = tarfile.TarInfo(name); m.size = len(data); t.addfile(m, io.BytesIO(data))
        real_open = tarfile.open
        with patch.object(updater, "verify_signature") as verify, \
             patch.object(updater.tarfile, "open", wraps=real_open) as opened, \
             patch.object(tarfile.TarFile, "getmembers", side_effect=AssertionError("random access")):
            result, scratch, extracted = updater.read_outer_package(outer, self.root / "public")
        self.addCleanup(__import__("shutil").rmtree, scratch, True)
        self.assertEqual(opened.call_count, 1)
        self.assertEqual(opened.call_args.args[1], "r|gz")
        self.assertEqual(result, manifest)
        self.assertEqual(extracted.read_bytes(), payload)
        verify.assert_called_once()


if __name__ == "__main__":
    unittest.main(verbosity=2)
