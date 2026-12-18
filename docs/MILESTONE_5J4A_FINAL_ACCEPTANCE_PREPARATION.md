# Milestone 5J.4A — Consolidated Defect Remediation and Release Preparation

**Disposition:** release preparation is complete; 5J.4A.1 confirmed the Chif 5 Downloads defect remains unresolved and the previously exposed OFFGRID session remains unverified. Consolidated product acceptance is still partial. This is not approval to deploy.

| Reference | Revision / state |
|---|---|
| Production OFFGRID baseline | `f5137e5` (source-based Moto installation) |
| Prior production source retained | `d29d3cb` |
| Documentation checkpoint | `f41bb00` |
| Prepared Android package | `a35452f499538117374483e21d0d40764a9324a6` |
| Production changes during 5J.4A | None |
| 5J.4A.1 closeout commit | `821062f3a06dee7f200d2a0c1ae79511300db6a4` (documentation only; pushed to `origin/modernize-termux`) |

The mobile header correction from `afe283c` is included in the prepared package, but it has not been deployed to the Moto. The only additional application-tree change after the 5J.3 documentation checkpoint is package hygiene and its archive validator. No production credentials, content, settings, services, or databases were changed.

## Release preparation and verification

The final Android package was produced with the existing native Termux ARM64/Bionic packaging workflow. It records Node `v24.23.0`, npm `12.2.3`, Node module ABI `137`, Android ARM64, source revision `a35452f`, and a clean source tree.

| Check | Result |
|---|---|
| Node 24 TypeScript check | Passed (`tsc --noEmit`) |
| Node 24 production frontend/backend build | Passed; Vite emitted the existing large-chunk advisory and left runtime topographic SVG URLs in the built HTML. The SVG assets are included locally; the isolated Android Chrome page showed the contour background. |
| Focused Ace/unit checks | 57 passed |
| Isolated production harness | 47 passed, using disposable runtime data |
| Android archive safety self-tests | 5/5 passed |
| Final archive validation | Passed: 58,230 files, 58,229 checksums, one package root, Android/ARM64 metadata, native addon/ELF and dependency manifest checks |
| Package user-data scan | No database, GGUF, ZIM, PMTiles, EPUB, or sampled ROM payloads found |
| Whitespace / patch check | `git diff --check` passed |

The final archive is `/private/tmp/offgrid-5j4a-a35452f-android.tar.gz`, 149,957,655 bytes (143.0 MiB compressed; 554,381,858 logical extracted bytes / 528.5 MiB). The on-device extracted allocation measured 727,501 KiB (710.45 MiB). SHA-256: `caf7fff8f0d5b2fbf2ca29626c9647587af7696bc9d62de4478318e6013c7411`.

An earlier package scan found a dependency `.env` and TLS key/certificate fixtures under a dependency test tree. Commit `a35452f` excludes private `.env*` files and test-fixture TLS material, and the archive validator rejects them. The final archive passed the revised validator. The scan checks package paths and known credential-bearing fixture types; it is not a semantic audit of every arbitrary string in every dependency.

An isolated Android runtime using application code identical to the final package (the subsequent `a35452f` delta changes packaging and archive validation only) passed fresh installation, migrations/seed, startup, HTTP 200 health, database integrity, login delivery, local frontend asset delivery, and Command Center rendering on the Moto. That isolated app test used the `f41bb00` source snapshot. The final `a35452f` archive itself was then independently validated, but was not reinstalled into a second isolated root. Production remains source-based at `f5137e5`; the archive is a fresh-install prototype, not an update mechanism for the existing production tree.

The isolated runtime and package staging directories remain on the device. A requested cleanup of the first task-created isolated runtime was rejected by automatic approval review as destructive cleanup. No cleanup was executed and the rejected action was not retried. The task-created isolated instance may still use loopback ports 18080/16379. This does not affect the production release or its configured ports. ADB could not start in the current restricted shell (`could not install *smartsocket* listener: Operation not permitted`), so I did not re-inspect the device or attempt a runtime stop.

## Changes since production and defect disposition

| Item | Disposition |
|---|---|
| Shared mobile header/back link overflow | Corrected in source at `afe283c`: visual label is hidden below `sm`, while the accessible name remains. Headless layout verification reported no overflow at 320, 360, 390, 768, 1024, 1440 and 1920 CSS px. It is in the prepared package, not production. |
| Chif 5 playback from Downloads | Confirmed unresolved defect: the owner reports Library playback works and Downloads playback fails. Root cause is still unknown; no speculative fix was made. This is a release acceptance blocker. |
| Two historical theme failures | Unverified reports: no test identifiers or original failure output were available. Current dedicated theme checks and focused tests passed; no current theme defect was reproduced. Keep them classified as unverified, not as resolved historical failures. |
| Plex checker and login modernization | Owner-accepted in 5J.1; no retesting was performed in 5J.4A. |
| Easy Setup | Implementation is present in production. Helper tests and offline route rendering passed; no real catalog provision/download was performed. Provisioning, capacity failure and confirmation remain open. |

