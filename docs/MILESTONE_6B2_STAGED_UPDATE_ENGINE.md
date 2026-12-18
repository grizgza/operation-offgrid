# Milestone 6B.2 — Isolated Staged Update Engine Prototype

## Result

**CONDITIONAL PASS for the isolated prototype; production update remains NO-GO.** Implemented a signed-package verifier, fixture-only staging/activation command, durable transaction record, WAL-aware SQLite/config checkpoint, synthetic migration, health verification, and explicit paired recovery. The focused fixture suite passed **18/18**. No production files, services, runtime settings, database, secrets, content or recovery artifacts were modified.

This is intentionally not a production updater. Every command requires `--fixture-only`; the runtime must be marked `fixtureOnly: true`, and its resolved root must be inside the OS temporary directory. The utility refuses paths outside that boundary. The disposable fixture hooks model stop/start/health and are not the production Termux supervisor.

## Implementation

- Utility: [`install/offgrid_update_prototype.py`](../install/offgrid_update_prototype.py)
- Focused integration fixtures: [`scripts/test-offgrid-update-prototype.py`](../scripts/test-offgrid-update-prototype.py)
- Base architecture: [6B.1 audit](MILESTONE_6B1_UPDATE_ARCHITECTURE.md) and [update/migration design](OFFGRID_UPDATE_AND_MIGRATION_DESIGN.md)

The utility supports `prepare`, `status`, `cancel`, `activate`, and fixture-only `recover` commands. It accepts only an explicitly targeted runtime fixture; there is no default production path. Existing prebuilt fresh-install initialization is never invoked.

Example commands for a disposable fixture:

```sh
python3 install/offgrid_update_prototype.py prepare \
  --runtime /tmp/offgrid-fixture \
  --archive /tmp/offgrid-update.tar.gz \
  --trusted-key /tmp/disposable-test-public.pem \
  --fixture-only

python3 install/offgrid_update_prototype.py status \
  --runtime /tmp/offgrid-fixture --fixture-only

python3 install/offgrid_update_prototype.py activate \
  --runtime /tmp/offgrid-fixture --update-id <uuid> \
  --confirm 'ACTIVATE <uuid>' --fixture-only
```

`cancel` requires `CANCEL <uuid>` and is allowed only before quiescing; it preserves staged files and journal evidence. `recover` requires `RESTORE <uuid>`, can target only a `recovery-required` disposable fixture, and restores the checkpointed DB/config and previous release. No automated rollback occurs.

## Manifest and signature

The package is a local tar.gz container with exactly three regular members: `manifest.json`, raw `manifest.sig`, and `payload.tar.gz`. The Ed25519 detached signature verifies the exact canonical JSON manifest. The manifest includes:

- Manifest and package format versions, app version, release and source revisions.
- Android platform/architecture, Node major and module ABI, and required runtime compatibility.
- Supported install type and exact prior revision.
- Database `schemaFrom`, `schemaTo` and contiguous migration IDs/paths.
- Payload compressed length/hash and signed per-file path, length and SHA-256 records.
- Required storage plus safety margin.
- Native module load requirements, optional-service compatibility declarations and release provenance/key ID.

The verifier rejects untrusted or invalid signatures, payload tampering, duplicate or traversal paths, links/special archive members, incompatible platform/Node ABI/schema/upgrades, unavailable native modules, missing/ambiguous `APP_KEY`, inadequate storage and concurrent operations before activation. Required native modules are probed through Node from the staged release. SHA-256 is integrity checking; Ed25519 authenticates the manifest. The suite generated a disposable private key under its temporary directory and removed it after testing. **No private or production signing key is committed or introduced.** A production trust root and key rotation policy remain future work.

The test fixtures declare Android ARM64 and Node ABI 137 in their synthetic runtime descriptor. They test compatibility decisions but do not run the package in Termux and do not establish production native-module compatibility.

## Runtime descriptor and configuration guard

Disposable roots carry a format-1 `offgrid-runtime.json` explicitly declaring `installType` (`source` or `prebuilt`), release pointer, runtime/database/config paths, schema and migration ledger, Node/ABI/platform, config files, and isolated service hooks. The utility resolves all paths under the fixture root, requires a private config file and exactly one literal nonempty `APP_KEY` assignment in the declared key file, and never generates a key or initializes a replacement database.

