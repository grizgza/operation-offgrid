# Milestone 6C.2A — Independent Application-State Restoration

**Result: PASS for local implementation and synthetic fixtures.** Production and Moto were not changed. No production backup was created or restored, and 6C.2B was not started.

## Implementation

Extended the existing local Node CLI and `.ogb` format v1 implementation in `admin/scripts/backup-engine.mjs` and `admin/scripts/offgrid-backup.mjs`.

- `target-profile` reads a compatible target release's initialized schema database and reports only platform, architecture, Node major/native module ABI, supplied verified release revision, SQLite `user_version`, migration-ledger row count and digest.
- `plan-restore` authenticates/decrypts a bundle in a private temporary directory and validates the v1 format, manifest, member list, every payload size/SHA-256, SQLite integrity, schema and migration-ledger fingerprint, required identity/configuration categories, APP_KEY pairing, explicit protected roots, new-child destination containment, and target/temporary storage.
- `restore` requires the plan's confirmation code, repeats validation, stages in a mode-0700 `.offgrid-restore-incomplete-*` directory, writes mode-0600 files, verifies the copied database and member checksums, then atomically publishes only into a new target directory. Its journal remains `incomplete` through staging and publication and is marked `complete` only after the new target is published. Errors/interruption leave an identifiable incomplete state; no production activation or rollback exists.
- Restored state includes `data/nomad.db`, exact APP_KEY/configuration and auth files, the storage registry, and all other explicitly included files. It does not migrate the database or start application services.
- A private `content-reconnection.json` preserves the source registry and external-reference metadata and marks recorded paths available/unavailable. Content is never copied, relocated, redirected or substituted.

Passphrases remain hidden interactive input. They are not accepted on the command line. Output and journals contain no decrypted APP_KEY or configuration values. The target compatibility profile must come from the separately verified target release/schema, not from the backup being restored. Exact release revision, platform, architecture, Node major/ABI, schema version and migration ledger identity must match; otherwise restoration fails before writes.

## Verification

Focused command, `node --test tests/production/application-state-backup.test.mjs tests/production/application-state-restore.test.mjs`:

| Check | Result |
|---|---:|
| Existing encrypted backup regression suite | 13/13 passed |
| Restore plan and independent state recovery, including user/auth records, settings, notes, cards, identity, included-file hash and external assignments | Passed |
| Target compatibility profile contains runtime/schema fingerprints only | Passed |
| Wrong passphrase, corrupted/authentication failure, incompatible revision/schema/ledger | Rejected |
| Unsupported outer format (reused existing backup test), traversal and symlink archive members | Rejected |
| Existing, protected-production, escaped and symlinked destinations; missing protected-root declaration | Rejected |
| Wrong confirmation; interrupted restore leaves no target and an incomplete journal | Passed |
| Insufficient target storage | Rejected |
| Restore source installation unavailable during restore operation | Passed |
| **Combined focused tests** | **20/20 passed** |

`npx eslint scripts/backup-engine.mjs scripts/offgrid-backup.mjs tests/production/application-state-restore.test.mjs` passed. `npm run typecheck` passed. The CLI help path was checked. No full app build or browser suite ran.

Tests use a disposable encrypted fixture and automatically remove only their own temporary directory. One content assignment resolves to a synthetic directory and one deliberately missing path; the report preserves both assignments and marks their availability without moving content.

## Supported and unsupported recovery

Supported in 6C.2A: the encrypted bundle's core application state and its explicitly included regular files, verified SQLite database and migration ledger, APP_KEY/config/auth/storage configuration, database-resident user/application records, and external-content location metadata.

Not provided: application/runtime binaries, native modules, automatic service provisioning, database migrations, service start/activation, Redis persistence, Kolibri account/progress databases, Copyparty state, or external books, ROMs, media, maps, ZIMs, AI/translation models and educational content. Optional-service adapters are reserved for 6C.2B. The restored tree is recovery material, not a runnable installation until a separately provisioned compatible release and authorized external content are available.

## Storage and scope

Mac filesystem free space before implementation/testing: **20,634,260 KiB (19.68 GiB)**. Latest measured reading after verification and final push: **20,200,952 KiB (19.27 GiB)**, a decrease of **433,308 KiB (0.41 GiB)**. This change is not confidently attributable to the focused tests/typecheck; temporary fixture roots were removed by test cleanup and no build/package/download/install was run. The owner-specified 20 GiB target was not met, so no large operation was started. The read-only Moto capacity attempt (`adb devices -l` followed by `adb shell df`) was blocked before device access because the sandbox prevented ADB's local smartsocket listener (`Operation not permitted`); no device write occurred and current Moto capacity remains unmeasured. Existing dependencies were reused. No task-created fixture directory was retained; no pre-existing user documents or acceptance evidence were staged or changed.

## Remaining limits and next gate

- The compatibility profile is an explicit operator-supplied revision paired with an initialized target schema database. Operators must verify that release identity independently before using the profile.
- If a process is killed during restore, the hidden incomplete staging directory intentionally remains with mode 0700 and an incomplete journal. It requires separate review; this CLI does not clean it up.
- Content availability is a point-in-time filesystem-path check only; it does not verify each external library's internal inventory or checksums.
- No physical Moto restore, production data, production backup, service restart or migration was exercised.
- 6C.2B service-specific adapters and any production restoration remain separate work and approval gates.
