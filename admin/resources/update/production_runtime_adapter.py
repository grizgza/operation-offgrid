#!/usr/bin/env python3
"""Read-only, fail-closed adapter for planning a source-to-managed migration.

All identity inputs are explicit. This module never selects HOME as a runtime,
sources shell configuration, opens a database writable, or changes a runtime.
"""
from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import sqlite3
import stat
import sys


class AdapterError(Exception):
    pass


def canonical(path: str | Path, label: str, *, must_exist: bool = True) -> Path:
    raw = Path(path)
    if not raw.is_absolute():
        raise AdapterError(f"{label} must be an absolute path")
    try:
        result = raw.resolve(strict=must_exist)
    except OSError as exc:
        raise AdapterError(f"{label} cannot be resolved") from exc
    if raw.is_symlink():
        raise AdapterError(f"{label} is a symlink; runtime identity is ambiguous")
    return result


def inside(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def parse_environment(path: Path, termux_home: Path | None) -> dict[str, str]:
    """Read a constrained KEY=value file without executing shell syntax."""
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or stat.S_ISLNK(info.st_mode):
        raise AdapterError("environment source is not a regular file")
    if info.st_mode & 0o077:
        raise AdapterError("environment source permissions are broader than 0600")
    assignments: dict[str, str] = {}
    for number, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        if "=" not in line:
            raise AdapterError(f"unsupported environment syntax on line {number}")
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key):
            raise AdapterError(f"invalid environment name on line {number}")
        if key in assignments:
            raise AdapterError(f"duplicate environment assignment: {key}")
        if value.startswith(("'", '"')):
            quote = value[0]
            if len(value) < 2 or value[-1] != quote:
                raise AdapterError(f"unsupported quoted value on line {number}")
            value = value[1:-1]
        if any(token in value for token in ("$(`", "$(", "`", "\\n", "\\0")):
            raise AdapterError(f"non-literal shell expression on line {number}")
        if "$HOME" in value or value.startswith("~/"):
            if termux_home is None:
                raise AdapterError("HOME expansion requires an explicit Termux home")
            value = value.replace("$HOME", str(termux_home))
            if value.startswith("~/"):
                value = str(termux_home / value[2:])
        assignments[key] = value
    return assignments


def schema_migration_order(current: int, migrations: list[dict]) -> list[dict]:
    """Validate a contiguous, forward-only declared schema path."""
    if not isinstance(current, int) or current < 0:
        raise AdapterError("current schema is invalid")
    ordered = sorted(migrations, key=lambda item: item.get("from", -1))
    cursor = current
    selected = []
    for item in ordered:
        start, end = item.get("from"), item.get("to")
        if not isinstance(start, int) or not isinstance(end, int) or end <= start:
            raise AdapterError("migration declaration is invalid")
        if start < cursor:
            if end > cursor:
                raise AdapterError("migration declaration overlaps the current schema")
            continue
        if start != cursor:
            raise AdapterError("migration sequence contains a schema gap")
        selected.append({"id": item.get("id", f"schema-{start}-to-{end}"), "from": start, "to": end})
        cursor = end
    return selected


def database_identity(database: Path) -> dict:
    """Read only; summarize the schema ledger without returning user records."""
    try:
        connection = sqlite3.connect(f"file:{database}?mode=ro", uri=True, timeout=2)
        try:
            integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
            tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if "adonis_schema" not in tables:
                raise AdapterError("application migration ledger adonis_schema is missing")
            columns = [row[1] for row in connection.execute('PRAGMA table_info("adonis_schema")')]
            rows = connection.execute('SELECT * FROM "adonis_schema"').fetchall()
            canonical_rows = json.dumps([dict(zip(columns, row)) for row in rows], sort_keys=True, separators=(",", ":"), default=str)
            return {"integrity": integrity, "migrationLedger": {"table": "adonis_schema", "rows": len(rows),
                    "sha256": hashlib.sha256(canonical_rows.encode()).hexdigest()},
                    "userVersion": connection.execute("PRAGMA user_version").fetchone()[0]}
        finally:
            connection.close()
    except sqlite3.Error as exc:
        raise AdapterError("application database cannot be inspected read-only") from exc


