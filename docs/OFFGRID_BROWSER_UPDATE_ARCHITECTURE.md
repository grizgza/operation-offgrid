# OFFGRID Browser Update Architecture

**Status after 6B.4A:** interface is a read-only view over the existing isolated updater journal. Production update remains **NO-GO**. No browser route in 6B.4A prepares, activates, migrates, or restores an installation.

## Existing implementation and boundary

The staged updater remains the sole update engine. It verifies signed package metadata and payload hashes, checks runtime identity and storage, stages an immutable release, writes a durable transaction journal, makes a paired database/configuration checkpoint, and supports explicit recovery. The browser must call that engine through a narrowly scoped adapter in a later milestone; it must not reimplement package validation or transaction state.

`GET /settings/application-updates` renders Settings → Application Updates. Server props include the installed version, an optional trusted runtime revision, runtime classification, free space, a fail-closed readiness state, and—only for a positively marked isolated runtime—a bounded, allowlisted summary of transaction journal records. It does not reveal absolute paths, raw journal contents, key material, or credentials. Malformed/unreadable journal files are omitted. The source-based production layout is explicitly unsupported by the staged updater.

No `/api/application-updates` mutation routes are registered. Package selection, validation, preparation, activation, and recovery controls are disabled. A browser file picker is present only in the development preview and never uploads its selected file. Release, storage, transaction, and recovery fixtures are visibly labeled synthetic.

## Proposed 6B.4B API contract

All paths below are proposals, not implemented endpoints.

| Method and path | Purpose | Boundary |
| --- | --- | --- |
| `GET /api/application-updates/status` | Installed identity, readiness blockers, disk space and current transaction. | Read-only; same sanitized DTO as the page. |
| `POST /api/application-updates/packages` | Stream a user-selected archive into a private, bounded incoming area. | No archive-sized buffering; enforce size/rate/free-space limits while streaming; server generates opaque package ID; no caller-provided filesystem path. |
| `POST /api/application-updates/packages/:id/validate` | Verify signature, checksums, platform, compatibility, migrations, optional services and storage. | No activation; bind result to package digest and runtime ID. |
| `POST /api/application-updates/transactions` | Ask the existing updater to prepare and checkpoint a reviewed package. | Detached supervisor job; exclusive lock; idempotency key and package digest. |
| `GET /api/application-updates/transactions/:id` | Resume status by durable journal. | Allowlisted phase and progress only; no raw logs or paths. |
| `POST /api/application-updates/transactions/:id/activate` | Explicitly authorize activation after review. | Separate step-up authorization, CSRF/Host checks, fresh readiness recheck and one-use grant. |
| `POST /api/application-updates/transactions/:id/recover` | Explicitly choose an updater-supported paired recovery action. | Separate approval; show exact code/database/config changes and post-checkpoint write-loss warning first. |

An explicitly authorized OFFGRID storage location may be offered through a server-side storage ID and validated relative path from the storage registry. Do not accept arbitrary path strings. The browser-local file picker is the default offline workflow. There are no scheduled checks or automatic internet downloads.

## Transaction and reconnect model

Map journal phases without inventing progress: `validated`/`extracting` → Validating; `staged` → Staged; `prepared` → Ready for review; `checkpointing`/`checkpoint-verified` → Creating/verifying checkpoint; `quiescing` → Stopping application; `migrating`/`migrated` → Applying/verifying migrations; `activated` → Activating; `starting` → Starting; `health-checking` → Verifying health; `complete` → Completed; `failed-preparation` → Failed; `recovery-required` → Recovery required; `recovered` → Recovered. When the updater does not record byte-level progress, display the phase and elapsed time rather than a fabricated percentage.

The updater must run as a supervisor-managed detached process, not as an Adonis request or worker task. Closing the browser only closes observation. The supervisor persists a mode-restricted journal before returning the transaction ID. After the web process restarts, the browser polls the read-only status endpoint with bounded backoff and reconnects by transaction ID; it must not start a second update. The existing browser-managed application restart pattern is reusable only for reconnection, not as the update executor.

## Administrator authorization design for review

Passwordless LAN access is never update authorization. Before any mutation exists, provision an explicit update-administrator credential through a local on-device console (independent of ordinary LAN passwordless access). Each activation/recovery action requires recent step-up verification and a single-use grant scoped to the canonical runtime ID, operation, transaction ID and reviewed package digest, with a short expiry. Store only a verifier for the credential; never return it or write it to logs. Keep the existing login/session lifetime unchanged.

Every mutation must also use existing CSRF validation, strict Host/origin checks, the global administrator role, canonical runtime identity verification, exclusive update lock and a fresh compatibility/storage check. Reject requests if the active root or transaction changes after review. Rate-limit failed step-up attempts and redact archives, credentials, APP_KEY, signing secrets, cookies and raw paths from logs. Recovery review must state that restoring the paired database/config checkpoint loses writes made after its creation. There is no automatic rollback.

## Readiness and migration gates

The supported isolated marker is necessary but not sufficient for readiness. A candidate is blocked unless a production trust key is configured, signature and every payload hash pass, ABI/platform and source-to-prebuilt path compatibility are proven, migrations are declared and sequential, required disk plus safety margin is available, a verified paired checkpoint can be created, the lock is available, and optional-service compatibility is resolved. Unknown is a blocker, never a pass. The present production source layout has no supported path adapter or production signer and therefore has no update controls.

Complete production path/config/key/database adaptation, signing-key provisioning, explicit update authorization, bounded archive streaming, storage preflight, detached supervisor integration, optional-service gates, schema-changing migration drill and paired recovery drill before requesting a production deployment approval. Retain old release and recovery artifacts; cleanup is a separate approval-gated action.
