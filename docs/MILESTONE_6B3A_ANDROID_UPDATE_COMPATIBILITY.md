# Milestone 6B.3A — Isolated Android Termux Update Compatibility

## Result

**CONDITIONAL PASS for isolated Android Termux compatibility and update staging. Production update and migration remain NO-GO.** The updater was exercised on the Moto G Power in a new, marked Termux runtime using the actual Android ARM64 distribution and a signed disposable package. Preparation, checkpoint verification, managed lifecycle, cancellation, and target rejection passed. The prepared replacement was deliberately not activated. Production remained on application revision `a35452f`; no production restart, migration, activation, or rollback occurred.

This completes only the compatibility and staging scope of 6B.3A. It does not satisfy the paired restore/recovery rehearsal assigned to 6B.3B/6C or authorize an update to production.

## Isolated runtime and package

| Item | Verified value |
|---|---|
| Device/runtime | Physical Moto G Power, native ARM64 Termux |
| Isolated runtime ID | `6b3a-20261218-a12f-5c7d4e` |
| Isolated root | `$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e` |
| Isolated app / Redis ports | `18087` / `16382` |
| Package source revision | `85f4c82d27f029b8990f8556a549f9def9fd72f2` |
| Node / module ABI | Node `24.23.0`, ABI `137` |
| Runtime package | 150,437,578 bytes; SHA-256 `c986c740156ae0000ac7a0a34443862c3de0bfe2703704baf1a781633b104eaa` |
| Signed test update package | 151,721,090 bytes; SHA-256 `c12df7adb8c03d0bd9270218033b5305f5464e9f91cff2ad4bc99e1e4d4c1bd0` |
| Signed package contents | 58,233 regular files and 59 validated internal relative symlinks |

The runtime used independent database, synthetic configuration/key, Redis data, supervisor state, content roots, ports, and synthetic user data. No production credential or private content was copied. The real Android package installed through the supported prebuilt installer, initialized its disposable database/migrations, and served isolated health HTTP 200. No shared Termux packages were installed or changed.

The isolated runtime, staged release, synthetic fixtures, disposable signing key, and recovery checkpoint are intentionally retained for 6B.3B. Isolated application and Redis services were stopped after verification.

## Production configuration and migration compatibility findings

Read-only production inspection established:

- The production `.nomad_env` assigns `NOMAD_HOME` to `$HOME/nomad-m2b`; it contains no `APP_KEY` assignment.
- The effective application key is persisted at `$NOMAD_HOME/config/app-key` with mode `0600`. The running app process had no `APP_KEY` environment variable; this matches the application’s persisted-key-first behavior. The key value was never emitted or copied.
- Production SQLite integrity returned `ok`. The actual Adonis ledger is `adonis_schema`, with 33 entries. Its name digest matched the isolated pre-stage ledger. `PRAGMA user_version` is not the application migration ledger and returned 0.
- Production storage configuration was read without disclosing configured paths. Ten category assignments were present; canonical protected-path checks covered 85 protected locations.
- The active production server process was found in the `$HOME/nomad-src-ai-a35452f/admin` checkout, with one server process and no key in its process environment. Production health returned HTTP 200.
- The production checkout’s revision could not be read from the device checkout. The accepted production revision remains `a35452f499538117374483e21d0d40764a9324a6` per project records; no inference was made from the device’s unreadable Git metadata.

The isolated fresh install had the same 33-entry `adonis_schema` ledger digest. Its ledger remained unchanged through managed startup/restart and update preparation; no second migration ran during these operations. The updater does not seed or initialize an existing database during update preparation. The synthetic new runtime did run its expected first-install migrations once.

## Updater target safeguards and compatibility correction

The prototype now has a separate `--android-test-only --runtime-id` mode. It requires Android ARM64 Termux, a direct child under the Termux home matching the dedicated `offgrid-update-6b3a-*` namespace, a private marker binding the canonical root to the runtime ID, and a marker stating that production targeting is disabled. It rejects production/protected paths, symlink aliases, unmarked paths, ambiguous identities, and out-of-scope targets. This is an explicit test-only extension; there is still no production targeting mode.

