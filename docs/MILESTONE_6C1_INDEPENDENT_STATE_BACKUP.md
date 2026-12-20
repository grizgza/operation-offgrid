# Milestone 6C.1 — Independent Application-State Backup Engine

**Result: CONDITIONAL PASS for local implementation and disposable fixtures. Production backup export is not approved or performed; production update remains NO-GO.**

| Identity | Value |
|---|---|
| Repository branch / HEAD at start | `modernize-termux` / `fe15dfd59ce5265e44af971ddcbee5191bf3ba4b` |
| Production revision (last accepted record) | `a35452f` |
| Backup format | `OFFGRID-APPLICATION-STATE` v1 (`.ogb`) |
| Implementation | `admin/scripts/backup-engine.mjs`, `admin/scripts/offgrid-backup.mjs` |
| Test suite | `admin/tests/production/application-state-backup.test.mjs` |

## Scope and preservation

The work reviewed the current source-to-managed update and paired-checkpoint design and reused its SQLite backup-API pattern, integrity check, ledger inspection, manifest/checksum discipline, explicit runtime identity, no-auto-rollback behavior, and external-content path treatment. Independent backups are separate from updater checkpoints. The work used only synthetic SQLite/configuration fixtures. No production database, environment file, APP_KEY, service data, content, recovery artifact or Termux runtime was read or exported. No production process or Kolibri service was invoked. No restore, update, migration, restart, cleanup, relocation, package build or browser route was added.

## Implemented engine

The local CLI supports `inventory`, `estimate`, `create`, `verify` and sanitized `summary`. It requires an explicit runtime root, database, source revision, destination and authorized destination root. It requires one each of `app-key`, `runtime-env` and `storage-registry`, plus either the private `auth-config` file or an explicit absent/passwordless marker. It rejects a missing migration ledger, confirms any literal APP_KEY in the selected runtime environment and process environment matches the persisted key without outputting either value, and preserves the exact selected file bytes/modes inside the encrypted payload. It fingerprints the paired config files before and after capture and refuses publication if they changed. The app's `credential-lock.sqlite` is not copied: it is a short-lived coordination lock, not application user state; a future production preflight must prove no credential/update mutation is in progress. Production-root capture in Termux is additionally gated; that flag is not a substitute for separately approved production export.

SQLite is captured with `better-sqlite3`'s SQLite backup API, not by copying a live database. Snapshot verification checks `integrity_check`, `user_version`, table inventory and migration-ledger count/digest. The test exercised an actively written WAL database and verified a coherent, integrity-valid snapshot. Files are copied into a mode-restricted private work area and streamed through tar assembly and encryption. User-selected files outside the runtime are explicit single-file inputs; external content paths are recorded inside the encrypted manifest and excluded from payloads.

The v1 container uses standard PBKDF2-HMAC-SHA256 (600,000 iterations) to derive a 256-bit key from a random 16-byte salt, then AES-256-GCM with a random 12-byte nonce and 16-byte authentication tag. Node built-in crypto is used. The outer header contains only format and cryptographic parameters and is authenticated as GCM AAD; the manifest, revision, paths, storage assignments, checksums, categories, database metadata and service report are encrypted. The passphrase is entered twice through hidden TTY input, never accepted on the command line, stored beside the archive, logged or derived from APP_KEY. No cryptographic dependency was added. See [format v1](OFFGRID_BACKUP_FORMAT.md) and [CLI guide](OFFGRID_BACKUP_CLI_GUIDE.md).

The destination must already exist inside an explicitly authorized root. Symlink components beneath that root, path escapes, application/runtime destinations, Termux-private destinations when identified, collisions and insufficient destination/private-temporary space fail closed. A same-directory hidden `.partial` is authenticated and fully verified before rename to `.ogb`. A hard process kill may leave `.partial`; it is not presented as a valid backup. Verification decrypts into a private scratch directory, checks safe tar member paths/types, checks all member sizes/digests, validates SQLite and the ledger, then removes only its own scratch directory. No guarantee of flash secure erase is made.

No restoration execution, scheduled backups, remote/browser endpoint, automatic retention, cloud upload or service lifecycle action exists. The CLI is local-only.

## Optional-service adapter disposition

