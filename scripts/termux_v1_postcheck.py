#!/usr/bin/env python3
"""Read-only checks of the completed, authorized v1 production transaction."""
import hashlib
import json
import os
from pathlib import Path
import sys

HOME = Path.home().resolve(strict=True)
ROOT = HOME / "nomad-m2b"
TOOLS = "c24d99674a3b88246b15ba7be86bc694913ce44c"
TARGET = "3a9bd838cfa97c404f3c8becd44e483dbbc8450c"
SOURCE = "39032f83a24bffdc21ccaec3dfd79b0011860a84"
TX = "e9c3b4d253fe4dfd8415e4a31191c5fc"

def check(condition, message):
    if not condition:
        raise RuntimeError(message)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def main():
    check(os.environ.get("PREFIX") == "/data/data/com.termux/files/usr", "Termux required")
    for name in list(os.environ):
        if name.startswith(("NOMAD_", "DB_", "REDIS_")) or name in ("APP_KEY", "PORT", "HOST", "NODE_OPTIONS"):
            os.environ.pop(name, None)
    sys.dont_write_bytecode = True
    tools = ROOT / "update" / ("managed-tools-" + TOOLS)
    check(tools.resolve(strict=True) == tools, "unsafe tools path")
    check(digest(tools / "offgrid_managed_upgrade.py") ==
          "7855e1bc5523528eed25a50e48e4314eab15e07f7bc03583a7ef3f4fee47e0c7", "driver fingerprint mismatch")
    sys.path.insert(0, str(tools))
    import offgrid_managed_upgrade as u
    txdir, _, tx = u.read_tx(ROOT, TX)
    check(tx["phase"] == "complete", "transaction not complete")
    for label in ("checkpoint", "finalCheckpoint"):
        u.migration.verify_checkpoint(txdir, tx[label])
    final = txdir.parent.parent / tx["finalCheckpoint"]["path"]
    for entry in tx["finalCheckpoint"]["configFiles"]:
        label = entry["label"]
        if label == "persistent-environment":
            path = HOME / ".nomad_env"
        elif label.startswith("runtime-config/"):
            rel = Path(label).relative_to("runtime-config")
            check(".." not in rel.parts, "unsafe config reference")
            path = ROOT / "config" / rel
        else:
            raise RuntimeError("unknown config entry")
        check(path.is_file() and not path.is_symlink() and digest(path) == entry["sha256"],
              "configuration differs from final checkpoint")
    release = ROOT / "releases" / TARGET
    check((ROOT / "current").resolve(strict=True) == release, "pointer mismatch")
    check(u.trust.observe_supervisor_cwd(int((ROOT / "run/core/web.pid").read_text().split()[0])) == release,
          "running process mismatch")
    check(json.loads((release / "release.json").read_text())["gitRevision"] == TARGET, "release mismatch")
    check((ROOT / "releases" / SOURCE / "release.json").is_file(), "previous release missing")
    env = u.trust.read_env(HOME / ".nomad_env")
    check(u.database_state(Path(env.get("DB_FILENAME", str(ROOT / "data/nomad.db")))) == (tx["schema"], tx["ledger"]), "database mismatch")
    check(u.app_key_fingerprint(ROOT / "config", env) == tx["appKeyFingerprint"], "key mismatch")
    u.trusted_key(ROOT)
    u.migration.health_check(env)
    check(digest(txdir / "signed-package.tar.gz") == tx["packageSha256"], "package mismatch")
    print(json.dumps({"result": "PASS", "revision": TARGET, "tooling": TOOLS, "transaction": TX,
        "health": 200, "sqlite": "ok", "ledgerRows": len(tx["ledger"]), "checkpoints": "verified",
        "configuration": "matches final checkpoint", "appKey": "preserved", "previousRelease": "retained",
        "package": "unchanged"}, sort_keys=True), flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(json.dumps({"result": "FAIL", "reason": str(exc)}), flush=True)
        sys.exit(1)