Package staging validates archive paths and links before extraction. The signed file manifest describes internal relative symlinks; each link must resolve to an included member inside staging. Absolute or escaping links, hard links, special files, duplicate paths, alias-parent layouts, and post-extraction escapes are rejected. This allows the real package’s 59 safe internal symlinks without relaxing path containment.

Physical staging exposed that the actual signed manifest was larger than the prior 1 MiB ceiling. The bounded manifest limit is now 32 MiB (signature 4 KiB; payload 512 MiB), sufficient for this package while remaining finite. Android Termux did not provide the expected OpenSSL verifier, so Ed25519 verification uses Node 24’s built-in `node:crypto`; it introduces no system dependency. A temporary signing key was created only inside the isolated runtime and was not committed.

Preparation failures are journaled as terminal `failed-preparation` transactions rather than leaving ambiguous active transaction state. Transaction records bind to the isolated runtime ID. The status output still uses a fixture-oriented label in one informational field; that is cosmetic and does not change targeting or transaction decisions.

## Physical verification results

| Check | Result |
|---|---|
| Isolated package extraction, native addon load, startup and HTTP health | Pass; `better-sqlite3` loaded and in-memory integrity passed; esbuild ARM64 binary ran |
| Actual managed isolated web/worker/Redis supervisor start and restart | Pass; loopback health returned HTTP 200 after restart |
| Managed isolated stop | Pass; isolated app and Redis endpoints were unavailable after stop; no isolated processes remained |
| Production-target rejection | Pass |
| Symlink alias and unmarked target rejection | Pass |
| Runtime marker and protected path resolution | Pass; production and configured content roots protected without printing their values |
| Database/migration ledger | Pass; 33-entry ledger digest and fixture state unchanged by update preparation/restart |
| Synthetic persistent fixtures | Pass; settings, auth metadata, LAN metadata, storage registry/roots, custom cards, notes, optional-service metadata, and representative content hashes unchanged after restart/staging |
| Signed update preparation and storage preflight | Pass; transaction `7dc46e0d-731b-4b03-9e3e-07950f2752d4`; 723,130,344 bytes required; 26,413,580,288 bytes available |
| Recovery checkpoint | Pass; WAL-aware SQLite backup integrity/digest verified, mode `0600`; config digest verified, mode `0600`; no content libraries included |
| Cancellation before activation | Pass; transaction is `cancelled`, staging/checkpoint evidence retained, current pointer unchanged |
| Activation | **Not performed by design** |
| Focused updater fixture suite | Pass, 20/20 |
| Production health | Pass, HTTP 200 (read-only check) |

The current isolated pointer remains at `85f4c82d27f029b8990f8556a549f9def9fd72f2`; proposed test revision `6b3a-test-a12f5c7d` remains inactive. The staged transaction’s cancellation was an explicit acceptance check, not a rollback. No production process was stopped or restarted.

## Remaining blockers and next gate

Production update remains **NO-GO**. Before production adoption, the project still needs:

1. A source-to-prebuilt path adapter for the real production layout (`$HOME/nomad-src-ai-a35452f`, `$HOME/.nomad_env`, `$HOME/nomad-m2b`, current database/Redis/service paths) that positively identifies and refuses all ambiguous targets.
2. A 6B.3B isolated rehearsal using appropriately cloned synthetic state to test activation and paired application/database/config restoration after migration and injected failures. The 6B.3A checkpoint was verified but not restored.
3. Compatibility gates for optional services and their bindings, particularly Kiwix’s optional `@openzim/libzim`, plus authentication/CSRF/storage behavior affected by the packaged release.
4. A production-grade signing trust root, key rotation/revocation process, supported migration policy, and review of transaction status wording.
5. A separately approved production plan after all isolated gates pass. This milestone grants no production update authority.

No production migration, update, activation, restart, database restoration, credential change, radio change, shared Termux package change, or content operation was performed. The three existing untracked user documents were preserved.
