# OFFGRID Browser Update Architecture

**Status after 6B.5A:** the isolated browser workflow passed a physical Android rehearsal on the Moto, and a separate read-only planner now recognizes the existing source-based production layout. The browser updater still rejects production layouts; no production update, deployment, rollback or recovery path is enabled. Production update remains **NO-GO**.

## Boundary and routes

The existing `install/offgrid_update_prototype.py` remains the sole update engine. The backend never reimplements package signatures, migrations, staged release switching or paired restore. Runtime eligibility is independently checked on each operation. It permits only a positively marked fixture under the OS temp directory in development, or the explicitly marked `~/offgrid-update-6b3a-*` Android test runtime with protected production paths. Production/source layouts, missing markers, path ambiguity, trust mismatch, external active pointers and unsafe private metadata fail closed.

The application registers these routes, under existing session/admin/Origin/Host/CSRF middleware:

| Method and route | Behavior |
| --- | --- |
| `GET /api/application-updates/status` | Sanitized transaction/job list, active identity and isolated capability. |
| `POST /api/application-updates/authorization/challenges` | Short-lived browser-session-bound operation challenge. |
| `POST /api/application-updates/authorization/grants` | Fresh admin password or local device-owner code plus exact action confirmation. |
| `PUT /api/application-updates/packages` | Bounded stream to private, generated-name staging. |
| `POST /api/application-updates/packages/:id/validate` | Signature/payload/compatibility/migration/storage review without executing candidate code. |
| `POST /api/application-updates/transactions` | Detached preparation using the existing updater. |
| `GET /api/application-updates/transactions/:id` | Durable journal plus active detached-job phase. |
| `POST /api/application-updates/transactions/:id/activate` | Separately authorized detached activation. |
| `POST /api/application-updates/transactions/:id/cancel` | Separately authorized pre-activation cancellation. |
| `GET /api/application-updates/transactions/:id/recovery` | Sanitized checkpoint, phase and post-checkpoint write-loss information only. |

There is deliberately no browser restoration endpoint. The page reports actual server capability and fails closed for the source-based installation; disabled controls are supplementary only.

## Package path and detached execution

The browser must select a local archive. The server does not accept caller filesystem paths, file URLs or storage paths. Upload requires an octet-stream request with `Content-Length`, is capped at 512 MiB, streams to disk while hashing, and checks available space before and periodically during transfer with a 256 MiB reserve. Staging and metadata must be private and contained; symlink aliases are rejected. Identical package digests reuse the already staged archive.

Validation invokes the existing updater with fixed argv and `shell: false`. It validates signature, archive layout, hashes, compatibility, migration sequence, optional-service declarations and required storage, then extracts for hash verification only into private temporary storage. It does not run uploaded code. Preparation repeats digest and storage checks, and records the authorization grant ID/session fingerprint in the journal.

The detached Python runner accepts only `prepare`, `activate`, and `cancel`, revalidates runtime and job identity, requires matching authorization metadata, uses a single-operation lock, and invokes only the bundled updater with fixed arguments. Job phase is durable so a page reload or web-process exit does not interrupt the operation. Queue contention is a recorded failure, not a stuck spinner. The browser follows queued/running job state when the updater journal still says `prepared`, polls with bounded backoff only during an active job, and stops when preparation is ready or no active job remains. Success is based on transaction state, not reconnection alone.

Build output includes the two version-controlled Python helpers under `build/resources/update`, which the compiled service uses.

## Owner authorization and trade-offs

When administrator password protection is enabled, each challenge requires a fresh password matching the current administrator session. With passwordless login, a local helper prints a random one-use code only in the device owner's Termux terminal; the server stores only its salted verifier. Both modes require an OFFGRID browser session, exact typed action confirmation, a two-minute expiry, scoped grant, single use and session-cookie hash binding. Challenges and password attempts are rate-limited; rejected one-time codes consume after five attempts. Raw cookies, password values, one-time code and grant token are not written to transaction/job logs. The journal keeps only grant ID and a session fingerprint.

The current LAN may use plain HTTP. The local code establishes that a local Termux action occurred; it cannot hide the subsequent browser request, cookie or grant from an on-path network observer. This is a known transport limitation, not solved by this integration. No authentication, LAN, session lifetime, CSRF, Host or Origin protections were changed. Production remains blocked pending a transport and production-path/trust design.

## Transaction, recovery and user interface

The page renders installed/runtime status, signing trust, storage, candidate compatibility and migration summary, optional-service gate, blocking conditions, transaction progress/history, previous release and checkpoint state. It includes clearly synthetic development scenarios for readiness, progress, failure and recovery review. These previews are not live status. In a real source runtime the package picker and mutation actions remain disabled.

Recovery information never exposes absolute paths, raw journal content, credentials, APP_KEY or signing secrets. It explains that restoring a paired checkpoint can lose later writes. Restoration remains manual through a separately reviewed procedure; there is no automatic rollback.

## Physical isolated rehearsal (6B.4C)

On the Moto, Android Chrome selected a signed test package, imported and validated it, prepared it with device-local one-use authorization, and separately confirmed activation by transaction ID. The detached runner completed the update, the browser reconnected to the durable transaction state, and the active pointer moved from `d9f7052` to `e380522`. No migrations ran. The paired checkpoint and prior release were retained. A managed restart and stop were verified. Physical same-origin CSRF, missing/malformed-grant, invalid Host/Origin, private staging route, production-runtime rejection and LAN-listener checks passed. The updater validator/runtime-home correction and regression are in commit `e380522`.

The physical result covers only the marked test runtime and a test signing identity. It does not close the production source-path, signer/trust, transport confidentiality, optional-service compatibility or source-to-prebuilt migration/recovery gates. Expiry/replay/scope/concurrency edge cases reuse the focused fixture tests and were not individually repeated on the device. See [6B.4C physical report](MILESTONE_6B4C_PHYSICAL_BROWSER_UPDATE.md).

## Remaining production gates

Before any production update can be proposed: evolve the 6B.5A read-only planner into a separately reviewed production migration adapter without weakening existing fixture protections; define production signer/key provisioning and revocation; decide transport confidentiality for remote owner authorization; perform live auth/CSRF/Host/Origin and unauthenticated-request tests; prove optional-service compatibility, source-to-prebuilt migration, preflight storage and paired recovery on the production-shaped path; and obtain separate deployment approval. Keep old releases, snapshots and content until an explicitly approved retention decision. See [6B.5A compatibility report](MILESTONE_6B5A_PRODUCTION_COMPATIBILITY.md) and [proposed migration plan](OFFGRID_PRODUCTION_MIGRATION_PLAN.md).
