"""Private Termux operation journal. Executes only commands supplied by the signed Companion."""
import fcntl
import json
import os
from pathlib import Path
import re
import signal
import stat
import subprocess
import sys
import tempfile
import time

READ_ONLY = {"ENROLL_CHECK", "UPDATE_INSPECT"}
MUTATING = {"ENROLL", "UPDATE_PREPARE", "UPDATE_ACTIVATE", "UPDATE_RECOVER"}
ALLOWED = READ_ONLY | MUTATING
ID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")


def identity(pid):
    try:
        text = Path("/proc", str(pid), "stat").read_text()
        fields = text[text.rindex(")") + 2:].split()
        return fields[19] if fields[0] != "Z" else None
    except FileNotFoundError:
        return None
    except (OSError, ValueError, IndexError):
        return "unknown"


def alive(pid, start):
    if not isinstance(pid, int) or not isinstance(start, str) or start == "unknown":
        return None
    current = identity(pid)
    return None if current == "unknown" else current == start


def group_alive(pid):
    if not isinstance(pid, int):
        return None
    try:
        os.killpg(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return None


def activity(pid):
    """Best-effort CPU/IO counters for the child tree; absence is not proof of a stall."""
    todo, seen, total = [pid], set(), []
    while todo and len(seen) < 128:
        p = todo.pop()
        if p in seen:
            continue
        seen.add(p)
        try:
            base = Path("/proc", str(p))
            text = (base / "stat").read_text()
            fields = text[text.rindex(")") + 2:].split()
            io = (base / "io").read_text().splitlines()
            counters = tuple(line for line in io if line.startswith(("rchar:", "wchar:")))
            total.append((p, fields[11], fields[12], counters))
            children = base / "task" / str(p) / "children"
            todo.extend(int(n) for n in children.read_text().split())
        except (OSError, ValueError, IndexError):
            continue
    return repr(sorted(total)) if total else None


class Journal:
    def __init__(self, root):
        self.root = Path(root)

    def ensure(self):
        self.root.mkdir(mode=0o700, exist_ok=True)
        s = self.root.lstat()
        if not stat.S_ISDIR(s.st_mode) or s.st_uid != os.geteuid() or s.st_mode & 0o077:
            raise ValueError("unsafe journal")

    def path(self, ident):
        if not ID.fullmatch(ident):
            raise ValueError("invalid identity")
        return self.root / (ident + ".json")

    def read(self, ident):
        if not self.root.exists():
            return None
        self.ensure()
        p = self.path(ident)
        if not p.exists():
            return None
        s = p.lstat()
        if not stat.S_ISREG(s.st_mode) or s.st_uid != os.geteuid() or s.st_mode & 0o077:
            raise ValueError("unsafe journal entry")
        return json.loads(p.read_text())

    def write(self, ident, data):
        fd, name = tempfile.mkstemp(prefix=".write-", dir=self.root)
        try:
            with os.fdopen(fd, "w") as f:
                json.dump(data, f, sort_keys=True)
                f.flush()
                os.fsync(f.fileno())
            os.replace(name, self.path(ident))
            fd = os.open(self.root, os.O_RDONLY)
            try:
                os.fsync(fd)
            finally:
                os.close(fd)
        finally:
            if os.path.exists(name):
                os.unlink(name)

    def lock(self):
        self.ensure()
        fd = os.open(self.root / "lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        s = os.fstat(fd)
        if not stat.S_ISREG(s.st_mode) or s.st_uid != os.geteuid() or s.st_mode & 0o077:
            os.close(fd)
            raise ValueError("unsafe lock")
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BaseException:
            os.close(fd)
            raise
        return fd

    def status(self, ident):
        record = self.read(ident)
        if record is None:
            return dict(id=ident, phase="unknown", canAcknowledge=True, canCancel=False)
        phase = record["phase"]
        can_cancel = False
        if phase in ("starting", "running"):
            parent = alive(record.get("runnerPid"), record.get("runnerStart"))
            child = alive(record.get("childPid"), record.get("childStart"))
            if phase == "starting":
                phase = "running" if parent is True else "unknown"
            elif child is False and parent is False:
                group = group_alive(record.get("childPid"))
                phase = "interrupted" if group is False else "orphaned" if group is True else "unknown"
            elif child is True and parent is False:
                phase = "orphaned"
            elif parent is not True or child is None:
                phase = "unknown"
            else:
                elapsed = time.time() - record["started"]
                quiet = time.time() - record["activityAt"]
                phase = ("overdue" if elapsed >= record["timeout"] else
                         "quiet" if quiet >= 120 else "running")
            can_cancel = child is True and record.get("command") in READ_ONLY
        return dict(id=ident, phase=phase, command=record.get("command"), exit=record.get("exit"),
                    elapsedMs=max(0, int((time.time() - record["started"]) * 1000)) if "started" in record else 0,
                    canAcknowledge=phase in ("complete", "interrupted", "acknowledged", "cancelled"),
                    canCancel=can_cancel)

    def acknowledge(self, ident):
        fd = self.lock()
        try:
            status = self.status(ident)
            if not status["canAcknowledge"]:
                return False
            # Tombstone also rejects a delayed RUN_COMMAND that has not started yet.
            old = self.read(ident) or {}
            self.write(ident, dict(old, phase="acknowledged"))
            return True
        finally:
            os.close(fd)

    def cancel(self, ident):
        record = self.read(ident)
        if not record or record.get("command") not in READ_ONLY or record["phase"] != "running":
            return False
        pid = record.get("childPid")
        if alive(pid, record.get("childStart")) is not True:
            return False
        try:
            if os.getpgid(pid) != pid:
                return False
            os.killpg(pid, signal.SIGTERM)
            return True
        except ProcessLookupError:
            return False

    def run(self, ident, command, timeout, script, label, args):
        if command not in ALLOWED or not ID.fullmatch(ident) or not 1 <= timeout <= 3600:
            return 3
        try:
            fd = self.lock()
        except BlockingIOError:
            print("reason=maintenance_busy", flush=True)
            return 75
        try:
            if self.read(ident) is not None:
                print("reason=maintenance_busy", flush=True)
                return 75
            for path in self.root.glob("*.json"):
                other = path.stem
                if not ID.fullmatch(other) or self.read(other)["phase"] in ("starting", "running"):
                    print("reason=maintenance_busy", flush=True)
                    return 75
            now = time.time()
            record = dict(phase="starting", command=command, timeout=timeout, started=now,
                          activityAt=now, runnerPid=os.getpid(), runnerStart=identity(os.getpid()))
            self.write(ident, record)
            child = subprocess.Popen(["bash", "-c", script, label, *args], start_new_session=True)
            record.update(phase="running", childPid=child.pid, childStart=identity(child.pid))
            self.write(ident, record)
            previous = None
            deadline = time.monotonic() + timeout
            while True:
                try:
                    interval = min(5, max(0.1, deadline - time.monotonic())) if command in READ_ONLY else 5
                    rc = child.wait(timeout=interval)
                    break
                except subprocess.TimeoutExpired:
                    current = activity(child.pid)
                    if current is not None and current != previous:
                        record["activityAt"] = time.time()
                    previous = current
                    self.write(ident, record)
                    if command in READ_ONLY and time.monotonic() >= deadline:
                        try:
                            os.killpg(child.pid, signal.SIGTERM)
                        except ProcessLookupError:
                            pass
                        try:
                            child.wait(timeout=10)
                        except subprocess.TimeoutExpired:
                            os.killpg(child.pid, signal.SIGKILL)
                            child.wait()
                        rc = 124
                        break
            record.update(phase="complete", exit=rc, finished=time.time())
            self.write(ident, record)
            return rc if 0 <= rc <= 255 else 1
        finally:
            os.close(fd)


def main():
    journal = Journal(Path.home() / ".offgrid-companion-maintenance")
    action, ident, *args = sys.argv[1:]
    journal.path(ident)
    if action == "run":
        command, timeout, script, label, *rest = args
        return journal.run(ident, command, int(timeout), script, label, rest)
    if action == "status":
        print(json.dumps(journal.status(ident)), flush=True)
        return 0
    if action == "ack":
        return 0 if journal.acknowledge(ident) else 75
    if action == "cancel":
        return 0 if journal.cancel(ident) else 75
    return 3


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError, TypeError):
        print("reason=maintenance_unknown", flush=True)
        sys.exit(70)