The adapter registry defines a consistent report contract for identity/version, installed/running state, required paths, estimated size, running-safety, pause requirement, included/excluded state and status. The engine cannot treat a caller-supplied `complete` label as proof. Installed services are currently `metadata-only`; unknown services are `unsupported`; explicit absence is `not-installed`. Therefore an installed or unknown service yields **partial**, never complete. This is intentionally conservative: service-specific exporters have not been implemented or physically inventoried.

| Service | Core state represented by the app snapshot | Not copied / current adapter disposition |
|---|---|---|
| Kiwix | OFFGRID service/settings metadata if present in the core DB or selected config | ZIM files excluded; service-specific state adapter unverified. |
| Maps | Map metadata/markers/assignments represented in core DB/registry | PMTiles excluded; archive consistency not separately sampled. |
| CyberChef | OFFGRID integration/settings metadata | Installed assets treated as reproducible; no service data adapter. |
| Native AI | Conversation and preference records in core DB | GGUFs and inference binaries excluded; runtime/model state not fully captured. |
| EmulatorJS | Game metadata/favorites/preferences in core DB | ROMs/artwork excluded. |
| Translation | Installation/language-pack metadata represented in core DB | Language model packs excluded. |
| Books | Document/library metadata and reading progress represented in core DB | Books/PDFs excluded; reconnection required. |
| Notes | Native notes/tags/documents/progress stored in core DB | Any attachment/file root must be explicitly inventoried and selected. |
| Native File Manager | Storage assignments/authorization metadata in core DB and registry | Referenced files excluded; assignments are never silently redirected. |
| Copyparty | Possible OFFGRID integration metadata | Effective config/share roots not freshly inspected; service-specific data unsupported and may need a pause. |
| Plex | OFFGRID connection configuration if held in core state | Plex database/media excluded; no Plex server backup. |
| Redis | None in v1 payload | RDB/AOF/queue consistency adapter not implemented; unsupported, pause/snapshot method required. |
| Kolibri | None in v1 payload | Exact installed beta source was unavailable locally; unsupported and requires exact-version isolated verification or a separately approved managed pause. |

Native Note/Document records reside in the OFFGRID database table families described in the existing backup design. No separate attachment root or current production service inventory was read. The exact current canonical storage assignments and optional service versions/running states remain an explicit pre-production inventory requirement. This state archive does not include external music, ROMs, books, ZIM, maps, models, language packs or Kolibri channel content, and does **not** claim complete Termux-loss recovery.

### Kolibri consistency finding

The repository contains the pinned Kolibri requirement and the OFFGRID theme wheel, but no `kolibri-0.20.0b1` application source/wheel or installed Python package source. We did not download a Kolibri runtime or invoke any Kolibri command. Upstream user documentation describes `kolibri manage dbbackup` producing a timestamped local `.dump` and `dbrestore` as intended for restoration on the same device; the documentation does not establish this pinned beta's live SQLite WAL behavior or the full set of databases/resources. The pinned `dbbackup` behavior is therefore **not proven**. The adapter refuses raw live database copying and remains pause/isolated-verification-required. [Kolibri command-line backup/restore documentation](https://github.com/learningequality/kolibri-docs/blob/develop/docs/manage/command_line.rst) · [Kolibri user-data backup discussion](https://community.learningequality.org/t/backup-user-data/860).

## Focused verification

Using Node 24.24.0, the focused test file passed **13/13**. It covers encrypted round-trip and format header, active SQLite WAL writes, synthetic table and migration-ledger verification, APP_KEY/runtime-env/storage-registry/auth pairing and mismatch rejection, configuration changes across the capture boundary, external content exclusion, optional-service partial classification, wrong passphrase, ciphertext/tag tampering, unsupported format version, absent files, insufficient destination and private temporary storage, authorized destination containment, symlink escape, app-root and Termux-private rejection, collision preservation, interrupted-creation cleanup, sanitized output, progress phases and rejection of CLI passphrases. Node 24 TypeScript typecheck passed. `node --check` passed for both implementation modules; ESLint passed on the three changed JavaScript files. A frontend/backend production build was not necessary because no application TypeScript/UI, dependency manifest or production build graph changed. No full regression suite was run.

