# Milestone 6B.4C — Physical Android Browser Update

**Result: CONDITIONAL PASS for the authorized isolated Android rehearsal. Production update remains NO-GO.**

The complete browser-driven update flow was exercised on the Moto G Power in positively marked isolated Termux runtime `6b3a-20261218-6b3d-44ac931`. Production remained on `a35452f`; no production service, database, configuration, Kolibri runtime or content was changed. The isolated runtime is now stopped through its managed supervisor. No rollback or restoration occurred.

## Revisions and package

- Isolated baseline: `d9f7052801494b5df91645a9275ab32217756b3f`.
- Browser-selected replacement: `e380522ce65948d1e880ace43d26205ed4f31d28`.
- Production (unchanged): `a35452f499538117374483e21d0d40764a9324a6`.
- Update transaction: `9e2091cb-0cea-4cfd-a210-f433a1c75326`, complete.
- Package: 152,039,697 bytes; SHA-256 `bd769f06011f2a028898f58c15a87583a7e3562717dcb88797f6b9a7fdfebd1e`.
- Signed test-only package; Android ARM64 / Termux Node 24; zero database migrations (schema 0 to 0). The trusted test key is isolated and is not production signing trust.

The candidate source changes were limited to the already committed update-backend fix and its regression test. At 6B.4C, the Termsux child process used for Android package validation inherited the app’s private `HOME`, while the updater correctly requires an Android test runtime to be a direct child of the real Termux home. Validation therefore rejected the marked runtime before activation. `updaterEnvironment()` now passes the verified runtime parent as `HOME` to the validator and detached runner only in `android-test-only` mode. Existing runtime identity, marker, protected-path, package signature and containment checks remain in force. The regression test asserts the Android child HOME without changing production behavior.

## Browser-driven workflow

1. The isolated baseline passed a fresh preflight: runtime identity and production path separation, baseline revision, loopback health HTTP 200, SQLite integrity, migration ledger (33 entries), configuration/APP_KEY fingerprint, synthetic note/card/fixtures, previous releases and production health/integrity.
2. In Android Chrome, the operator selected the signed package through the Android file picker. Import and server validation completed with the expected package digest, test signing trust, Android ARM64/Node 24 compatibility, zero migrations and no storage blockers.
3. Device-local one-use authorization and exact `PREPARE PACKAGE` confirmation initiated preparation in the browser. Preparation did not stop the active isolated application. The updater created its paired checkpoint and reached the ready state.
4. A separate device-local authorization and transaction-specific `ACTIVATE <transaction-id>` confirmation initiated activation through Android Chrome. The detached operation recorded its transaction and briefly interrupted the browser connection. The page reconnected and reported the completed transaction; success was independently confirmed from the persistent journal and the active runtime pointer.
5. The current symlink and descriptor selected `e380522`; prior release `d9f7052` and the transaction’s final checkpoint were retained. The checkpoint database was 294,912 bytes and its recorded SHA-256 matched. The update lock was available after activation.

The Android screenshot shows the refreshed Application Updates page served from the new revision and is retained at [6b4c-android-browser-update-complete.png](evidence/6b4c-android-browser-update-complete.png). The UI presents the isolated test trust and the active revision. It displays package version `0.0.0`; the full Git revision is correct. That presentation detail does not affect release identity or activation.

## Persistent state and lifecycle

The post-activation read-only Termux verifier confirmed:

- Isolated marker, runtime ID, canonical root and production-targeting-disabled flag all matched the approved target; production paths were disjoint.
- Active release `e380522`; previous release `d9f7052` retained.
- HTTP health 200 and managed Redis/web/worker status healthy before restart.
- SQLite `integrity_check=ok`, schema 0 and 33 migration entries. All recorded logical table contents matched the baseline; the known derived `collection_manifests` cache was allowed to vary, and no other table differed.
- Synthetic note and custom dashboard card remained present.
- Both recorded configuration hashes, effective APP_KEY fingerprint (value withheld), and all three fixture checksums matched.
- Final checkpoint database size and digest matched its manifest.
- Update lock was free; transaction remained complete.

