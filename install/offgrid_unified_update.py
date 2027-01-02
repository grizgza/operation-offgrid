#!/usr/bin/env python3
"""Unified production update transactions. Activation requires explicit confirmation.

The CLI is restricted to the Termux installation. Tests exercise the library
with synthetic runtimes and signing keys. No browser activation is provided.
"""
from __future__ import annotations
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

import offgrid_unified as u
import offgrid_update_prototype as package
import offgrid_termux_migration_driver as checkpoint
import offgrid_release_migrations as migrations

# Source revisions with this capability can reconcile a multi-source envelope.
MULTI_SOURCE_RECOVERY_VERSION = 1


def supports_source(manifest, revision):
    """Accept only an unambiguous list of exact, signed prebuilt revisions."""
    sources = manifest.get("supportedFrom")
    if not isinstance(sources, list) or not sources:
        return False
    revisions = set()
    for source in sources:
        if (not isinstance(source, dict) or set(source) != {"installType", "revision"}
                or source["installType"] != "prebuilt"
                or not isinstance(source["revision"], str)
                or not re.fullmatch(r"[a-f0-9]{40}", source["revision"])
                or source["revision"] == manifest.get("revision")
                or source["revision"] in revisions):
            return False
        revisions.add(source["revision"])
    return revision in revisions

CORE_SHA = "6dd3294842e14d2e91b19c27ec678af839d7701fc6cf68225371f77d91a090ec"
SUPERVISORS = ("termux_core.sh", "termux_watchdog.sh", "termux_boot.sh",
               "start_termux.sh", "stop_termux.sh", "nomad_termux.sh")


def context(root, launcher, binding, fingerprint=u.FINGERPRINT, core_sha=CORE_SHA, allowed_schemas=None):
    u.private_dir(root)
    u.private_dir(root / "update")
    u.private_dir(root / "update/trusted-keys")
    u.private_dir(root / "update/release-auth")
    desc = root / "update/runtime.json"
    u.regular(desc, root)
    d = json.loads(desc.read_bytes())
    u.require(d.get("format") == 1 and d.get("canonicalRoot") == str(root)
              and d.get("signingFingerprint") == fingerprint and d.get("activePointer") == "current"
              and d.get("installType") == "prebuilt" and d.get("platform") == "android"
              and d.get("architecture") == "arm64" and d.get("nodeMajor") == 24
              and d.get("nodeAbi") == 137, "invalid runtime descriptor")
    uuid.UUID(d["runtimeId"])
    rev = d.get("revision", "")
    u.require(re.fullmatch(r"[a-f0-9]{40}", rev), "invalid revision")
    pointer = root / "current"
    release = root / "releases" / rev
    u.require(pointer.is_symlink() and pointer.resolve(strict=True) == release, "active pointer mismatch")
    key = root / "update/trusted-keys" / (u.KEY_ID + ".pem")
    u.regular(key, root)
    u.require(u.key_fingerprint(key) == fingerprint, "untrusted runtime key")
    auth = root / "update/release-auth"
    mf, sig, payload = (auth / (rev + ext) for ext in (".json", ".sig", ".tar.gz"))
    for file in (mf, sig, payload):
        u.regular(file, root)
    u.verify_signature(key, mf, sig, fingerprint)
    manifest = json.loads(mf.read_bytes())
    u.require(manifest.get("revision") == rev, "source authorization mismatch")
    expected = (manifest.get("package", {}).get("sha256") if "package" in manifest
                else manifest.get("files", {}).get("offgrid-android-arm64.tar.gz"))
    u.require(u.digest(payload) == expected, "source payload changed")
    u.verify_release(payload, release, flat="package" in manifest)
    u.regular(launcher, launcher.parent)
    u.regular(binding, binding.parent)
    u.require(binding.read_text().strip() == str(root)
              and u.digest(launcher) in {u.LEGACY_LAUNCHER, u.UNIFIED_LAUNCHER}, "launcher binding mismatch")
    for name in SUPERVISORS:
        actual = root / "supervisor" / name
        u.regular(actual, root)
        u.require(u.digest(actual) == u.digest(release / "supervisor" / name), "supervisor mismatch")
    u.require(u.digest(root / "supervisor/termux_core.sh") == core_sha, "unsupported supervisor")
    env = root / "config/runtime.env"
    u.regular(env, root)
    db = root / "data/nomad.db"
    u.regular(db, root)
    schema = u.database_schema(db)
    if allowed_schemas is None:
        u.require(schema == d.get("schemaVersion"), "database schema changed")
    else:
        u.require(schema in allowed_schemas and d.get("schemaVersion") in allowed_schemas,
                  "database schema outside verified recovery plan")
    u.regular(release / "release.json", release)
    meta = json.loads((release / "release.json").read_bytes())
    u.require(meta.get("gitRevision") == rev, "release metadata mismatch")
    return dict(root=root, descriptor=d, release=release, key=key, env=env, db=db,
                config=root / "config", launcher=launcher, binding=binding, meta=meta, schema=schema,
                fingerprint=fingerprint, core_sha=core_sha)


