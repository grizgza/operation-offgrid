#!/usr/bin/env python3
"""Read-only validation for a prepared, migration-free 6B.3D transaction."""
import json
import pathlib
import sys


def validate_pre_migration_transaction(tx, update_id, target_revision, base_revision):
    if tx.get("updateId") != update_id or tx.get("phase") != "prepared":
        raise ValueError("transaction identity or prepared phase does not match")
    if tx.get("proposedRevision") != target_revision or tx.get("previousRevision") != base_revision:
        raise ValueError("transaction release identities do not match")
    if tx.get("schemaBefore") != tx.get("schemaAfter"):
        raise ValueError("schema changed before activation")
    # migrationStarted was optional in earlier journal formats. Absence means
    # false; an explicit true value still blocks a code-only transition.
    if tx.get("migrationStarted", False) is True:
        raise ValueError("database migration has already started")
    return True


def main(argv):
    if len(argv) != 5:
        raise SystemExit("usage: termux_6b3d_transaction.py RUNTIME UPDATE_ID TARGET_REV BASE_REV")
    root, update_id, target_revision, base_revision = pathlib.Path(argv[1]), argv[2], argv[3], argv[4]
    tx_path = root / "update/transactions" / f"{update_id}.json"
    tx = json.loads(tx_path.read_text(encoding="utf-8"))
    validate_pre_migration_transaction(tx, update_id, target_revision, base_revision)
    manifest = json.loads((root / tx["stagePath"] / "update-manifest.json").read_text(encoding="utf-8"))
    migrations = manifest.get("database", {}).get("migrations")
    if migrations != []:
        raise ValueError("code-only transaction unexpectedly declares migrations")
    print(f"PREPARED_TRANSACTION=verified; phase={tx['phase']}; code_change={base_revision}->{target_revision}; schema={tx['schemaBefore']}; declared_migrations=0")


if __name__ == "__main__":
    main(sys.argv)
