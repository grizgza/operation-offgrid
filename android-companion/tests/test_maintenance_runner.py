"""Isolated maintenance journal tests. macOS uses simulated /proc identities."""
import importlib.util
import multiprocessing
import os
from pathlib import Path
import shlex
import signal
import tempfile
import time
import unittest

PATH = Path(__file__).resolve().parents[1] / "app/src/main/assets/maintenance_runner.py"
spec = importlib.util.spec_from_file_location("maintenance_runner", PATH)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
if not Path("/proc/self/stat").exists():
    def identity(pid):
        try:
            os.kill(pid, 0)
            return "fixture"
        except ProcessLookupError:
            return None
    m.identity = identity
    m.activity = lambda pid: str(int(time.monotonic()))
ctx = multiprocessing.get_context("fork")


def run(root, ident, command, timeout, script):
    result = m.Journal(root).run(ident, command, timeout, script, "fixture", [])
    raise SystemExit(result)


class RunnerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name) / "journal"
        self.j = m.Journal(self.root)
        self.id = "11111111-1111-4111-8111-111111111111"
        self.other = "22222222-2222-4222-8222-222222222222"

    def start(self, command="ENROLL_CHECK", timeout=30, script="sleep 2"):
        p = ctx.Process(target=run, args=(self.root, self.id, command, timeout, script))
        p.start()
        self.addCleanup(lambda: p.is_alive() and (p.terminate(), p.join(5)))
        end = time.monotonic() + 5
        while time.monotonic() < end:
            record = self.j.read(self.id)
            if record and record.get("phase") == "running":
                return p
            time.sleep(.02)
        self.fail("runner did not start")

    def test_completion_survives_missing_callback_and_duplicate_is_blocked(self):
        p = self.start()
        self.assertIn(self.j.status(self.id)["phase"], ("running", "quiet"))
        self.assertEqual(self.j.run(self.other, "ENROLL", 30, "exit 0", "fixture", []), 75)
        p.join(5)
        self.assertEqual(p.exitcode, 0)
        self.assertEqual(self.j.status(self.id)["phase"], "complete")
        self.assertTrue(self.j.acknowledge(self.id))
        self.assertEqual(self.j.run(self.id, "ENROLL", 30, "exit 0", "fixture", []), 75)

    def test_delayed_dispatch_cannot_run_after_acknowledgment(self):
        self.assertEqual(self.j.status(self.id)["phase"], "unknown")
        self.assertTrue(self.j.acknowledge(self.id))
        self.assertEqual(self.j.run(self.id, "ENROLL", 30, "exit 0", "fixture", []), 75)

    def test_read_only_cancel_and_timeout(self):
        p = self.start(script="sleep 60")
        self.assertTrue(self.j.cancel(self.id))
        p.join(5)
        self.assertFalse(p.is_alive())
        self.assertTrue(self.j.status(self.id)["canAcknowledge"])
        self.assertTrue(self.j.acknowledge(self.id))
        self.assertEqual(self.j.run(self.other, "UPDATE_INSPECT", 1, "sleep 60", "fixture", []), 124)

    def test_mutation_is_never_cancelled(self):
        p = self.start(command="ENROLL", script="sleep 2")
        self.assertFalse(self.j.cancel(self.id))
        p.join(5)
        self.assertEqual(self.j.status(self.id)["exit"], 0)

    def test_quiet_overdue_and_interrupted_are_distinct(self):
        now = time.time()
        self.j.ensure()
        record = dict(phase="running", command="ENROLL", timeout=300, started=now-150,
                      activityAt=now-130, runnerPid=os.getpid(), runnerStart=m.identity(os.getpid()),
                      childPid=os.getpid(), childStart=m.identity(os.getpid()))
        self.j.write(self.id, record)
        self.assertEqual(self.j.status(self.id)["phase"], "quiet")
        record["timeout"] = 100
        self.j.write(self.id, record)
        self.assertEqual(self.j.status(self.id)["phase"], "overdue")
        record.update(runnerPid=99999999, childPid=99999999)
        self.j.write(self.id, record)
        self.assertEqual(self.j.status(self.id)["phase"], "interrupted")
        self.assertTrue(self.j.acknowledge(self.id))

    def test_interrupted_start_fails_closed(self):
        self.j.ensure()
        self.j.write(self.id, dict(phase="starting", command="ENROLL", runnerPid=99999999,
                                   runnerStart="fixture", started=time.time()))
        self.assertEqual(self.j.status(self.id)["phase"], "unknown")
        self.assertFalse(self.j.acknowledge(self.id))
        self.assertEqual(self.j.run(self.other, "ENROLL", 30, "exit 0", "fixture", []), 75)

    def test_eligibility_exceeding_thirty_seconds(self):
        if os.environ.get("OFFGRID_LONG_TEST") != "1":
            self.skipTest("Enable OFFGRID_LONG_TEST for the 32-second qualification")
        progress = Path(self.tmp.name) / "progress"
        script = "for i in $(seq 1 32); do printf x >> " + shlex.quote(str(progress)) + "; sleep 1; done"
        p = self.start(timeout=45, script=script)
        time.sleep(31)
        self.assertIn(self.j.status(self.id)["phase"], ("running", "quiet"))
        p.join(10)
        self.assertEqual(p.exitcode, 0)
        self.assertEqual(self.j.status(self.id)["phase"], "complete")
        self.assertEqual(progress.stat().st_size, 32)


if __name__ == "__main__":
    unittest.main()