def validate_manifest(ctx, manifest):
    d = ctx["descriptor"]
    u.require(supports_source(manifest, d["revision"]), "invalid production source list")
    plan = migrations.plan_for(manifest, d["revision"], ctx["schema"])
    package.check_manifest(dict(manifest, database=plan["database"]), d)
    u.require(manifest.get("signer", {}).get("keyId") == u.KEY_ID
              and manifest.get("releaseProvenance", {}).get("kind") == "unified-production-update",
              "invalid production provenance")
    u.require(manifest.get("nativeModules") == ["better-sqlite3"], "unsupported native dependencies")
    u.require(manifest["revision"] != d["revision"] and manifest["sourceRevision"] == manifest["revision"],
              "invalid target revision")
    old, new = ctx["meta"].get("applicationVersion", ""), manifest["version"]
    u.require(re.fullmatch(r"\d+\.\d+\.\d+", old) and re.fullmatch(r"\d+\.\d+\.\d+", new)
              and tuple(map(int, new.split("."))) > tuple(map(int, old.split("."))), "version is not newer")
    return plan


def pending(root):
    parent = root / "update/transactions"
    if not parent.exists():
        return []
    u.private_dir(parent)
    result = []
    for directory in parent.iterdir():
        u.private_dir(directory)
        journal = directory / "journal.json"
        u.regular(journal, directory)
        data = json.loads(journal.read_bytes())
        u.require(data.get("runtimeId") and data.get("id") == directory.name, "invalid transaction journal")
        if data.get("phase") not in ("complete", "cancelled"):
            result.append(directory)
    return result


