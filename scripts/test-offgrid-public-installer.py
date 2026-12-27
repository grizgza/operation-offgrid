#!/usr/bin/env python3
"""Small disposable tests for public payload construction and trust checks."""
import hashlib
import io
import json
from pathlib import Path
import runpy
import subprocess
import tarfile
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
BUILD = runpy.run_path(str(ROOT / "scripts/build-offgrid-public-installer.py"))

class PublicInstallerTests(unittest.TestCase):
    def make_payload(self, folder, name="build/file", link="file"):
        p = folder / "input.tar.gz"
        with tarfile.open(p, "w:gz") as tar:
            item = tarfile.TarInfo(name)
            item.size = 4
            tar.addfile(item, io.BytesIO(b"test"))
            item = tarfile.TarInfo("build/link")
            item.type, item.linkname = tarfile.SYMTYPE, link
            tar.addfile(item)
        manifest = {"package": {"files": [{"path": name, "size": 4, "sha256": hashlib.sha256(b"test").hexdigest()}],
                                "symlinks": [{"path": "build/link", "target": link}]}}
        return p, manifest

    def test_rewrap_preserves_file_and_link(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            p, manifest = self.make_payload(folder)
            out = folder / "out.tar.gz"
            BUILD["rewrap"](p, manifest, out)
            with tarfile.open(out) as tar:
                self.assertEqual(tar.extractfile(BUILD["NAME"] + "/build/file").read(), b"test")
                self.assertEqual(tar.getmember(BUILD["NAME"] + "/build/link").linkname, "file")

    def test_reject_escape_and_bad_digest(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            p, manifest = self.make_payload(folder, link="../../outside")
            with self.assertRaises(ValueError):
                BUILD["rewrap"](p, manifest, folder / "bad.tar.gz")
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            p, manifest = self.make_payload(folder)
            manifest["package"]["files"][0]["sha256"] = "0" * 64
            with self.assertRaises(ValueError):
                BUILD["rewrap"](p, manifest, folder / "bad.tar.gz")

    def test_reject_unlisted_member(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            p, manifest = self.make_payload(folder)
            manifest["package"]["files"] = []
            with self.assertRaises(ValueError):
                BUILD["rewrap"](p, manifest, folder / "bad.tar.gz")

    def test_shell_syntax(self):
        for script in (ROOT / "install/public").glob("*.sh"):
            subprocess.run(["bash", "-n", str(script)], check=True)

    def test_signature_rejects_tampering(self):
        code = """const c=require('node:crypto');const {privateKey,publicKey}=c.generateKeyPairSync('ed25519');
        const data=Buffer.from('manifest'),sig=c.sign(null,data,privateKey);
        if(!c.verify(null,data,publicKey,sig)||c.verify(null,Buffer.from('changed'),publicKey,sig))process.exit(1);"""
        subprocess.run(["node", "-e", code], check=True)

if __name__ == "__main__":
    unittest.main()
