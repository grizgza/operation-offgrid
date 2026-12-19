#!/usr/bin/env python3
"""Logical SQLite state comparison for isolated 6B.3D browser acceptance.

Only the derived ``collection_manifests`` map catalog cache is allowed to
change after the baseline. All user-owned tables and the migration ledger
must remain identical. The cache delta is returned for explicit reporting.
"""
import hashlib
import json
import sqlite3

DERIVED_CACHE_TABLES = frozenset({"collection_manifests"})


def _digest_rows(rows):
    encoded = "\n".join(sorted(json.dumps(
        row,
        default=lambda value: {"bytes": value.hex()} if isinstance(value, bytes) else str(value),
        separators=(",", ":"),
    ) for row in rows))
    return hashlib.sha256(encoded.encode()).hexdigest()


def database_state(database):
    connection = sqlite3.connect(f"file:{database}?mode=ro", uri=True)
    try:
        if connection.execute("pragma integrity_check").fetchone()[0] != "ok":
            raise ValueError("SQLite integrity check failed")
        tables = sorted(row[0] for row in connection.execute(
            "select name from sqlite_master where type='table' and name not like 'sqlite_%'"
        ))
        state = {}
        for table in tables:
            quoted = '"' + table.replace('"', '""') + '"'
            rows = [tuple(row) for row in connection.execute(f"select * from {quoted}")]
            state[table] = {"count": len(rows), "sha256": _digest_rows(rows)}
        ledger = [str(row[0]) for row in connection.execute("select name from adonis_schema order by name")]
        state["_migrationLedger"] = {"count": len(ledger), "sha256": hashlib.sha256("\n".join(ledger).encode()).hexdigest()}
        return state
    finally:
        connection.close()


def compare_states(before, after):
    derived = {}
    for table in DERIVED_CACHE_TABLES:
        old = before.get(table)
        new = after.get(table)
        if old != new:
            derived[table] = {"before": old, "after": new}
    before_user = {key: value for key, value in before.items() if key not in DERIVED_CACHE_TABLES}
    after_user = {key: value for key, value in after.items() if key not in DERIVED_CACHE_TABLES}
    changed_user_tables = sorted(key for key in set(before_user) | set(after_user) if before_user.get(key) != after_user.get(key))
    return {"preserved": not changed_user_tables, "changedUserTables": changed_user_tables, "derivedCacheDeltas": derived}


def main(argv):
    if len(argv) != 3:
        raise SystemExit("usage: termux_6b3d_state.py BASELINE_JSON DATABASE")
    before = json.load(open(argv[1], encoding="utf-8"))
    after = database_state(argv[2])
    comparison = compare_states(before, after)
    if not comparison["preserved"]:
        raise SystemExit("user-owned database state changed: " + ",".join(comparison["changedUserTables"]))
    print("DATABASE_USER_STATE=PASS; migration ledger and all non-cache tables match")
    for name, delta in sorted(comparison["derivedCacheDeltas"].items()):
        before_count = (delta["before"] or {}).get("count", 0)
        after_count = (delta["after"] or {}).get("count", 0)
        print(f"DERIVED_CACHE_DELTA={name}; before_rows={before_count}; after_rows={after_count}; classified_as_cache_only=true")


if __name__ == "__main__":
    import sys
    main(sys.argv)
