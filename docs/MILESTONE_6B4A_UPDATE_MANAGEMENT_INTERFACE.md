# Milestone 6B.4A — Browser Update Management Interface and Architecture

**Result: CONDITIONAL PASS (local implementation and focused checks).** The Settings update workspace is implemented as a read-only status/review surface. Production update remains **NO-GO**. No Moto release was deployed, no updater operation was started, and no production or isolated runtime was changed.

Baseline: `c79096d` on `modernize-termux`. Production remains the separately reported source revision `a35452f`. The existing isolated updater remains the sole update engine.

## Implemented interface

- Added **Settings → Application Updates** at `/settings/application-updates`; the existing **Check for Updates** page remains separate and unchanged.
- Added a server-side read-only snapshot. It reports the application version, only reports a revision when supported runtime metadata verifies it, distinguishes a positively marked isolated test runtime from the legacy/source-based installation, and fails readiness closed when signing trust/production gates are absent.
- Disk availability is read-only. No package is staged, so required space is accurately shown as unavailable.
- For a positively marked isolated test runtime only, the status reader scans at most 100 journal JSON files in the contained transaction directory, exposes a bounded allowlist, and returns at most 20 summaries. It never sends raw journal data or runtime paths to the browser. Unsupported production runtime returns an empty-state history.
- The responsive page uses existing Olive/Sandstone semantic tokens and shared Settings cards/headers. It covers installed identity, runtime/readiness, signature and compatibility review, migration/storage/recovery gates, transaction phases, history, previous release and checkpoint status. Empty, blocked, failed and recovery-required presentations are included.
- Production package selection, validation, prepare, activation and recovery remain disabled. The browser file input is exposed only in a development-only preview; it reads only the local filename/size for demonstration and never uploads the file. Fixture scenarios are labeled synthetic and cannot change live status.
- No application-update mutation endpoint, automatic network check, download, migration, activation, or restoration is implemented.

The actual runtime reported on the current unsupported source install is not presented as update-ready. Where a production build revision is not embedded or safely attributable, the UI says **Unknown / Not embedded**, rather than inferring it from a directory name.

## Focused fixes from 6B.3D

1. **Optional journal field:** extracted the prepared-transaction check into `scripts/termux_6b3d_transaction.py`. Missing optional `migrationStarted` means false; explicit true, wrong transaction/release identity, changed schema, or declared migrations block the code-only wrapper.
2. **Prebuilt safety library:** production packager now fails early if `install/prebuilt_install_lib.sh` is missing. Android archive validation uses a shared required-file list and explicitly rejects a package missing that library.
3. **Maps catalog cache:** `scripts/termux_6b3d_state.py` compares full logical table digests and migration ledger, while classifying only the known derived `collection_manifests` table as a cache delta. Any other table difference fails verification. The isolated restart verifier uses this comparison and reports cache row counts without values. The allowlist is exactly one table; it does not broadly ignore database changes.

These are local source/test corrections. They were not deployed to the Moto and were not run against the retained isolated runtime.

## Security and architecture

The live view is read-only; no restore action or production mutation control exists. It does not reveal APP_KEY, credentials, signer secrets, absolute filesystem paths or unfiltered transaction records. `docs/OFFGRID_BROWSER_UPDATE_ARCHITECTURE.md` defines proposed bounded streaming and API contracts, detached execution, durable-journal reconnect, phase mapping, step-up administrator authorization, CSRF/Host/runtime identity checks, exclusive locking, and paired recovery review.

The current source-based production runtime lacks the verified staged-updater adapter and production trust configuration. Passwordless LAN access cannot authorize updates. A future dedicated local update-administrator credential and one-use grant scoped to runtime/action/transaction/package digest are proposed for 6B.4B. Existing authentication and session lifetime were not changed.

## Verification

- `admin` TypeScript typecheck: **passed** under Node `v24.24.0` using the explicit `/opt/homebrew/opt/node@24/bin` toolchain.
- Production frontend/application build: **passed**; Vite emitted existing warnings that topographic assets resolve at runtime and some chunks exceed 500 kB.
- `node --test tests/production/update-management.test.mjs`: **4/4 passed** (route separation, fail-closed readiness, dev-only fixtures/no mutation controls, required review/status coverage).
- `python3 scripts/test-6b3d-acceptance-helpers.py`: **3/3 passed** (optional field, migration-blocking behavior, cache-only versus user-table changes).
- `python3 scripts/test-android-production-archive.py --self-test`: **6/6 passed**, including required installer library rejection.
- `bash -n` for package and 6B.3D wrapper/restart scripts: **passed**.
- Dark/light and responsive appearance use semantic theme variables and responsive grid classes. No browser screenshot was captured in this session, so visual acceptance at exact viewport sizes remains unverified; the page has not been deployed to Android.
- Existing 24/24 updater and physical 6B.3D results are reused, not repeated.

## Storage and cleanup

Mac free space was **19 GiB** before development; Moto userdata was reported at **17.86 GiB** before the targeted inventory. The Moto is below the 20 GiB warning and remains above 10 GiB. A read-only Termux inventory was launched from the foreground app and captured to `Download/offgrid-6b4a-storage-inventory.txt`; its complete result and artifact classification are recorded in [6B.4A storage retention review](6B4A_STORAGE_RETENTION_REVIEW.md). Shared internal, removable and Termux-private sizes are reported separately and aliases are not added together.

No Moto artifacts were deleted, moved, or overwritten. The locally generated `scripts/__pycache__` from the focused Python tests was removed after verification. The temporary inventory scripts/output are retained on the Moto as acceptance evidence. The three pre-existing untracked user documents were not staged. Mac post-build storage and build output sizes are recorded in the storage review.

## Remaining work and disposition

**6B.4A is complete for a local read-only interface prototype and proposed architecture; it is not production updater readiness or deployment acceptance.** 6B.4B must implement the authorized bounded upload/validation/review flow and explicit step-up authorization, integrate with the existing updater in a detached supervisor process, and test reconnection/recovery without enabling a production mutation path until production adapter/trust/compatibility gates are met. Production path adaptation, production signing trust, security, migration, optional-service and paired recovery gates remain open. The owner must separately authorize any production update or restore.
