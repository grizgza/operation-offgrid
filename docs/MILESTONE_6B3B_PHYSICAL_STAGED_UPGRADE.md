# Milestone 6B.3B — Physical Staged Upgrade and Persistent State Preservation

## Result

**CONDITIONAL PASS for signed activation, paired checkpoint creation, managed restart and isolated persistent-state comparison on Android. Production update remains NO-GO.** The isolated Moto runtime moved from the retained 6B.3A release to a distinct signed test build identity, served health HTTP 200, survived one managed restart, and was stopped through its supervisor. No production release, database, process, configuration or content was changed.

This was not a source-code upgrade or a schema-changing migration. The test-signed replacement was built from the same application source payload as the previous release (`85f4c82d27f029b8990f8556a549f9def9fd72f2`) and added signed rehearsal metadata. It proves that the updater can activate a distinguishable build identity in its marked Android test runtime; it does not prove compatibility with new application code, a production-shaped path adapter, real migrations, or paired restore after failure.

## Target, build and transaction

| Item | Result |
|---|---|
| Device | Moto G Power (2026), ARM64, native Termux |
| Isolated runtime | `6b3a-20261218-a12f-5c7d4e`, `$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e` |
| App / Redis ports | `127.0.0.1:18087` / `127.0.0.1:16382` |
| Previous release | `85f4c82d27f029b8990f8556a549f9def9fd72f2` |
| Replacement test revision | `6b3b-test-a9c10d2` |
| Signed build ID | `6b3b-android-rehearsal-a9c10d2` |
| Payload source revision | `85f4c82d27f029b8990f8556a549f9def9fd72f2` (unchanged source code) |
| Package size / SHA-256 | 151,721,372 bytes / `9d908aaf8a1836778195b18461714d9dcc360f07f686ef0eabab9b4d70b8da7a` |
| Transaction | `26a0ef2f-dd82-4ac8-944d-88ed58f57213`, `complete` |
| Managed health | HTTP 200 after activation and after restart |

The test-only packager now accepts a validated `--build-id` and includes `offgrid-build.json` in the signed payload. The runtime marker, canonical root, runtime ID, source and replacement identities, active pointer, package signature, previous-release availability, key source, database path, production target rejection and staging integrity were checked before activation. The production path was rejected by the updater's Android-test-only safeguards. The disposable signing key remained in the isolated runtime and was not committed.

The activation ran through the existing updater and managed Termux supervisor: update lock, quiescence, final paired database/config checkpoint, no-op migration phase, active pointer switch, managed startup, health verification and durable transaction completion. The old release and prior staged package were retained. The paired final checkpoint is retained and its database passes `PRAGMA integrity_check`; its allocated size is 274,432 bytes. No rollback or restore was attempted.

## Persistent-state comparison

The pre-activation and post-activation comparison verified:

- SQLite integrity `ok`; `PRAGMA user_version=0`; the 33-entry `adonis_schema` migration ledger and its digest were unchanged.
- Logical table names, row counts and primary-key identity digests matched. No replacement database was created.
- The isolated effective `APP_KEY` source was exactly one valid assignment and compared equal after activation; the value was never emitted.
- Hashes of all synthetic fixture files matched. Runtime descriptor content roots, supervisor hooks, settings/auth/LAN/storage/custom-card/note/optional-service metadata fixtures and representative content fixture files were unchanged.
- No migrations were declared or executed. This is not real schema migration verification.
- Optional-service fixture metadata was preserved, but optional engines and their actual runtime behavior were not tested.

After activation, a synthetic custom dashboard card was added through the isolated browser UI and remained visible after the managed restart. Because this card was created after activation, it demonstrates restart persistence only; it is not part of the pre/post activation comparison. The 6B.3A synthetic `notes.md` file checksum remained unchanged, but the Notes interface reported that its configured storage was unavailable and displayed no note. The File Manager and Storage Settings pages rendered, but the inherited Books assignment pointed to a missing location and no authorized synthetic content root was registered for that UI. No storage assignment was changed to force these checks. Therefore actual Notes access and File Manager access to synthetic content are **not verified**.

