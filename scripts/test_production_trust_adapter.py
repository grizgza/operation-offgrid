#!/usr/bin/env python3
"""Focused disposable tests for production update trust/path validation."""
from __future__ import annotations

import importlib.util
import io
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import unittest

MODULE = Path(__file__).resolve().parents[1] / "install/offgrid_production_trust_adapter.py"
spec = importlib.util.spec_from_file_location("offgrid_production_trust_adapter", MODULE)
adapter = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(adapter)


class TrustFixture(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="offgrid-6b-final-trust-")
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name).resolve()
        self.root = self.home / "nomad-m2b"
        self.root.mkdir(mode=0o700)
        self.update = self.root / "update"
        self.trust = self.update / "trusted-keys"
        self.trust.mkdir(mode=0o700, parents=True)
        self.update.chmod(0o700)
        self.trust.chmod(0o700)
        self.source = self.home / "nomad-src-production" / "admin"
        self.source.mkdir(mode=0o700, parents=True)
        (self.source / "package.json").write_text(json.dumps({"name": "project-nomad-admin"}))
        self.env = self.home / ".nomad_env"
        self.env.write_text(f'export NOMAD_HOME="{self.root}"\n')
        self.env.chmod(0o600)
        self.key_id = "offgrid-prod-test-key"
        self.key = self.trust / f"{self.key_id}.pem"
        self.private = self.home / "synthetic-test-private.pem"
        self.make_keypair(self.private, self.key)
        self.context = dict(runtime_root=str(self.root), environment_file=str(self.env),
                            termux_home=str(self.home), source_admin=str(self.source),
                            supervisor_cwds=[str(self.source)])

    def make_keypair(self, private: Path, public: Path):
        js = "const c=require('node:crypto'),f=require('node:fs');const k=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}),{mode:0o600});"
        subprocess.run(["node", "-e", js, str(private), str(public)], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def package(self, path: Path, *, signer: str | None = None, tamper_signature=False):
        payload = b"synthetic package payload"
        manifest = {"format": 1, "packageFormat": 1, "version": "test", "revision": "39032f8",
                    "sourceRevision": "a35452f", "platform": "android", "architecture": "arm64",
                    "nodeMajor": 24, "nodeAbi": 137, "signer": {"keyId": signer or self.key_id},
                    "package": {"format": 1, "bytes": len(payload),
                                "sha256": __import__("hashlib").sha256(payload).hexdigest()}}
        manifest_bytes = (json.dumps(manifest, sort_keys=True, separators=(",", ":")) + "\n").encode()
        unsigned = self.home / "manifest.json"
        signature = self.home / "manifest.sig"
        unsigned.write_bytes(manifest_bytes)
        js = "const c=require('node:crypto'),f=require('node:fs');f.writeFileSync(process.argv[1],c.sign(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3])));"
        subprocess.run(["node", "-e", js, str(signature), str(unsigned), str(self.private)], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        signature_bytes = signature.read_bytes()
        if tamper_signature:
            signature_bytes = bytes([signature_bytes[0] ^ 1]) + signature_bytes[1:]
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with tarfile.open(path, "w:gz") as archive:
            for name, content in (("manifest.json", manifest_bytes), ("manifest.sig", signature_bytes),
                                  ("payload.tar.gz", payload)):
                info = tarfile.TarInfo(name)
                info.size = len(content)
                archive.addfile(info, io.BytesIO(content))
        path.chmod(0o600)

    def test_valid_production_context_and_signed_package(self):
        package = self.update / "incoming" / "candidate.tar.gz"
        self.package(package)
        result = adapter.verify_production_package(str(package), self.key_id, **self.context)
        self.assertTrue(result["valid"])
        self.assertEqual(result["revision"], "39032f8")
        self.assertEqual(result["activation"], "not performed")

    def test_rejects_wrong_runtime_environment_identity(self):
        self.env.write_text(f'NOMAD_HOME="{self.home / "other"}"\n')
        self.env.chmod(0o600)
        with self.assertRaises(adapter.TrustError):
            adapter.validate_production_context(key_id=self.key_id, **self.context)

    def test_rejects_mismatched_supervisor_and_missing_supervisor_identity(self):
        with self.assertRaises(adapter.TrustError):
            adapter.validate_production_context(key_id=self.key_id,
                **{**self.context, "supervisor_cwds": [str(self.home)]})
        with self.assertRaises(adapter.TrustError):
            adapter.validate_production_context(key_id=self.key_id,
                **{**self.context, "supervisor_cwds": []})

    def test_rejects_test_signer_namespace(self):
        with self.assertRaises(adapter.TrustError):
            adapter.validate_production_context(key_id="6b3a-test-key", **self.context)

    def test_rejects_missing_key_and_symlinked_trust_path(self):
        self.key.unlink()
        with self.assertRaises(adapter.TrustError):
            adapter.validate_production_context(key_id=self.key_id, **self.context)
        external = self.home / "external-trust"
        external.mkdir(mode=0o700)
        (self.update / "trusted-keys").rmdir()
        (self.update / "trusted-keys").symlink_to(external)
        with self.assertRaises(adapter.TrustError):
            adapter.validate_production_context(key_id=self.key_id, **self.context)

    def test_rejects_unsafe_trust_permissions(self):
        self.trust.chmod(0o755)
        with self.assertRaises(adapter.TrustError):
            adapter.validate_production_context(key_id=self.key_id, **self.context)

    def test_rejects_test_signer_material_in_production_trust_directory(self):
        (self.trust / "6b3a-test-key.pem").write_text("not a production key")
        with self.assertRaises(adapter.TrustError):
            adapter.validate_production_context(key_id=self.key_id, **self.context)

    def test_reads_supervisor_identity_from_procfs(self):
        proc = self.home / "proc-fixture" / "4242"
        proc.mkdir(parents=True)
        executable = self.home / "node"
        executable.write_bytes(b"fixture")
        (proc / "exe").symlink_to(executable)
        (proc / "cwd").symlink_to(self.source)
        (proc / "cmdline").write_bytes(b"node\0build/bin/server.js\0")
        self.assertEqual(adapter.observe_supervisor_cwd(4242, str(proc.parent)), self.source)
        (proc / "cmdline").write_bytes(b"node\0unrelated.js\0")
        with self.assertRaises(adapter.TrustError):
            adapter.observe_supervisor_cwd(4242, str(proc.parent))

    def test_rejects_untrusted_and_tampered_signatures(self):
        package = self.update / "incoming" / "untrusted.tar.gz"
        self.package(package, signer="offgrid-prod-other-key")
        with self.assertRaises(Exception):
            adapter.verify_production_package(str(package), self.key_id, **self.context)
        tampered = self.update / "incoming" / "tampered.tar.gz"
        self.package(tampered, tamper_signature=True)
        with self.assertRaises(Exception):
            adapter.verify_production_package(str(tampered), self.key_id, **self.context)
        unsigned = self.update / "incoming" / "unsigned.tar.gz"
        with tarfile.open(unsigned, "w:gz") as archive:
            for name, content in (("manifest.json", b"{}\n"), ("payload.tar.gz", b"payload")):
                info = tarfile.TarInfo(name)
                info.size = len(content)
                archive.addfile(info, io.BytesIO(content))
        unsigned.chmod(0o600)
        with self.assertRaises(Exception):
            adapter.verify_production_package(str(unsigned), self.key_id, **self.context)


if __name__ == "__main__":
    unittest.main(verbosity=2)