These fixtures represent source-shaped and prebuilt-shaped release selection. The source fixture keeps its old source release under the fixture root and switches a fixture pointer. It does **not** prove the real production source checkout, which lives outside `$NOMAD_HOME`, can be adopted safely. Production effective key source/precedence, migration ledger, and exact runtime mapping remain unresolved from 6B.1.

## Checkpoint and transaction lifecycle

`prepare` verifies package, compatibility and storage, takes an online-consistent SQLite backup using Python SQLite's backup API (including active WAL state), snapshots only the explicitly declared config files, verifies DB integrity and hashes, stages immutable payload files, then persists a private mode-600 transaction JSON. It does not stop the fixture service or migrate the DB.

`activate` requires exact UUID confirmation, rechecks the previous pointer, calls the fixture stop hook, makes and verifies a final checkpoint, applies only signed declared migrations, checks schema/integrity, atomically switches the fixture pointer, starts the fixture service, checks its loopback HTTP health hook, and retains the previous release. Transaction phases are atomically written with fsync/rename and include validation, extraction/staging, checkpoint, migration, activation, health and terminal states. A nonterminal record blocks another update; evidence is not automatically deleted.

If a post-migration health check fails, the transaction remains `recovery-required`. The test-controlled `recover` command requires explicit confirmation and restores the paired database/config checkpoint and previous release. The failure test verified the restored schema, preserved synthetic note row and config hash, and healthy previous release. This is fixture recovery evidence only; production recovery requires a separate approval and 6C-grade restore procedure.

## Focused verification

Command: `python3 -m py_compile install/offgrid_update_prototype.py scripts/test-offgrid-update-prototype.py && python3 scripts/test-offgrid-update-prototype.py`

The test command required elevated execution because the sandbox blocks local loopback bind. All servers bound only to `127.0.0.1` on disposable ports and were stopped; a post-run process check found no remaining fixture health servers.

| Check | Result |
|---|---|
| Source-shaped runtime package preparation | Pass; health remained available and DB file unchanged during staging |
| Prebuilt-shaped runtime preparation/activation | Pass |
| Ed25519 test-signature validation | Pass |
| Invalid signature / payload tampering | Rejected before activation |
| Unsupported platform and Node ABI | Rejected |
| Missing native dependency | Rejected |
| Unsafe payload member and traversal release ID | Rejected |
| Missing `APP_KEY` | Rejected; no replacement key created |
| Insufficient declared free storage | Rejected before staging |
| Concurrent update lock | Rejected |
| Explicit runtime targeting | Non-temporary path rejected |
| SQLite WAL snapshot | Pass; uncheckpointed fixture write appeared in recovery checkpoint |
| Synthetic migration and DB integrity | Pass; version 1→2 and prior fixture record retained |
| Persistent transaction state / staged cancellation | Pass; records survived command process exit and cancellation preserved evidence |
| Post-migration failed health and explicit paired restore | Pass |
| Optional service metadata/content/Redis references | Hashes unchanged across activation |
| Previous release retention | Pass |
| Fixture service cleanup | Pass; no test process remained |

Total: **18/18**. `git diff --check` passed. No application build or broad test suite was necessary for this standalone prototype.

## Defects and remaining compatibility blockers

- Production `APP_KEY` location/precedence and exact complete config set have not been established. The implementation fails closed on a missing or ambiguous fixture key, but does not inspect production.
- The production Adonis migration ledger and its schema compatibility mapping remain unknown.
- The real source-based production application is outside `$NOMAD_HOME`; no production path adapter or source-to-prebuilt activation was implemented.
- Fixture hooks are synthetic. Integration with the real managed supervisor, process locking, Termux filesystem behavior, Android Node ABI and production port/LAN settings has not been tested.
- The artifact's current optional `@openzim/libzim` binding limitation and other optional runtime dependencies remain compatibility gates.
- Production signing keys/trust policy do not exist in this prototype. Test signature provenance must not be mistaken for trusted release signing.
- The prototype uses allocated-free-space preflight based on signed declared requirement and logical file bytes; exact Termux allocation and production checkpoint size must be measured in 6B.3.

## Readiness

**6B.3: CONDITIONAL GO for isolated Termux compatibility work only.** First establish the effective production config/key and migration ledger through safe inspection, then rehearse a cloned source runtime using the real supervisor and Android-native package. Demonstrate paired restore and optional service compatibility. Production update/migration remains NO-GO and requires separate owner authorization. No deployment, production migration, service restart, rollback or cleanup occurred in 6B.2.
