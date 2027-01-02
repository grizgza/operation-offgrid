"""Signed, forward-only managed migrations.

SQL is taken only from the verified release inventory. Configuration changes
are limited to explicit top-level JSON key operations. Callers must stop the
server, retain a verified paired checkpoint and journal before applying.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import tempfile

import offgrid_unified as u

MIGRATION_ENGINE_VERSION = 1
LEDGER = "offgrid_managed_migrations"


def plan_for(manifest, revision, schema):
    plans = manifest.get("migrationPlans")
    if plans is None:
        db = manifest.get("database")
        u.require(db == dict(schemaFrom=schema, schemaTo=schema, migrations=[]),
                  "legacy package requires an unchanged database")
        return dict(database=db, configuration=[])
    sources = {s["revision"] for s in manifest["supportedFrom"]}
    u.require(isinstance(plans, dict) and set(plans) == sources and revision in plans,
              "migration plans must cover exactly the signed sources")
    plan = plans[revision]
    u.require(isinstance(plan, dict) and set(plan) == {"database", "configuration"}, "invalid migration plan")
    db, config = plan["database"], plan["configuration"]
    u.require(isinstance(db, dict) and set(db) == {"schemaFrom", "schemaTo", "migrations"}
              and type(db["schemaFrom"]) is int and type(db["schemaTo"]) is int
              and db["schemaFrom"] == schema and 0 <= schema <= db["schemaTo"]
              and isinstance(db["migrations"], list) and isinstance(config, list), "invalid migration schema")
    inventory = {f["path"]: f["sha256"] for f in manifest["package"]["files"]}
    current, ids = schema, set()
    for step in db["migrations"]:
        u.require(isinstance(step, dict) and set(step) == {"id", "from", "to", "path"}
                  and isinstance(step["id"], str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", step["id"])
                  and step["id"] not in ids and type(step["from"]) is int and step["from"] == current
                  and type(step["to"]) is int and step["to"] > current, "invalid database migration sequence")
        path = step["path"]
        u.require(isinstance(path, str) and re.fullmatch(r"install/migrations/[a-zA-Z0-9_-]+\.sql", path)
                  and path in inventory, "migration SQL is not in signed inventory")
        current = step["to"]
        ids.add(step["id"])
    u.require(current == db["schemaTo"], "database migration sequence is incomplete")
    ids.clear()
    for step in config:
        u.require(isinstance(step, dict) and set(step) == {"id", "path", "operations"}
                  and isinstance(step["id"], str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", step["id"])
                  and step["id"] not in ids and isinstance(step["path"], str)
                  and re.fullmatch(r"(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.json", step["path"])
                  and isinstance(step["operations"], list) and step["operations"], "invalid configuration migration")
        ids.add(step["id"])
        for op in step["operations"]:
            u.require(isinstance(op, dict) and op.get("op") in ("rename", "default"),
                      "unsupported configuration operation")
            keys = {"op", "from", "to"} if op["op"] == "rename" else {"op", "key", "value"}
            u.require(set(op) == keys and all(isinstance(op[k], str) and
                      re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", op[k]) for k in keys - {"op", "value"}),
                      "invalid configuration operation")
    return plan


def identity(plan):
    return hashlib.sha256(json.dumps(plan, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def statements(text):
    pending = ""
    for char in text:
        pending += char
        if char == ";" and sqlite3.complete_statement(pending):
            yield pending
            pending = ""
    u.require(not pending.strip(), "SQL migration must end with a complete statement")


def apply_database(db, release, manifest, plan):
    spec = plan["database"]
    if not spec["migrations"]:
        u.require(u.database_schema(db) == spec["schemaFrom"], "database schema changed")
        return
    hashes = {f["path"]: f["sha256"] for f in manifest["package"]["files"]}
    conn = sqlite3.connect(str(db), timeout=10, isolation_level=None)
    try:
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("BEGIN IMMEDIATE")
        u.require(conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok", "database integrity failed")
        current = conn.execute("PRAGMA user_version").fetchone()[0]
        conn.execute(f"CREATE TABLE IF NOT EXISTS {LEDGER} (id TEXT PRIMARY KEY, plan TEXT NOT NULL)")
        plan_id = identity(plan)
        if current == spec["schemaTo"]:
            for step in spec["migrations"]:
                row = conn.execute(f"SELECT plan FROM {LEDGER} WHERE id=?", (step["id"],)).fetchone()
                u.require(row == (plan_id,), "migrated database has no matching receipt")
            u.require(not conn.execute("PRAGMA foreign_key_check").fetchall(), "migrated database integrity failed")
            conn.execute("COMMIT")
            return
        u.require(current == spec["schemaFrom"], "database is outside the migration sequence")
        forbidden = {sqlite3.SQLITE_TRANSACTION, sqlite3.SQLITE_SAVEPOINT, sqlite3.SQLITE_ATTACH,
                     sqlite3.SQLITE_DETACH, sqlite3.SQLITE_PRAGMA}
        def authorize(action, first, second, database, trigger):
            if action in forbidden or first == LEDGER or second == LEDGER:
                return sqlite3.SQLITE_DENY
            if action == sqlite3.SQLITE_FUNCTION and (second or "").lower() == "load_extension":
                return sqlite3.SQLITE_DENY
            return sqlite3.SQLITE_OK
        def allow_engine(*args):
            return sqlite3.SQLITE_OK
        for step in spec["migrations"]:
            path = release / step["path"]
            u.regular(path, release)
            u.require(u.digest(path) == hashes[step["path"]], "migration SQL changed")
            u.require(conn.execute(f"SELECT 1 FROM {LEDGER} WHERE id=?", (step["id"],)).fetchone() is None,
                      "migration ID already recorded")
            conn.set_authorizer(authorize)
            try:
                for sql in statements(path.read_text(encoding="utf-8")):
                    conn.execute(sql)
            finally:
                conn.set_authorizer(allow_engine)
            conn.execute(f"PRAGMA user_version={step['to']}")
            conn.execute(f"INSERT INTO {LEDGER} (id, plan) VALUES (?, ?)", (step["id"], plan_id))
        u.require(conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
                  and not conn.execute("PRAGMA foreign_key_check").fetchall(), "migrated database integrity failed")
        conn.execute("COMMIT")
    except BaseException:
        conn.set_authorizer(lambda *args: sqlite3.SQLITE_OK)
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def config_path(config, relative):
    path = config / relative
    u.regular(path, config)
    u.require(path.resolve() == path and config.resolve() == config, "unsafe configuration path")
    return path


def stage_config(directory, config, plan):
    """Create private deterministic outputs before the journal permits mutation."""
    work = directory / "migration-config"
    u.require(not work.exists(), "configuration staging already exists")
    work.mkdir(mode=0o700)
    values = {}
    for step in plan["configuration"]:
        path = config_path(config, step["path"])
        if path not in values:
            raw = path.read_bytes()
            u.require(len(raw) <= 1024 * 1024, "configuration file too large")
            obj = json.loads(raw)
            u.require(isinstance(obj, dict), "configuration must be a JSON object")
            values[path] = [raw, obj]
        obj = values[path][1]
        for op in step["operations"]:
            if op["op"] == "rename":
                old, new = op["from"], op["to"]
                u.require(old != new and old in obj and new not in obj, "configuration rename conflict")
                obj[new] = obj.pop(old)
            else:
                obj.setdefault(op["key"], op["value"])
    records = []
    for index, (path, (before, obj)) in enumerate(values.items()):
        after = (json.dumps(obj, sort_keys=True, indent=2) + "\n").encode()
        dest = work / str(index)
        with dest.open("xb") as stream:
            os.fchmod(stream.fileno(), 0o600)
            stream.write(after)
            stream.flush()
            os.fsync(stream.fileno())
        records.append(dict(path=path.relative_to(config).as_posix(), file=str(index),
                            before=hashlib.sha256(before).hexdigest(), after=hashlib.sha256(after).hexdigest()))
    u.sync_dir(work)
    return records


def apply_config(directory, config, plan, records):
    paths = list(dict.fromkeys(s["path"] for s in plan["configuration"]))
    u.require(isinstance(records, list) and [r["path"] for r in records] == paths,
              "configuration migration journal mismatch")
    for index, record in enumerate(records):
        u.require(record["file"] == str(index), "invalid staged configuration identity")
        staged = directory / "migration-config" / str(index)
        u.regular(staged, directory)
        u.require(u.digest(staged) == record["after"], "staged configuration changed")
        dest = config_path(config, record["path"])
        actual = u.digest(dest)
        if actual == record["after"]:
            continue
        u.require(actual == record["before"], "configuration changed during migration")
        # Atomic write preserves private permissions and cannot follow a symlink.
        mode = dest.stat().st_mode & 0o777
        fd, temporary = tempfile.mkstemp(prefix=".migration-", dir=dest.parent)
        try:
            with os.fdopen(fd, "wb") as stream:
                os.fchmod(stream.fileno(), mode)
                stream.write(staged.read_bytes())
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, dest)
            u.sync_dir(dest.parent)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)


def verify_config(config, plan, records):
    paths = list(dict.fromkeys(s["path"] for s in plan["configuration"]))
    u.require(isinstance(records, list) and [r["path"] for r in records] == paths,
              "configuration migration journal mismatch")
    for record in records:
        u.require(u.digest(config_path(config, record["path"])) == record["after"],
                  "migrated configuration changed")