def prepare(ctx, archive, expected, *, probe_native=True):
    root = ctx["root"]
    u.require(re.fullmatch(r"[a-f0-9]{64}", expected) and u.digest(archive) == expected, "package checksum mismatch")
    with u.enrollment_lock(root):
        u.require(not pending(root), "another transaction requires attention")
        manifest, scratch, payload = package.read_outer_package(archive, ctx["key"])
        try:
            validate_manifest(ctx, manifest)
            target = root / "releases" / manifest["revision"]
            u.require(not target.exists() and not target.is_symlink(), "target release already exists")
            needed = (archive.stat().st_size + payload.stat().st_size + sum(f["size"] for f in manifest["package"]["files"])
                      + 2 * (ctx["db"].stat().st_size + sum(p.stat().st_size for p in ctx["config"].rglob("*")
                         if p.is_file() and not p.is_symlink())) + 64 * 1024**2)
            u.require(shutil.disk_usage(root).free >= max(needed, manifest["storage"]["requiredBytes"]),
                      "insufficient staging and checkpoint storage")
            parent = root / "update/transactions"
            parent.mkdir(mode=0o700, exist_ok=True)
            u.private_dir(parent)
            ident = str(uuid.uuid4())
            directory = parent / ident
            directory.mkdir(mode=0o700)
            journal = directory / "journal.json"
            state = dict(id=ident, runtimeId=ctx["descriptor"]["runtimeId"], source=ctx["descriptor"]["revision"],
                         target=manifest["revision"], targetVersion=manifest["version"],
                         packageSha256=expected, phase="preparing")
            u.atomic_json(journal, state)
            try:
                shutil.copyfile(archive, directory / "package.tar.gz")
                os.chmod(directory / "package.tar.gz", 0o600)
                u.require(u.digest(directory / "package.tar.gz") == expected, "retained package mismatch")
                package.verify_payload(payload, manifest, directory / "release", probe_native_modules=probe_native)
                checkpoint.verify_staged_release(directory / "release", manifest)
                stage = directory / "release"
                u.require(json.loads((stage / "release.json").read_bytes()).get("gitRevision") == state["target"],
                          "target release metadata mismatch")
                u.require(json.loads((stage / "release.json").read_bytes()).get("applicationVersion") == manifest["version"],
                          "target version metadata mismatch")
                for name in SUPERVISORS:
                    u.require(u.digest(stage / "supervisor" / name) == u.digest(root / "supervisor" / name),
                              "supervisor changes require separate qualification")
                u.require(u.digest(stage / "install/offgrid-unified-launcher.sh") == u.UNIFIED_LAUNCHER,
                          "unsupported stable launcher")
                state["checkpoint"] = checkpoint.create_checkpoint(directory, ctx["db"], ctx["env"], ctx["config"])
                checkpoint.verify_checkpoint(directory, state["checkpoint"])
                state["phase"] = "prepared"
                u.atomic_json(journal, state)
                return state
            except BaseException:
                state["phase"] = "preparation-required"
                u.atomic_json(journal, state)
                raise
        finally:
            shutil.rmtree(scratch, ignore_errors=True)


def supervisor(ctx, action):
    result = subprocess.run(["bash", str(ctx["root"] / "supervisor/termux_core.sh"), action],
        env={**os.environ, "NOMAD_HOME": str(ctx["root"]), "NOMAD_ENV_FILE": str(ctx["env"])},
        cwd=ctx["root"], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180)
    u.require(result.returncode == 0, "supervisor " + action + " failed")


def install_launcher(ctx, target):
    data = (target / "install/offgrid-unified-launcher.sh").read_bytes()
    import hashlib
    u.require(hashlib.sha256(data).hexdigest() == u.UNIFIED_LAUNCHER, "launcher identity mismatch")
    fd, temp = tempfile.mkstemp(prefix=".offgrid-launcher-", dir=ctx["launcher"].parent)
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(data); out.flush(); os.fsync(out.fileno())
        os.chmod(temp, 0o700)
        os.replace(temp, ctx["launcher"])
        u.sync_dir(ctx["launcher"].parent)
    finally:
        if os.path.exists(temp): os.unlink(temp)


def apply_migrations(directory, ctx, manifest, plan, state, journal):
    """Resume only the signed plan recorded before any live data changes."""
    u.require(state.get("migrationPlan") == migrations.identity(plan)
              and state.get("migrationStarted") is True, "migration journal mismatch")
    checkpoint.verify_checkpoint(directory, state["finalCheckpoint"])
    migrations.apply_database(ctx["db"], directory / "release", manifest, plan)
    migrations.apply_config(directory, ctx["config"], plan, state["migrationRecords"])
    u.require(u.database_schema(ctx["db"]) == plan["database"]["schemaTo"], "migrated schema mismatch")
    state["migrationCompleted"] = True
    state["phase"] = "migrated"
    u.atomic_json(journal, state)


def retain_authorization(root, target, scratch, *, resume=False):
    auth = root / "update/release-auth"
    for name, ext in (("manifest.json", ".json"), ("manifest.sig", ".sig"), ("payload.tar.gz", ".tar.gz")):
        dest = auth / (target + ext)
        if resume and dest.exists():
            u.regular(dest, root)
            u.require(u.digest(dest) == u.digest(scratch / name), "target authorization mismatch")
        else:
            u.require(not dest.exists() and not dest.is_symlink(), "authorization already exists")
            shutil.copyfile(scratch / name, dest)
            dest.chmod(0o600)
    u.sync_dir(auth)


