#!/usr/bin/env python3
"""Exercise the fixed shell probe against disposable synthetic paths."""
import json
import os
import hashlib
from pathlib import Path
import subprocess
import tempfile
import unittest

PROBE = Path(__file__).resolve().parents[1] / "app/src/main/assets/probe.sh"
PIN = "64b12ebc5291688625337f70b861696c4598a951d1f4e173c9658bd8a43d8584"

class ProbeFixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name).resolve()
        self.bin = self.home / "bin"
        self.bin.mkdir()
        self.root = self.home / "fixture-root"
        self.rev = "a" * 40
        self.release = self.root / "releases" / self.rev
        self.release.mkdir(parents=True)
        (self.release / "release.json").write_text(json.dumps({"gitRevision": self.rev, "applicationVersion": "1.0.0"}))
        (self.root / "current").symlink_to(self.release)
        self.command("offgrid", '#!/bin/sh\nroot="$HOME/fixture-root"\nexit 99\n')
        self.command("sha256sum", f"#!/bin/sh\necho '{PIN}  launcher'\n")
        self.env = dict(os.environ, HOME=str(self.home), PREFIX="/data/data/com.termux/files/usr",
                        PATH=str(self.bin) + os.pathsep + os.environ["PATH"])
    def tearDown(self):
        self.tmp.cleanup()
    def command(self, name, text):
        p = self.bin / name
        p.write_text(text)
        p.chmod(0o755)
    def run_probe(self):
        return subprocess.check_output(["bash", str(PROBE)], env=self.env, text=True)
    def test_verified_identity_without_executing_launcher(self):
        result = self.run_probe()
        self.assertIn("installed=yes", result)
        self.assertIn("version=1.0.0", result)
        self.assertIn("managed=unknown", result)
        self.assertFalse((self.root / "run").exists())
    def test_reboot_stale_records_are_stopped_without_removal(self):
        run = self.root / "run/core"
        run.mkdir(parents=True)
        for role in ("redis", "web", "worker", "watchdog"):
            (run / (role + ".pid")).write_text("99999999 12345\n")
        self.assertIn("managed=stopped", self.run_probe())
        self.assertEqual(len(list(run.glob("*.pid"))), 4)

    def test_reused_pid_is_stale_but_live_record_prevents_stopped(self):
        run = self.root / "run/core"
        run.mkdir(parents=True)
        proc = self.home / "proc"
        (proc / "123").mkdir(parents=True)
        # Linux stat fields after the command name begin with state.
        (proc / "123/stat").write_text("123 (process) " + " ".join(["S"] + ["0"] * 18 + ["42"]) + "\n")
        script = self.home / "probe-proc.sh"
        script.write_text(PROBE.read_text().replace("/proc/$pid", str(proc) + "/$pid"))
        def run_probe():
            return subprocess.check_output(["bash", str(script)], env=self.env, text=True)
        record = run / "redis.pid"
        record.write_text("123 41\n")
        self.assertIn("managed=stopped", run_probe())
        record.write_text("123 42\n")
        self.assertIn("managed=unknown", run_probe())
        (proc / "123/stat").unlink()
        self.assertIn("managed=unknown", run_probe())

    def test_verified_partial_requires_web_and_redis(self):
        run = self.root / "run/core"
        run.mkdir(parents=True)
        proc = self.home / "proc"
        for pid in (123, 124):
            (proc / str(pid)).mkdir(parents=True)
            (proc / str(pid) / "stat").write_text(
                f"{pid} (process) " + " ".join(["S"] + ["0"] * 18 + ["42"]) + "\n")
        (proc / "124/cwd").symlink_to(self.release)
        (run / "redis.pid").write_text("123 42\n")
        (run / "web.pid").write_text("124 42\n")
        script = self.home / "probe-partial.sh"
        script.write_text(PROBE.read_text().replace("/proc/$pid", str(proc) + "/$pid"))
        def run_probe():
            return subprocess.check_output(["bash", str(script)], env=self.env, text=True)
        self.assertIn("managed=partial", run_probe())
        self.assertIn("webidentity=124:42", run_probe())
        (run / "worker.pid").write_text("invalid\n")
        self.assertIn("managed=unknown", run_probe())
        (run / "worker.pid").unlink()
        (proc / "124/cwd").unlink()
        (proc / "124/cwd").symlink_to(self.home)
        self.assertIn("managed=unknown", run_probe())

    def test_invalid_records_remain_unknown(self):
        run = self.root / "run/core"
        run.mkdir(parents=True)
        (run / "web.pid").write_text("invalid\n")
        self.assertIn("managed=unknown", self.run_probe())

    def test_control_requires_matching_supervisor(self):
        launcher = self.bin / "offgrid"
        core = self.release / "supervisor/termux_core.sh"
        core.parent.mkdir()
        core.write_text("reviewed supervisor")
        sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
        script = self.home / "probe.sh"
        script.write_text(PROBE.read_text().replace(PIN, sha(launcher)).replace(
            "6dd3294842e14d2e91b19c27ec678af839d7701fc6cf68225371f77d91a090ec", sha(core)))
        (self.bin / "sha256sum").unlink()
        def run():
            return subprocess.check_output(["bash", str(script)], env=self.env, text=True)
        self.assertIn("control=verified", run())
        core.write_text("modified supervisor")
        self.assertIn("control=unsupported", run())

    def test_managed_legacy_environment_port_fallback(self):
        launcher = self.bin / "offgrid"
        digest = hashlib.sha256(launcher.read_bytes()).hexdigest()
        (self.bin / "sha256sum").unlink()
        (self.home / ".offgrid-command-root").write_text(str(self.root) + "\n")
        (self.home / ".nomad_env").write_text("export PORT='9090'\n")
        script = self.home / "probe-managed.sh"
        script.write_text(PROBE.read_text().replace(
            "42dc5dec1119a1537a4eae17bd16af5bf755f69944d718611a496e00a9ad6e08", digest))
        result = subprocess.check_output(["bash", str(script)], env=self.env, text=True)
        self.assertIn("port=9090", result)
        self.assertIn("installed=yes", result)

    def test_listener_uses_configured_port(self):
        (self.home / ".nomad_env").write_text("PORT=9090\n")
        self.command("ss", "#!/bin/sh\necho 'LISTEN 0 128 0.0.0.0:9090 0.0.0.0:*'\n")
        result = self.run_probe()
        self.assertIn("port=9090", result)
        self.assertIn("listener=wildcard", result)
        self.command("ss", "#!/bin/sh\necho 'LISTEN 0 128 127.0.0.1:8080 0.0.0.0:*'\n")
        self.assertIn("listener=unknown", self.run_probe())

    def test_rejects_unknown_launcher(self):
        self.command("sha256sum", "#!/bin/sh\necho invalid\n")
        self.assertIn("probe=identity_unknown", self.run_probe())
    def test_rejects_pointer_escape(self):
        (self.root / "current").unlink()
        (self.root / "current").symlink_to(self.home)
        self.assertIn("probe=identity_unknown", self.run_probe())
    def test_rejects_unrecognized_environment(self):
        self.env["PREFIX"] = "/not-termux"
        self.assertEqual(self.run_probe().strip(), "probe=unsupported")

if __name__ == "__main__":
    unittest.main()