Android Chrome rendered the updated Command Center, Custom Service Cards/Settings, Storage Settings and File Manager. Easy Setup loaded after the managed restart. Selecting the local Digital Basecamp profile and advancing to the Content step rendered the AI Models section; the `IconCpu` SVG was present. No content or model download was selected. The initial Easy Setup navigation happened during the restart window and Chrome showed a connection error; reopening after HTTP 200 rendered normally. This transient browser result is not treated as an application crash or as a new defect.

## Restart, stop and production preservation

One managed restart completed successfully. After restart, the replacement pointer and complete transaction remained active; database integrity, schema/table row counts, migration ledger, config/key-source hash, synthetic fixture checksums and the paired checkpoint matched the immediate pre-restart baseline. The synthetic card was visible on the Command Center after restart. No duplicate migration occurred.

After browser verification, the isolated runtime was stopped through `$ROOT/supervisor/nomad_termux.sh stop`. HTTP health on port 18087 and Redis on 16382 were unavailable, managed PID records were removed, and a read-only `/proc` scan found no process with a working directory under the isolated runtime. The updated runtime, previous release, transaction record, synthetic fixtures, test key and checkpoint remain on device for 6B.3C.

The read-only production check after the exercise returned application health HTTP 200 and SQLite integrity `ok` (`user_version=0`, 33 `adonis_schema` entries). It found one production server process under `$HOME/nomad-src-ai-a35452f/admin`; device Git metadata was not readable, so the accepted production revision remains the project-recorded `a35452f499538117374483e21d0d40764a9324a6`. No production service was restarted and no production files were written by the test scripts.

## Measured timings and storage

| Measurement | Result |
|---|---:|
| Test package creation | 167.190 s |
| Staging + prepare + paired checkpoint | 61.297 s |
| Activation total | 18.714 s |
| Application downtime | 10.006 s |
| Managed startup | 13.184 s |
| Health check | 0.126 s |
| Final checkpoint creation | 0.107 s |
| Migration | None declared or run |
| Signed package | 151,721,372 bytes |
| Paired final checkpoint allocated | 274,432 bytes |
| Previous release allocated | 727,339,008 bytes |
| Isolated runtime allocated growth | 889,270,272 bytes |
| Free internal storage after activation | 24,411,160,576 bytes |

The package build time includes hashing and packaging the retained 58K-file release and is not a steady-state updater benchmark. Reported timing is from this single activation.

## Focused automated and physical verification

- Existing staged-updater fixture suite: **20/20 passed** (after granting loopback bind permissions; the first sandboxed attempt could not bind its disposable health server and was not a product failure).
- Shell syntax checks passed for the activation, restart, stop and verification helpers; the package builder passes Python bytecode compilation; `git diff --check` passed.
- Physical Android: signed isolated activation, health, database/config/fixture comparison, managed restart, post-restart Android Chrome routes and custom card, Easy Setup AI Models/IconCpu step, managed stop and no orphaned isolated process passed.
- Physical Android partial UI checks: Notes storage and the default Books folder were unavailable; no synthetic content root was registered for File Manager. These items remain unverified, with saved storage state left unchanged.
- Production: read-only health HTTP 200 and SQLite integrity `ok`; no production version switch or migration.

## Remaining production blockers and next gate

Production remains **NO-GO**. Before any production update proposal, the project still needs:

1. A narrowly reviewed adapter for the actual source-based production paths and supervisor. This rehearsal targeted a dedicated prebuilt-style test runtime and did not implement or verify that adapter.
2. 6B.3C interrupted/failure-phase tests and an explicitly authorized paired restore exercise. The retained checkpoint has only been created and integrity-checked; it has not been restored.
3. A real source-code release transition and a migration case with a declared schema change, followed by compatibility checks. This rehearsal used the same app source payload with only a distinct signed test build identity and no migrations.
4. Authentication/CSRF, storage-root and optional-service runtime compatibility, especially Kiwix native bindings; synthetic metadata preservation alone does not prove optional-service compatibility.
5. Production signing trust, key rotation/revocation, rollback/recovery operator policy and independent production deployment approval.

Do not deploy this test package. Production revision remains `a35452f`; the staged test revision is not a production release. No real failure injection, migration, recovery, user-content change, radio change, Kolibri operation or rollback occurred.