## Consolidated acceptance classification

The [consolidated matrix](OFFGRID_CONSOLIDATED_ACCEPTANCE_MATRIX.md) is the itemized source of truth. Key unresolved product checks are:

- **Education:** Chif 5 Downloads defect; Android learner login, actual lesson playback/touch, progress persistence, and Android cold-cache offline content. The Mac owner confirmed Education loads after the managed Kolibri restart. Android Chrome reached OFFGRID `/login`; no credentials were entered, so Android playback remains unverified. During diagnostics, a shell command string was accidentally submitted once in the blank password field, producing a failed login; it contained no credential or session value, and the page was reloaded. No successful authentication occurred.
- **Security/LAN:** live authenticated CSRF mutation, LAN disable/re-enable, and independent invalidation of the previously exposed OFFGRID session. The two-hour configured session age is not proof that a specific session was invalidated. The owner confirmed Kolibri logout/login. Existing unauthenticated authorization, invalid Host, private backend isolation, and gateway origin checks passed as documented in 5J.3A.
- **Content/services:** Easy Setup provision of one small item; small ZIM provisioning and article; Notes external-volume behavior on-device; integrated scanned-PDF open; selected removable-map check. Previously verified scanned-PDF rendering remains evidence for its earlier scope, but no fresh 5J.4A integrated check was performed.
- **AI:** production chat/model selection, embeddings, cancellation and offline interaction remain deferred from 4E.4. No performance benchmark was conducted and no AI service was started.
- **Historical themes:** two old failures cannot be traced without their test IDs/logs; present focused theme suites pass.
- **Android distribution:** candidate archive and isolated fresh install pass their scoped checks. Production upgrade from the current source-based installation, a migration-safe update path and rehearsal of recovery are not implemented/verified. Do not treat the fresh-install installer as an updater.
- **Environment-specific:** true WAN-isolated LAN is deferred because no isolated WLAN/client exists; automatic Kolibri listener recovery after network changes is deferred to 7C. Full backup restore is deferred to 6C; migration of an existing installation with the prebuilt distribution is deferred to 6B. iPhone checks and other explicitly deferred game enhancements remain outside this closeout.

| Acceptance class | Items and release treatment |
|---|---|
| Passed | Node 24 build/typecheck; focused tests and isolated harness in their reported scopes; final archive integrity/native compatibility/safety checks; isolated fresh startup/health/migrations/SQLite/frontend; previously accepted offline, maps, translation and game evidence remains scoped to its cited checks. |
| User-accepted | Plex checker, login modernization, and Mac Education availability/playback reports already accepted by the owner. No retesting was performed. |
| Corrected, awaiting deployment | Narrow mobile header correction. It is present in the prepared package, but the production app remains `f5137e5`. |
| Requires physical verification | Easy Setup small provision; Android Kolibri learner playback/progress; AI chat, embeddings and cancellation without benchmarking; Notes on external storage; integrated scanned-PDF run; small ZIM/article; live CSRF mutation; LAN disable/re-enable; token-specific OFFGRID session invalidation. These must be tested or explicitly carried with owner acceptance before claiming full consolidated acceptance. |
| Blocked | True WAN-isolated LAN lacks a suitable test WLAN/client. Android learner playback was blocked at the OFFGRID login page during this check; no credentials were entered. The two historical theme failures cannot be matched to a test because IDs/logs are absent. |
| Explicitly deferred | Automatic Kolibri listener recovery (7C); full production restore rehearsal (6C); prebuilt migration of an existing install (6B); AI performance/thermal/Qwen3.5 compatibility; gaming additions, LAN messaging, and other roadmap deferrals. |
| Confirmed unresolved defect | Chif 5 works from Library but fails from Downloads. This is a release acceptance blocker until corrected or explicitly accepted with a documented limitation. |

Chif 5 is the only confirmed product defect identified in this review. The listed physical/security checks are acceptance gates, not proven implementation defects. They can move to a later milestone only if the project owner accepts the residual risk and the consolidated matrix keeps them visibly open. The two historical theme failures remain unclassified beyond “unverified report” until original evidence is available.

## Production deployment and recovery readiness

**No deployment was performed.** The prepared package is not a production release for this source-based installation. The current production runtime root is `~/nomad-m2b`; its persistent environment, databases, service state, content assignments and native services must be kept separate from any future candidate release. The retained `d29d3cb` source is available as a prior release, but switching back was not rehearsed in this milestone. Recovery is therefore **retained, not restore-test verified**.

