# Milestone 6B.5B.2 — Physical Android Migration and Recovery Rehearsal

**Result: CONDITIONAL PASS for the isolated Android source-to-managed migration. Production migration remains NO-GO.** The selected source `a35452f499538117374483e21d0d40764a9324a6` was migrated to candidate `39032f83a24bffdc21ccaec3dfd79b0011860a84` on the Moto using synthetic state and an isolated, test-only signer. Production remained on `a35452f` and was not stopped, restarted, migrated, restored, or rolled back.

## Preflight and target identity

- Device: Moto G Power 2026; Android 16; Termux ARM64; Node `v24.23.0`, ABI 137.
- Production root/config selection was rechecked: `.nomad_env` resolves to `$HOME/nomad-m2b`. Production health and the 33-row SQLite migration ledger were valid before and after the rehearsal.
- Source release `a35452f499538117374483e21d0d40764a9324a6` was copied from the retained marked 6B.3D test runtime after its release metadata and internal SHA-256 manifest passed. It remained intact there.
- Final isolated runtime ID: `6b3a-20261223-6b5b2c-39032f8`; root `$HOME/offgrid-update-6b3a-20261223-6b5b2c-39032f8`. The descriptor and `.offgrid-isolated-test.json` matched the canonical root, had production targeting disabled, and protected the production root, retained source runtimes, shared storage, microSD and synthetic content root.
- Isolated ports: web `127.0.0.1:18094`, Redis `127.0.0.1:16394`. Production remained on its existing listeners.
- Candidate archive: `dist/6b5b1/offgrid-android-arm64-39032f8.tar.gz`, 152,942,325 bytes; SHA-256 `f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde`. It was rechecked locally and after transfer. Expanded package inventory was 554,146,580 bytes.
- The generated source-to-candidate signed test package was 151,475,241 bytes; SHA-256 `d663f268cc2a0403622ced538c0a9508d4d83c99a94a0f628b8a4268ebc10255`. Its one-off test key is retained only inside the isolated runtime. No production signing key or trust was created or installed.

## Migration and preserved state

The isolated baseline was started through a runtime-scoped hook and returned HTTP 200. The existing physical synthetic database was copied with SQLite's backup API; it contained 28 application tables and a 33-row `adonis_schema` ledger. The source runtime remained read-only. The update engine validated the signed source-compatible package and created the paired preparation checkpoint before activation.

Transaction `390196cb-c65a-4ecb-9a70-3a62545fd69d` completed from the exact source revision to the exact candidate with **zero migrations**. The old source release remains under `legacy-source/admin`; the update pointer and managed `current` pointer both resolve to the candidate release. Full logical table row counts and hashes, SQLite integrity, schema version 0, and all 33 migration-ledger rows matched the pre-activation baseline. The effective synthetic APP_KEY fingerprint matched; its value was not recorded. Runtime configuration and synthetic storage assignment JSON matched byte-for-byte. The synthetic external content fixture checksum remained `37a50feb38781b53762f54ef0fb2f647f1b0976cbf87d50eb1003ea8243d6196`.

Candidate health returned HTTP 200 after activation and after one managed restart. Android Chrome opened `/settings/application-updates` on loopback and rendered the candidate revision plus the “Isolated test runtime only” notice; a screenshot is retained at [6b5b2-android-application-updates.png](evidence/6b5b2-android-application-updates.png). The isolated runtime was then stopped through its own managed hook. Its completed transaction and paired checkpoint remain available, and a nonblocking OS file-lock probe confirmed that the update lock is released.

Preparation took 63 seconds. The activation command, including service quiescence, paired checkpoint, release switch, startup and health acceptance, took 17 seconds. The actual HTTP-unavailable interval was not sampled independently; 17 seconds is the measured upper bound for that activation window, not a separately measured outage duration.

## Harness corrections and stopped attempts

The first staging attempt stopped before starting a service because the Android release archive intentionally contains browser update resources but not the updater CLI. The runtime was retained; no release was activated. A subsequent preflight exposed an ambient-environment bug in the harness: it invoked the source supervisor without sourcing the isolated runtime file. The supervisor reported health on the production port; the production service PIDs and configuration remained unchanged, and no production restart or stop occurred. Both defects were fixed before the passing run: the updater CLI is staged explicitly from the exact candidate source, and all lifecycle actions use hooks that source the isolated runtime configuration. The signed test packager was corrected to declare the source install type from the positively identified runtime descriptor rather than hard-coding `prebuilt`. The focused package-builder regression passed for both source and prebuilt descriptors.