One managed supervisor restart returned HTTP 200, retained revision, SQLite integrity, ledger count, synthetic records, configuration and fixture checksums, and left the update lock free. The isolated runtime was stopped through the same managed supervisor. A second managed start/stop was used only to perform the physical browser security probes; it did not change the release or database. No duplicate update transaction was created.

## Focused physical security results

The post-update Android Chrome requests used only status results; no cookie, session token, one-time authorization code or grant token was recorded.

| Probe | Result |
| --- | --- |
| Same-origin POST without CSRF token | HTTP 403 |
| Same-origin POST with CSRF token, no update grant | HTTP 401 |
| Same-origin POST with CSRF token and malformed grant | HTTP 401 |
| Same-origin request naming the production runtime, without grant | HTTP 409; no transaction created |
| Invalid Host | HTTP 403 |
| Cross-origin Origin/Fetch-Site | HTTP 403 |
| Private package/staging URLs | HTTP 404 |
| Isolated service port over the Moto LAN address | Connection refused; no LAN listener |
| Update transaction list after rejected requests | No new transaction; approved transaction remained complete |

The existing 8/8 focused backend tests and reused 24/24 updater tests were not repeated. They cover owner-code expiry/replay, operation scoping, grant/session binding, production targeting and competing jobs in fixtures. Those specific expiry/replay/concurrency cases were not separately exercised against the physical device. The passwordless device-local authorization and separate confirmation were exercised for the successful prepare and activation.

The source and regression test in `e380522` had already passed focused tests, typecheck and production build. No unrelated suite was run.

## Performance and storage

Measured transaction timestamps place preparation submission at 17:16:50 EST and completion after activation at 17:23:16 EST on 2026-12-19 (about 6m26s from submission to completed transaction). Upload duration, preparation/checkpoint sub-phase durations, exact service downtime, browser reconnection duration and peak temporary allocation were not separately instrumented; they are not claimed as measured. The browser visibly lost connection during activation and later displayed the completed journal state.

| Storage | Before candidate browser transfer/activation | After verification | Change / disposition |
| --- | ---: | ---: | --- |
| Moto internal shared / Termux volume | 15,411,948 KiB available (about 14.69 GiB) | 14,135,536 KiB available (about 13.48 GiB) | Net 1,276,412 KiB (about 1.22 GiB) consumed during the measured candidate/isolated phase; no cleanup |
| Moto removable `FF72-BBDE` | 53,932,288 KiB available (about 51.40 GiB) | 53,783,680 KiB available (about 51.26 GiB) | 148,608 KiB (about 145 MiB), matching retained transport artifacts |
| Mac development volume | About 17 GiB free at task start (rounded) | 15,561,656 KiB (about 14.84 GiB) free at close | Rounded starting measurement; task-attributable share is not isolated |

Moto shared storage is below the 20 GiB warning threshold and remains above the 10 GiB large-operation floor. No artifacts were deleted. The signed package remains on internal Downloads and microSD; the extracted isolated runtime, baseline/replacement releases, recovery checkpoint, earlier archives and acceptance evidence remain available. The owner approved retaining these artifacts and up to 3.0 GiB peak for the rehearsal. This report does not authorize their later cleanup.

## Production disposition and next gate

The production runtime was read-only checked after the isolated update: revision `a35452f`, health HTTP 200 and SQLite integrity `ok`. Its port and configuration were not changed. Kolibri and all production data remain untouched. The isolated runtime is stopped and recovery materials remain preserved.

**6B.4C is conditionally accepted as a physical browser update rehearsal.** It is not production update readiness. Production remains NO-GO pending the source-based production adapter, production signing trust, confidential remote authorization transport, production-path migration/checkpoint/recovery validation, optional-service compatibility, and separate deployment approval. The 6B.4C browser update feature should proceed to 6B.5A only as isolated/test functionality unless those production gates are separately completed.

## Evidence

- [Isolated preflight](evidence/6b4c-preflight-v2.txt)
- [Signed package provenance and checksum](evidence/6b4c-candidate-package-e380522.txt)
- [Activation and restart verification](evidence/6b4c-post-activation-verification-v2.txt)
- [Security start](evidence/6b4c-security-start.txt)
- [Security stop and final Moto space](evidence/6b4c-security-stop.txt)
- [Sanitized physical security probe results](evidence/6b4c-security-probes.txt)