def verify_running(ctx, target):
    pidfile = ctx["root"] / "run/core/web.pid"
    u.regular(pidfile, ctx["root"])
    pid = int(pidfile.read_text().split()[0])
    u.require(checkpoint.trust.observe_supervisor_cwd(pid) == target, "running server identity mismatch")


def activate(ctx, ident, confirmation, *, run_supervisor=supervisor, verify_process=verify_running):
    u.require(confirmation == "ACTIVATE " + ident, "explicit activation confirmation required")
    u.require(str(uuid.UUID(ident)) == ident, "invalid transaction identity")
    root = ctx["root"]
    with u.enrollment_lock(root):
        directory = root / "update/transactions" / ident
        u.private_dir(directory)
        u.require(pending(root) == [directory], "conflicting pending transaction")
        journal = directory / "journal.json"
        u.regular(journal, directory)
        state = json.loads(journal.read_bytes())
        u.require(state["phase"] == "prepared" and state["runtimeId"] == ctx["descriptor"]["runtimeId"]
                  and state["source"] == ctx["descriptor"]["revision"], "transaction identity mismatch")
        u.require((root / "current").resolve(strict=True) == ctx["release"]
                  and json.loads((root / "update/runtime.json").read_bytes()) == ctx["descriptor"],
                  "runtime changed after preflight")
        archive = directory / "package.tar.gz"
        u.regular(archive, directory)
        u.require(u.digest(archive) == state["packageSha256"], "retained package changed")
        manifest, scratch, _ = package.read_outer_package(archive, ctx["key"])
        try:
            plan = validate_manifest(ctx, manifest)
            u.require(manifest["revision"] == state["target"], "target mismatch")
            checkpoint.verify_staged_release(directory / "release", manifest)
            checkpoint.verify_checkpoint(directory, state["checkpoint"])
            saved_launcher = directory / "previous-launcher"
            if not saved_launcher.exists():
                shutil.copyfile(ctx["launcher"], saved_launcher)
                saved_launcher.chmod(0o600)
            u.require(u.digest(saved_launcher) == u.digest(ctx["launcher"]), "launcher changed")
            target = root / "releases" / state["target"]
            u.require(not target.exists() and not target.is_symlink(), "target already exists")
            u.require(shutil.disk_usage(root).free >= ctx["db"].stat().st_size * (3 if plan["database"]["migrations"] else 1) + 64 * 1024**2,
                      "insufficient final checkpoint storage")
            state["phase"] = "quiescing"
            u.atomic_json(journal, state)
            try:
                run_supervisor(ctx, "stop")
                state["finalCheckpoint"] = checkpoint.create_checkpoint(directory, ctx["db"], ctx["env"],
                                                                        ctx["config"], "final-checkpoint")
                checkpoint.verify_checkpoint(directory, state["finalCheckpoint"])
                state["phase"] = "checkpoint-verified"
                u.atomic_json(journal, state)
                if plan["database"]["migrations"] or plan["configuration"]:
                    records = migrations.stage_config(directory, ctx["config"], plan)
                    state.update(migrationStarted=True, migrationPlan=migrations.identity(plan),
                                 migrationRecords=records)
                    state["phase"] = "migrating"
                    u.atomic_json(journal, state)
                    apply_migrations(directory, ctx, manifest, plan, state, journal)
                retain_authorization(root, state["target"], scratch)
                state["phase"] = "switching"
                u.atomic_json(journal, state)
                os.rename(directory / "release", target)
                link = root / ("current." + ident + ".new")
                os.symlink("releases/" + state["target"], link)
                os.replace(link, root / "current")
                desc = dict(ctx["descriptor"], revision=state["target"], schemaVersion=plan["database"]["schemaTo"])
                u.atomic_json(root / "update/runtime.json", desc)
                install_launcher(ctx, target)
                state["phase"] = "starting"
                u.atomic_json(journal, state)
                run_supervisor(ctx, "start")
                env = checkpoint.trust.read_env(ctx["env"])
                checkpoint.health_check(env)
                verify_process(ctx, target)
                u.require((root / "current").resolve(strict=True) == target, "active pointer changed")
                u.require(u.database_schema(ctx["db"]) == plan["database"]["schemaTo"], "database integrity changed")
                state["phase"] = "complete"
                u.atomic_json(journal, state)
                return state
            except BaseException:
                state["phase"] = "recovery-required"
                u.atomic_json(journal, state)
                raise
        finally:
            shutil.rmtree(scratch, ignore_errors=True)