The tests validate generated bundles end to end through decryption, path checks, checksum checks and database verification; no restore was performed. They use disposable fixtures and synthetic identity only.

## Storage and production size

At task start, Mac free space was 12,609,332 KiB (~12.02 GiB); after commit and push it was 6,450,540 KiB (~6.15 GiB), a filesystem-wide decrease of 6,158,792 KiB (~5.87 GiB). The test fixtures were temporary and removed, and no large build or package was run, so this change is not attributable to this milestone; unrelated concurrent/system storage use is unresolved. No unrelated files were removed. A fresh read-only ADB check measured Moto shared/internal free space of 14,002,020 KiB (~13.35 GiB), compared with 14,002,752 KiB (~13.35 GiB) at start, and microSD free space of 53,783,680 KiB (~51.29 GiB), unchanged. Moto internal is below the 20 GiB warning threshold; no installation, large build or content download was started. The user-specified historic 50 MiB core-state estimate remains only a floor. The last reported OFFGRID DB is 45.56 MiB; a live WAL and optional-service/inventory estimates are not included in that older figure. Redis, Kolibri database, Copyparty shares and service-specific state remain unmeasured. The engine's estimate accounts for an observed DB main+WAL, selected files, tar overhead, one destination archive, and approximately three private temp payload copies at peak; it cannot pre-estimate uninspected services or huge file roots.

No task-created Android file or staging artifact was created. Tests created and removed only their temporary synthetic fixture directory. The one exploratory `/tmp/test-tar-v8.tar` file (6,656 bytes, created by this task) was removed; no retained or user files were touched. The engine reserves approximately three payload copies in private scratch at verification peak and one archive at destination; combined capacity is checked when both paths share a filesystem. Mac delta is filesystem-wide and not reliably attributable to local checks; the observed 5.87 GiB reduction is recorded as unresolved storage impact.

## 6C.2 isolated restoration plan

1. Select a synthetic encrypted fixture and verify v1 format, AEAD tag, manifest/member checksums, database integrity/ledger and application/Node/native ABI compatibility. Reject unsupported format or mismatched app/schema before mutating a target.
2. Create a fresh explicitly marked isolated runtime, database, config, service namespace, ports and temporary roots. Reconfirm production paths are excluded and obtain approval naming the isolated target/checkpoint before restoration execution.
3. Enter the recovery passphrase interactively. Keep decryption/scratch mode 0700/0600; never write plaintext into shared storage. Preserve APP_KEY byte-for-byte and verify its effective runtime source. Restore the paired config and DB only into the isolated root; run only compatible declared migrations after identity/schema checks.
4. Reconnect external storage roots from encrypted assignment metadata. Validate actual path identity, permissions and representative checksums. Missing volumes remain unavailable; never redirect content to internal storage. Large external libraries remain outside the state bundle.
5. Restore optional services only through a same-version verified adapter. Kolibri requires beta1 source verification and its supported dbbackup/dbrestore path, or a separately approved managed pause if an isolated run cannot establish consistency. Redis requires an RDB/AOF consistency adapter. Unsupported Copyparty and other service data remain explicit acceptance gaps.
6. Validate config/key hash equivalence without printing secrets, SQLite integrity and migration ledger, synthetic user state, service reports, content references, authorization boundaries and health. Repeat one managed isolated restart and verify persistence. Do not auto-activate or roll back on failure; preserve both states and stop for explicit restoration approval.
7. Keep the verified encrypted archive and independent recovery credential separate; do not clean fixtures/runtimes until evidence is saved and exact-path cleanup is approved.

## Remaining gates / readiness

6C.1 is **CONDITIONAL PASS for the local engine prototype**. It is ready for 6C.2 fixture-level isolated restore design/implementation, but not for a production backup export. Before first production capture: perform a narrowly scoped read-only path/version/size inventory; prove the selected external destination and peak capacity; verify runtime environment/key/storage registry pairing and actual storage roots; implement or separately plan Redis, Copyparty and required service adapters; acquire exact Kolibri beta source/behavior evidence; determine whether any service pause is needed; and obtain separate owner approval for that exact export. Production migrations/updates remain **NO-GO** until 6C.1 plus 6C.2 and all existing readiness gates pass.