def inspect_installation(*, runtime_root: str, source_root: str, env_file: str,
                         termux_home: str | None, source_revision: str | None,
                         target_revision: str | None, supervisor_cwds: list[str] | None = None,
                         migrations: list[dict] | None = None,
                         current_schema_version: int | None = None) -> dict:
    """Return a sanitized classification and read-only migration plan."""
    try:
        root = canonical(runtime_root, "runtime root")
        source = canonical(source_root, "source root")
        env_path = canonical(env_file, "environment source")
        home = canonical(termux_home, "Termux home") if termux_home else None
        env = parse_environment(env_path, home)
        configured = env.get("NOMAD_HOME")
        if not configured:
            raise AdapterError("NOMAD_HOME is absent; runtime identity is ambiguous")
        configured_path = Path(configured)
        if not configured_path.is_absolute():
            raise AdapterError("NOMAD_HOME is not an absolute path")
        configured_root = configured_path.resolve(strict=False)
        if configured_root != root:
            raise AdapterError("environment NOMAD_HOME does not match the explicit runtime root")
        if inside(root, source) or inside(source, root):
            raise AdapterError("application and runtime roots overlap")
        if home and (not inside(root, home) or not inside(source, home)):
            raise AdapterError("runtime/source path escapes the explicitly declared Termux home")

        marker = root / "offgrid-runtime.json"
        current = root / "current"
        update = root / "update"
        transactions = update / "transactions"
        if marker.exists() or current.is_symlink():
            if not marker.is_file() or not current.is_symlink():
                return {"classification": "ambiguous", "eligible": False, "blockers": ["partial managed-release markers"]}
            try:
                descriptor = json.loads(marker.read_text(encoding="utf-8"))
                active = current.resolve(strict=True)
                if not inside(active, root / "releases") or not active.is_dir():
                    raise AdapterError("managed current pointer escapes releases")
            except Exception as exc:
                return {"classification": "ambiguous", "eligible": False, "blockers": [str(exc)]}
            state = inspect_transactions(transactions)
            if state:
                return {"classification": state, "eligible": False, "blockers": ["nonterminal or malformed update journal requires reconciliation"], "runtimeRoot": str(root)}
            if descriptor.get("format") != 1 or descriptor.get("activePointer") != "current":
                return {"classification": "unsupported", "eligible": False, "blockers": ["managed descriptor format/pointer is unsupported"]}
            return {"classification": "managed-release", "eligible": False, "blockers": ["production adoption not enabled by this adapter"], "runtimeRoot": str(root), "activeRelease": str(active)}

        if update.exists():
            state = inspect_transactions(transactions)
            if state:
                return {"classification": state, "eligible": False, "blockers": ["existing update state requires recovery review"], "runtimeRoot": str(root)}
            return {"classification": "ambiguous", "eligible": False, "blockers": ["unrecognized update directory exists"]}

        manifest_path = source / "admin" / "package.json"
        build = source / "admin" / "build"
        dependencies = source / "admin" / "node_modules"
        # Production's server CWD is the admin project directory; accept either
        # that directory or its parent as explicit source_root.
        admin_root = source if source.name == "admin" else source / "admin"
        manifest_path = admin_root / "package.json"
        build = admin_root / "build"
        dependencies = admin_root / "node_modules"
        if not manifest_path.is_file() or not build.is_dir() or not dependencies.exists():
            return {"classification": "unsupported", "eligible": False, "blockers": ["expected source application, build, or dependency tree is missing"]}
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest.get("name") != "project-nomad-admin":
            return {"classification": "unsupported", "eligible": False, "blockers": ["source package identity is not recognized"]}
        if dependencies.is_symlink():
            dep_target = dependencies.resolve(strict=True)
            if home and not inside(dep_target, home):
                return {"classification": "ambiguous", "eligible": False, "blockers": ["shared dependency symlink escapes the explicit Termux home"]}
        db_candidate = Path(env.get("DB_FILENAME", str(root / "data" / "nomad.db")))
        if not db_candidate.is_absolute():
            return {"classification": "ambiguous", "eligible": False, "blockers": ["database path is relative"]}
        db = db_candidate.resolve(strict=True)
        key = root / "config" / "app-key"
        if not inside(db, root) or not db.is_file() or key.is_symlink() or not key.is_file():
            return {"classification": "ambiguous", "eligible": False, "blockers": ["persistent database or key source is missing or outside runtime root"]}
        key_info = key.stat()
        if key_info.st_mode & 0o077:
            return {"classification": "ambiguous", "eligible": False, "blockers": ["persisted APP_KEY file permissions are broader than 0600"]}
        key_bytes = key.read_bytes().strip()
        configured_key = env.get("APP_KEY")
        if configured_key and not hmac.compare_digest(key_bytes, configured_key.encode()):
            return {"classification": "ambiguous", "eligible": False, "blockers": ["configured APP_KEY conflicts with the persisted key"]}
        try:
            db_identity = database_identity(db)
        except AdapterError as exc:
            return {"classification": "recovery-required", "eligible": False,
                    "migrationReady": False, "blockers": [str(exc)]}
        if db_identity["integrity"] != "ok":
            return {"classification": "recovery-required", "eligible": False,
                    "migrationReady": False, "blockers": ["SQLite integrity check failed"]}
        if source_revision and not re.fullmatch(r"[a-fA-F0-9]{7,64}", source_revision):
            return {"classification": "ambiguous", "eligible": False, "blockers": ["source revision is not a full or abbreviated Git identity"]}
        if target_revision and not re.fullmatch(r"[a-fA-F0-9]{7,64}", target_revision):
            return {"classification": "ambiguous", "eligible": False, "blockers": ["target revision is not a full or abbreviated Git identity"]}
        expected_supervisor = str(admin_root.resolve())
        observed = [str(Path(p).resolve(strict=True)) for p in (supervisor_cwds or [])]
        if observed and any(p != expected_supervisor for p in observed):
            return {"classification": "ambiguous", "eligible": False, "blockers": ["running supervisor CWDs do not all resolve to the explicit source application"]}
        # Schema migration IDs are distinct from PRAGMA user_version. A target
        # package must declare its ledger-aware migration path before this list
        # can be populated; 6B.5A does not mutate the database.
        migration_plan = (schema_migration_order(current_schema_version, migrations)
                          if migrations is not None and current_schema_version is not None else None)
        release_target = root / "releases" / (target_revision or "<target-revision-required>")
        return {
            "classification": "source-based", "supportedSourceInstall": True,
            "eligible": False,
            "migrationReady": False,
            "runtimeRoot": str(root), "sourceRoot": str(admin_root.resolve()),
            "currentRevision": source_revision, "targetRevision": target_revision,
            "activeReleasePath": None, "proposedReleasePath": str(release_target),
            "persistent": {"environmentFile": str(env_path), "database": str(db), "appKeySource": str(key),
                           "appKeyMatch": "configured value matches persisted file" if configured_key else "persisted file is sole configured source",
                           "configRoot": str((root / "config").resolve()), "dataRoot": str((root / "data").resolve()),
                           "redisRoot": str((root / "redis").resolve()), "servicesRoot": str((root / "services").resolve())},
            "databaseIdentity": db_identity,
            "sharedDependencyPath": str(dependencies.resolve(strict=True)),
            "supervisorCwds": observed, "migrationSequence": migration_plan,
            "migrationSequenceStatus": "validated" if migration_plan is not None else "requires target manifest and ledger mapping",
            "requiredBeforeMigration": ["production signing trust", "confidential device-owner authorization", "verified paired checkpoint", "optional-service compatibility", "exact storage preflight", "production-shaped migration/recovery rehearsal"],
            "mustRemainUntouched": ["APP_KEY bytes", "database and WAL/SHM", "environment/auth configuration", "Redis data", "storage assignments", "optional service runtimes and data", "user content", "existing source releases and backups"],
            "blockers": ["production migration is not enabled by this adapter",
                         "production signing trust, confidential authorization, optional-service compatibility, target manifest/migration mapping, and paired recovery remain separate gates"] +
                        ([] if source_revision and target_revision and observed else ["explicit current/target revisions and matching live supervisor CWDs are required"]),
        }
    except AdapterError as exc:
        return {"classification": "ambiguous", "eligible": False, "blockers": [str(exc)]}
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        return {"classification": "unsupported", "eligible": False, "blockers": [f"read-only inspection failed: {type(exc).__name__}"]}


def inspect_transactions(directory: Path) -> str | None:
    if not directory.exists():
        return None
    for entry in directory.glob("*.json"):
        try:
            item = json.loads(entry.read_text(encoding="utf-8"))
            phase = item.get("phase")
            if phase == "recovery-required":
                return "recovery-required"
            if phase not in {"complete", "failed-preparation", "cancelled"}:
                return "incomplete-migration"
        except Exception:
            return "recovery-required"
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime-root", required=True)
    parser.add_argument("--source-root", required=True)
    parser.add_argument("--env-file", required=True)
    parser.add_argument("--termux-home")
    parser.add_argument("--source-revision")
    parser.add_argument("--target-revision")
    parser.add_argument("--supervisor-cwd", action="append", default=[])
    args = parser.parse_args()
    result = inspect_installation(runtime_root=args.runtime_root, source_root=args.source_root,
                                  env_file=args.env_file, termux_home=args.termux_home,
                                  source_revision=args.source_revision, target_revision=args.target_revision,
                                  supervisor_cwds=args.supervisor_cwd)
    print(json.dumps(result, sort_keys=True, indent=2))
    return 0 if result.get("classification") == "source-based" else 2


if __name__ == "__main__":
    sys.exit(main())