The earlier stopped staging roots are preserved, not cleaned: `offgrid-update-6b3a-20261223-6b5b2-39032f8` and `offgrid-update-6b3a-20261223-6b5b2a-39032f8`. Neither has an active pointer to a candidate, update transaction, or isolated service. The completed root is `offgrid-update-6b3a-20261223-6b5b2c-39032f8`. Their measured `du -sk` sizes were 1,455,279 KiB, 1,455,327 KiB and 2,340,494 KiB respectively. No cleanup was authorized or performed.

## Optional services, production and limits

The app package excludes service runtimes and user content. The isolated synthetic external assignment survived unchanged; production Kolibri, Copyparty and the main OFFGRID service processes remained present. Production `/api/health` returned HTTP 200 and production SQLite integrity returned `ok` with 33 migration rows after the rehearsal. This does **not** constitute feature-level verification of every optional service, real external library, LAN behavior, or their real storage assignments. The historical production compatibility evidence remains applicable only where the candidate diff did not affect those boundaries. No production migration, signer, trust installation, rollback or recovery was attempted.

The prepared recovery pair is retained and verified at the engine level. It was not restored because the successful transaction did not require recovery; no restore was authorized. A failure requiring restoration remains a separate explicit approval gate. Production signing/trust, the independent external backup copy, production path adapter, authentication/CSRF/Host/Origin, canonical production storage assignments and optional-service acceptance remain production gates.

## Focused verification

- Candidate artifact SHA-256 and internal checksum inventory: passed.
- Test-only source-to-managed package signature and compatibility declaration: passed.
- Source baseline managed startup, candidate managed startup/restart/stop: passed.
- Preparation checkpoint, transaction, active pointer, previous source release and update-lock availability: passed.
- SQLite integrity, all synthetic logical table state, schema/ledger, APP_KEY fingerprint, config and content assignment/fixture checksum: passed.
- Android Chrome update page render and production health/SQLite post-check: passed.
- Focused package-builder regression (`scripts/test_package_android_update_overlay.py`): passed, including source and prebuilt `supportedFrom` metadata.
- Previously passing 43/43 candidate tests and local candidate build/package validation were reused, not repeated. No broad tests or new production build ran.

## Storage closeout

The Mac was approximately **37 GiB free** at the available preflight reading and **36 GiB free** at closeout. The task added only small helper scripts, a report and one 255 KiB Android screenshot; the 1 GiB displayed change is within rounded filesystem readings, and no large Mac build or package operation occurred.

At the start of the physical attempt, Termux measured **16,276,467,712 bytes** free (about **15.16 GiB**). The final Termux reading was **8,999,612 KiB** (about **8.58 GiB**) on internal shared storage; the microSD remained **53,670,272 KiB** (about **51.2 GiB**) free. The device is now below the 10 GiB warning threshold; no further large build, installation or content download should begin without explicit approval.

The three retained runtime trees account for 5,251,100 KiB (about 5.01 GiB) by `du -sk`, and the transferred candidate archive is 145.9 MiB; helper/output files are small. The measured free-space decline was about 6.58 GiB from the initial in-command reading, leaving roughly 1.4 GiB not reconciled by those logical/allocated directory measurements. This difference is unattributed and may reflect Android storage accounting or other concurrent allocation; it is not assigned to OFFGRID. No temporary or retained device artifacts were deleted. The staged archive, test scripts, diagnostic outputs, screenshot and all three marked runtimes remain for review/recovery. Final health/process evidence is in [6b5b2-production-processes.txt](evidence/6b5b2-production-processes.txt).

## Recommendation

**PASS for this isolated source-to-candidate migration rehearsal; CONDITIONAL overall readiness.** The rehearsal demonstrates the exact source-to-managed transition on Android for this code-only, no-migration candidate. It does not authorize production use. Production migration remains **NO-GO** until all 6B.5B.1 signing, independent backup, path, storage, security, optional-service and recovery gates are satisfied and separate migration approval is granted.