Before a later deployment, prepare an immutable source release from the reviewed revision, verify the source tree and package checksums, preserve `~/nomad-m2b` and its persistent environment/configuration, retain the current `f5137e5` release and `d29d3cb`, then use the established managed stop/switch/start procedure. Confirm HTTP health, managed web/worker/Redis state, SQLite integrity, and targeted pages before accepting the new pointer. Do not initialize a replacement production database or apply migrations without a reviewed migration plan and a consistent backup. If the candidate fails, preserve evidence and obtain explicit approval before any rollback. The existing prebuilt installer refuses an existing production/source root and must not be used as an update mechanism.

The 5J.4A candidate is **prepared for review, not ready for consolidated acceptance or deployment approval** while the confirmed Chif 5 Downloads defect and material physical/security acceptance gaps remain open.

## 5J.4A.1 final blocker remediation

### Repository synchronization

The reported `.git/index.lock` failure was caused by the execution environment's filesystem restriction, not repository ownership or mode bits. No stale `index.lock` existed. The repository and index were writable under the supported elevated permission path. The pending 5J.4A documentation was committed and pushed as `821062f3a06dee7f200d2a0c1ae79511300db6a4`; `origin/modernize-termux` is synchronized to that revision. The three pre-existing untracked documents (`PUBLIC_DOMAIN_EBOOKS_REPORT.md`, `docs/MILESTONE_4E1A_AI_RUNTIME_LIFECYCLE.md`, and `docs/MILESTONE_4E1B_POCKETPAL_PERFORMANCE_COMPARISON.md`) remain untracked and untouched.

### Chif 5 Downloads playback: read-only findings

The owner-reported contrast remains: Chif 5 plays from Library and fails when opened from Downloads. The failure could not be reproduced in an authenticated browser during this task, so there is not enough evidence to attribute it to OFFGRID, the deployed Kolibri compatibility patch, the downloaded file, or upstream Kolibri. No speculative correction or production change was made.

Read-only checks on the active Kolibri 0.20.0-beta1 runtime established:

| Check | Result |
|---|---|
| Chif 5 content record | Video node `e11b514dd3cd4124b386343637e2ad54`, content ID `36f1537029ff4ce497f3bfd57d0b8133`, marked available with one on-device resource. |
| Download request | USER_INITIATED request is COMPLETED. |
| Local MP4 | Present on assigned microSD storage; 4,343,637 bytes. MD5 matches the content-addressed filename. No content file was changed. |
| Native media route | A byte-range request returned HTTP 206, `video/mp4`, `Accept-Ranges: bytes`, and the correct total length (4,343,637). This demonstrates the stored MP4 and native range-serving path work. |
| Gateway/browser playback | Not conclusively compared between Library and Downloads. A request made without an authenticated OFFGRID session and with a nonmatching Referer was rejected by the expected origin policy; this is not evidence of a valid playback failure. No authenticated failing MP4 request or route trace was captured. |
| Kolibri UI source | The installed beta1 bundle confirms Downloads is a distinct `/my-downloads` route and its request list is keyed by `contentnode_id`. Static bundle inspection did not establish the player navigation URL or a defect in that handler. |

These results rule out a missing or checksum-invalid MP4 and confirm native byte-range delivery. They do **not** identify why the Downloads UI fails, nor establish whether the problem lies in its player navigation, authenticated gateway request, renderer initialization, or upstream Kolibri behavior. The remote URL-prefix correction is not implicated by this evidence. The exact root cause remains unknown; a safely targeted fix cannot be justified without an authenticated failing request/path or a reproducible browser trace. The original archive, metadata, download record, accounts and learner progress were preserved. No Kolibri restart or deployment occurred.

### Previously exposed OFFGRID session

Token-specific invalidation remains **unverified**. The configured two-hour session-store age is not proof that the previously exposed session expired or was revoked. The supported logout handler clears and regenerates the session presented by that browser, but that does not prove invalidation of a separate exposed session. No token value was replayed or recorded. No active sessions were cleared, signing secrets rotated, or credentials changed because those actions require owner approval and can sign out other active users. Safest next action: if the original browser is still available, sign it out using OFFGRID's normal logout flow and sign in again; for server-side revocation when that client is unavailable, approve a session-store/key rotation procedure after its impact on all active sessions is reviewed.

### Release and acceptance disposition

No application source correction was required or made, so the validated `a35452f` Android archive remains unchanged at 149,957,655 bytes with SHA-256 `caf7fff8f0d5b2fbf2ca29626c9647587af7696bc9d62de4478318e6013c7411`. The active Moto remains on OFFGRID `f5137e5`; no deployment or rollback occurred. The documentation-only closeout was pushed to `origin/modernize-termux`.

**Recommendation: NO-GO for consolidated production acceptance or deployment of the prepared package.** Chif 5 Downloads is still a confirmed user-visible defect without a confirmed cause or correction; Android Education, token-specific session invalidation, and other acceptance items listed above remain open. This recommendation does not request a rollback of the current production release. Continue from the current production state and capture only the authenticated failing Downloads request (URL path, status, content type, Referer and range headers; never cookies) before proposing an application or gateway change.