def service_state(ctx):
    result = subprocess.run(["bash", str(ctx["root"] / "supervisor/termux_core.sh"), "status"],
        env={**os.environ, "NOMAD_HOME": str(ctx["root"]), "NOMAD_ENV_FILE": str(ctx["env"])},
        cwd=ctx["root"], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=30)
    lines = set(result.stdout.splitlines())
    roles = ("redis", "web", "worker", "watchdog")
    if result.returncode == 0 and all(role + ": running (managed)" in lines for role in roles):
        return "running"
    if result.returncode == 1 and all(role + ": no managed process" in lines for role in roles) and "HTTP health: unavailable" in lines:
        return "stopped"
    raise u.Rejected("partial or uncertain process state requires owner inspection")


def recover(root, launcher, binding, ident, confirmation, *, fingerprint=u.FINGERPRINT,
            core_sha=CORE_SHA, get_service_state=service_state, run_supervisor=supervisor,
            verify_process=verify_running):
    """Explicit forward reconciliation. Never switch back to an earlier release."""
    u.require(str(uuid.UUID(ident)) == ident and confirmation == "RECOVER " + ident,
              "explicit recovery confirmation required")
    u.private_dir(root)
    with u.enrollment_lock(root):
        directory = root / "update/transactions" / ident
        u.private_dir(directory)
        journal = directory / "journal.json"
        u.regular(journal, directory)
        state = json.loads(journal.read_bytes())
        u.require(state.get("id") == ident and state.get("phase") in
                  ("quiescing", "checkpoint-verified", "migrating", "migrated", "switching", "starting", "recovery-required"),
                  "transaction is not recoverable by this procedure")
        dpath = root / "update/runtime.json"
        u.regular(dpath, root)
        descriptor = json.loads(dpath.read_bytes())
        u.require(descriptor.get("runtimeId") == state.get("runtimeId")
                  and descriptor.get("canonicalRoot") == str(root)
                  and descriptor.get("signingFingerprint") == fingerprint, "runtime identity mismatch")
        key = root / "update/trusted-keys" / (u.KEY_ID + ".pem")
        u.regular(key, root)
        u.require(u.key_fingerprint(key) == fingerprint, "untrusted recovery key")
        u.regular(launcher, launcher.parent)
        u.regular(binding, binding.parent)
        u.require(binding.read_text().strip() == str(root)
                  and u.digest(launcher) in (u.LEGACY_LAUNCHER, u.UNIFIED_LAUNCHER), "launcher binding mismatch")
        for revision in (state.get("source"), state.get("target")):
            u.require(isinstance(revision, str) and re.fullmatch(r"[a-f0-9]{40}", revision), "invalid journal revision")
        source, target = (root / "releases" / state[k] for k in ("source", "target"))
        active = (root / "current").resolve(strict=True)
        u.require(active in (source, target) and descriptor.get("revision") in (state["source"], state["target"]),
                  "active release is outside transaction")
        archive = directory / "package.tar.gz"
        u.regular(archive, directory)
        u.require(u.digest(archive) == state.get("packageSha256"), "recovery package changed")
        manifest, scratch, payload = package.read_outer_package(archive, key)
        try:
            u.require(manifest.get("revision") == state["target"]
                      and supports_source(manifest, state["source"])
                      and manifest.get("releaseProvenance", {}).get("kind") == "unified-production-update"
                      and manifest.get("signer", {}).get("keyId") == u.KEY_ID, "recovery manifest mismatch")
            migration_plan = None
            if state.get("migrationStarted"):
                u.require("finalCheckpoint" in state, "migration checkpoint missing")
                checkpoint.verify_checkpoint(directory, state["finalCheckpoint"])
                source_schema = state["finalCheckpoint"]["schemaVersion"]
                migration_plan = migrations.plan_for(manifest, state["source"], source_schema)
                u.require(state.get("migrationPlan") == migrations.identity(migration_plan),
                          "recovery migration plan mismatch")
                package.check_manifest(dict(manifest, database=migration_plan["database"]),
                    dict(descriptor, revision=state["source"], schemaVersion=source_schema))
                allowed = (source_schema, migration_plan["database"]["schemaTo"])
            else:
                allowed = None
            if active == target:
                u.require("finalCheckpoint" in state, "final checkpoint missing")
                checkpoint.verify_checkpoint(directory, state["finalCheckpoint"])
                u.verify_release(payload, target, flat=True)
                u.require(u.digest(target / "install/offgrid-unified-launcher.sh") == u.UNIFIED_LAUNCHER,
                          "target launcher mismatch")
            else:
                # Revalidate the source independently before permitting a restart.
                context(root, launcher, binding, fingerprint, core_sha, allowed_schemas=allowed)
            for name in SUPERVISORS:
                u.regular(root / "supervisor" / name, root)
                u.require(u.digest(root / "supervisor" / name) == u.digest(active / "supervisor" / name),
                          "recovery supervisor mismatch")
            u.require(u.digest(root / "supervisor/termux_core.sh") == core_sha, "unsupported supervisor")
            env, db = root / "config/runtime.env", root / "data/nomad.db"
            u.regular(env, root); u.regular(db, root)
            actual_schema = u.database_schema(db)
            u.require(actual_schema in allowed if allowed else actual_schema == descriptor["schemaVersion"],
                      "database schema changed")
            ctx = dict(root=root, env=env, launcher=launcher)
            process = get_service_state(ctx)
            if process == "running":
                verify_process(ctx, active)
            if migration_plan is not None:
                if not state.get("migrationCompleted"):
                    u.require(active == source and not target.exists() and process == "stopped",
                              "incomplete migration requires a stopped source")
                    staged = directory / "release"
                    checkpoint.verify_staged_release(staged, manifest)
                    u.verify_release(payload, staged, flat=True)
                    u.require(u.digest(staged / "install/offgrid-unified-launcher.sh") == u.UNIFIED_LAUNCHER,
                              "target launcher mismatch")
                    apply_migrations(directory, dict(ctx, db=db, config=root / "config"),
                                     manifest, migration_plan, state, journal)
                else:
                    u.require(actual_schema == migration_plan["database"]["schemaTo"], "migrated schema changed")
                    migrations.verify_config(root / "config", migration_plan, state["migrationRecords"])
                if active == source and not target.exists():
                    u.require(process == "stopped", "migrated source must remain stopped")
                    staged = directory / "release"
                    checkpoint.verify_staged_release(staged, manifest)
                    u.verify_release(payload, staged, flat=True)
                    retain_authorization(root, state["target"], scratch, resume=True)
                    os.rename(staged, target)
            if active == source and target.exists():
                u.require(process == "stopped" and "finalCheckpoint" in state,
                          "interrupted switch requires a stopped server and verified checkpoint")
                checkpoint.verify_checkpoint(directory, state["finalCheckpoint"])
                u.verify_release(payload, target, flat=True)
                u.require(u.digest(target / "install/offgrid-unified-launcher.sh") == u.UNIFIED_LAUNCHER,
                          "target launcher mismatch")
                auth = root / "update/release-auth"
                for name, ext in (("manifest.json", ".json"), ("manifest.sig", ".sig"), ("payload.tar.gz", ".tar.gz")):
                    u.regular(auth / (state["target"] + ext), root)
                    u.require(u.digest(auth / (state["target"] + ext)) == u.digest(scratch / name),
                              "target authorization mismatch")
                link = root / ("current." + ident + ".recover")
                os.symlink("releases/" + state["target"], link)
                os.replace(link, root / "current")
                u.sync_dir(root)
                active = target
            if active == target:
                auth = root / "update/release-auth"
                for name, ext in (("manifest.json", ".json"), ("manifest.sig", ".sig"), ("payload.tar.gz", ".tar.gz")):
                    u.regular(auth / (state["target"] + ext), root)
                    u.require(u.digest(auth / (state["target"] + ext)) == u.digest(scratch / name),
                              "target authorization mismatch")
                schema = migration_plan["database"]["schemaTo"] if migration_plan else descriptor["schemaVersion"]
                u.atomic_json(dpath, dict(descriptor, revision=state["target"], schemaVersion=schema))
                install_launcher(ctx, target)
            if process == "stopped":
                run_supervisor(ctx, "start")
            checkpoint.health_check(checkpoint.trust.read_env(env))
            verify_process(ctx, active)
            state["phase"] = "complete" if active == target else "cancelled"
            state["reconciled"] = True
            u.atomic_json(journal, state)
            return state
        finally:
            shutil.rmtree(scratch, ignore_errors=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="action", required=True)
    sub.add_parser("status")
    inspect = sub.add_parser("inspect-package")
    inspect.add_argument("--package", required=True, type=Path)
    prep = sub.add_parser("prepare")
    prep.add_argument("--package", required=True, type=Path)
    prep.add_argument("--sha256", required=True)
    prep.add_argument("--confirm", required=True)
    act = sub.add_parser("activate")
    act.add_argument("--id", required=True)
    act.add_argument("--confirm", required=True)
    rec = sub.add_parser("recover")
    rec.add_argument("--id", required=True)
    rec.add_argument("--confirm", required=True)
    args = p.parse_args()
    home = Path.home()
    u.require(os.environ.get("PREFIX") == "/data/data/com.termux/files/usr"
              and home == Path("/data/data/com.termux/files/home"), "Termux required")
    root = home / "offgrid-prebuilt"
    launcher, binding = Path(os.environ["PREFIX"]) / "bin/offgrid", home / ".offgrid-command-root"
    if args.action == "recover":
        state = recover(root, launcher, binding, args.id, args.confirm)
        print(json.dumps(dict(id=state["id"], phase=state["phase"], target=state["target"])))
        return
    if args.action == "status":
        u.private_dir(root)
        u.private_dir(root / "update")
        u.regular(root / "update/runtime.json", root)
        result = []
        for directory in pending(root):
            state = json.loads((directory / "journal.json").read_bytes())
            result.append(dict(id=directory.name, phase=state.get("phase"), version=state.get("targetVersion")))
        print(json.dumps(dict(pending=result)))
        return
    ctx = context(root, launcher, binding)
    if args.action == "status":
        result = dict(revision=ctx["descriptor"]["revision"], pending=[p.name for p in pending(root)])
    elif args.action == "inspect-package":
        archive = args.package
        u.regular(archive, archive.parent)
        manifest, scratch, _ = package.read_outer_package(archive, ctx["key"])
        try:
            validate_manifest(ctx, manifest)
            result = dict(version=manifest["version"], revision=manifest["revision"],
                          sha256=u.digest(archive), requiredBytes=manifest["storage"]["requiredBytes"],
                          expandedBytes=sum(f["size"] for f in manifest["package"]["files"]))
        finally:
            shutil.rmtree(scratch, ignore_errors=True)
    elif args.action == "prepare":
        u.require(args.confirm == "PREPARE OFFGRID", "explicit preparation confirmation required")
        state = prepare(ctx, args.package, args.sha256)
        result = dict(id=state["id"], phase=state["phase"], target=state["target"])
    else:
        state = activate(ctx, args.id, args.confirm)
        result = dict(id=state["id"], phase=state["phase"], target=state["target"])
    print(json.dumps(result))


if __name__ == "__main__":
    try:
        main()
    except (u.Rejected, package.UpdateError, OSError, ValueError, checkpoint.MigrationError) as exc:
        print("OFFGRID update rejected: " + str(exc), file=sys.stderr)
        sys.exit(1)
