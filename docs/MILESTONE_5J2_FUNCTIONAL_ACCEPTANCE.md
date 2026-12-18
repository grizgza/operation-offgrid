# Milestone 5J.2 — Consolidated Functional Acceptance

**Status:** Partial acceptance; proceed to 5J.3 with the listed acceptance gaps.

**Production OFFGRID:** `f5137e5` (source-based Moto installation)
**Documentation baseline:** `db27ddb`
**Kolibri:** patched `0.20.0-beta1` remains installed; no Kolibri action was taken.

## Summary

The existing production application is available: the Moto's `/api/health`
returned HTTP 200 through a temporary ADB forward. Android 16, Wi-Fi enabled,
airplane mode disabled, and the managed Node web and downloads-worker
processes were present. The temporary forward was removed after the check.
Direct Mac-to-phone LAN requests were blocked by the execution environment;
the health result is from the device's existing app through ADB, not a new LAN
browser acceptance.

Plex availability and login remain **user-accepted** from 5J.1 and were not
tested again. Focused isolated checks passed for themes, Easy Setup profile
helpers, application API contracts, Notes, documents, File Manager,
Retro Gaming and Kolibri gateway policy. They do not substitute for the
physical authenticated interactions still listed below.

One confirmed low-priority UI defect was corrected in the development source:
the shared app header overflowed at narrow widths because the mobile back-link
label competed with the full-size logo. The link is now icon-only below the
`sm` breakpoint with an explicit accessible name. A headless Chrome fixture
using the current compiled styles measured no document or header overflow at
320, 360, 390, 768, 1024, 1440 and 1920 CSS pixels after the correction. This
change has **not** been deployed to production.

## Focused verification

| Check | Result |
|---|---|
| Production app availability | `/api/health` HTTP 200 through temporary ADB forward; forward removed. No restart or setting change. |
| Easy Setup helpers | 4/4 tests passed for five profiles, capability states and catalog-size handling. Actual production provisioning was not run. |
| OFFGRID/Kolibri theme and related focused units | 43/43 passed after refreshing stale test expectations. The dedicated Kolibri theme checks passed 3/3. |
| AI model, template, stream and error handling | 23/23 passed, including disposable GGUF validation/import, Qwen template selection, stream completion and safe error messaging. These are automated contract tests. |
| Isolated application API harness | `core.test.mjs` and File Manager production harness passed 15/15. The harness uses disposable data and a fake inference server; it verifies application chat/streaming, conversation state, cancellation, embeddings and lifecycle contracts, not the Moto's real model inference. |
| Easy Setup and Kolibri production harness tests | 7/7 passed (four Easy Setup helper checks and three Kolibri theme checks). |
| TypeScript | Node 24 `npm run typecheck` passed. |
| Production build | Not run; no production build was needed for the focused correction. |

The focused File Manager fixture created and removed only temporary files. A
name containing spaces, Unicode, `%`, apostrophes and parentheses survived
URL query encoding, listing, download, rename and confirmed deletion. Existing
traversal and symlink protections remained covered by the passing test suite.

## Acceptance by area

### Easy Setup

The five-profile implementation from commit `16af862` is an ancestor of the
deployed `f5137e5` release. It is therefore present in production. Existing
tests cover profile construction, service-state classification and catalog
size calculation; 5J.1 also served the Easy Setup route from an isolated
Android package. The current production wizard was not interacted with because
its route requires the authenticated browser. No content download, engine
installation, storage assignment change or production provisioning API call
was made.

**Status:** Implemented and deployed; production functional acceptance remains
open for installed-service accuracy, actual catalog selection, review and
confirmation, destination selection, capacity failure, progress/errors, and
one small disposable provision through the supported APIs. This avoids
starting an irreversible or background download without a controlled
authenticated browser session.

### Education Platform

The user previously confirmed My Juffrou, Listen, Watch, Practice and Create
render online in Mac Chrome, and Chif 5 plays from Library. The user also
reported that Chif 5 fails from Downloads. The 5H.5C report records that
Downloads failure as separate from the fixed remote URL prefix issue; the
exact failing Downloads navigation/request was not established. This
milestone did not reproduce playback, inspect current learner state, or change
the beta runtime. The previously observed missing thumbnail assets are not
evidence of the video playback cause.

**Confirmed defect — Medium:** Chif 5's Downloads entry does not play, while
the same downloaded video plays from Library. Root cause remains unconfirmed.
The existing beta1 runtime and educational content were preserved.

### AI Assistant

The isolated application harness passed API-level checks using a fake
llama-server: model listing/import, non-thinking Qwen3 template selection,
chat response, streamed completion, conversation persistence, cancellation,
idle lifecycle and embedding response handling. Model-manager and stream
parsing unit tests also passed.

No authenticated production AI Assistant session was available to exercise the
actual installed model. Real Moto model availability, chat response, saved
conversation, cancellation and embeddings therefore remain **unverified in
production**. No real inference request, benchmark, model change or download
was made. This milestone did not change AI settings or binaries.

### Retro Gaming

Prior Android verification remains valid for NES/SNES/Genesis/GBA, fullscreen
and touch controls (5C.2/5C.3/5I.5); the focused EmulatorJS and section tests
passed. No new Android gameplay regression test was needed for the shared
header change.

No physical iPhone was connected. An iOS Simulator runtime is installed, but
there is no automated iOS Safari harness connected to the authenticated
production player in this checkout. Desktop Chrome layout checks and source
tests do not establish iPhone acceptance. Initial launch/Tap to Play, blank
area taps, simulated fullscreen and touch controls remain open for an actual
iPhone session or a dedicated iOS WebKit harness.

### Notes

Focused tests passed for external-volume preservation/recovery, concurrent
revision conflict detection, create/update/search/rename and persisted editor
formatting/security rules. All test notes lived in temporary directories and
were removed. Production notes and storage assignments were not changed.

**Status:** Existing automated storage/conflict behavior passed; physical
browser use against the user's external Notes volume was not repeated.

### Books and Documents

The earlier 5F.1 Android compatibility test rendered a two-page scanned PDF.
The integrated reader was later verified with text-PDF navigation and an
image-heavy 103 MiB PDF (5F.4). In 5J.2, PDF byte-range parsing and local
PDF.js/worker/security assets passed unit coverage; no current production
scanned-PDF file was opened. Existing reading state and documents were left
untouched.

**Status:** Prior scanned-PDF rendering evidence exists; a fresh scanned-PDF
render through the current integrated production reader remains open.

### Information Library

No new ZIM archive was downloaded or existing archive changed. Prior Kiwix
implementation and LAN integration evidence remains in the earlier reports,
but this milestone did not exercise a small archive's Easy Setup provisioning,
integrity verification, registration and local article route end to end.

**Status:** Provisioning acceptance remains open; existing ZIM content is
preserved.

### Native File Manager

The new disposable special-character fixture passed listing, query encoding,
download, rename and confirmed deletion. Existing Android and microSD
acceptance remains supported by 5B.3–5B.4C.5; no user files or assignments
were touched. The test suite also passed path traversal and symlink-escape
checks.

### Remaining application functionality

The isolated production harness continues to cover authenticated Command
Center, application bootstrap, storage and local service API behavior. Prior
offline Translation, Maps, CyberChef, Books library and custom-card evidence
was reused; no broad route sweep or full service smoke test was repeated.
Physical offline application/content coverage, LAN security and storage
resilience are reserved for 5J.3 and subsequent reliability work.

## Theme failures and narrow header correction

The dedicated current OFFGRID theme checks passed, and the Kolibri theme suite
passed 3/3. The two historical failure reports contain no test names or output,
so they cannot be matched to a specific prior run. No theme defect was
confirmed.

The wider focused run did find stale assertions, rather than runtime theme
failures: EmulatorJS expected obsolete theme fallback and square icon sizes;
Notes expected superseded layout and MDXEditor selectors; and the shared
sidebar check assumed a class sequence without the existing mobile top
padding. The assertions were updated to check the current semantic colors,
actual PNG dimensions, current checkbox role styling and current layout. The
resulting focused suite passed 43/43. These test updates did not change Notes,
sidebar or theme runtime behavior.

The header overflow was separately reproduced in headless Chrome: the
unmodified shared header's content reached 396px at a 360px layout width and
at 390px. After making the mobile back link compact and adding its accessible
name, its bounds fit at 320, 360 and 390px; the tablet and desktop widths also
fit. This is a source correction only; production remains `f5137e5` until an
approved deployment.

## Defect classification

| Priority | Finding | Disposition |
|---|---|---|
| Critical | None found in the checks completed here. |
| High | None confirmed. |
| Medium | Chif 5 fails from Downloads while Library playback works. | Existing, user-reported defect; root cause still unknown. |
| Low | Shared header overflows at 360/390px in production. | Fixed in development source and verified at seven widths; not deployed. |
| Deferred / unverified | Easy Setup production provisioning, real Moto AI flows, physical iPhone, current integrated scanned-PDF playback, ZIM provisioning, Chif 5 Downloads diagnosis, and physical offline/security/resilience acceptance. | Carry forward; do not claim as passed. |

## Deployment and recovery readiness

No application was deployed and no production service was restarted. The
Moto remains on source release `f5137e5`; the previous source `d29d3cb` and
persistent runtime `~/nomad-m2b` remain as recorded in 5J.1. No migrations,
content changes, model changes, storage changes or preference changes were
made. Health was checked without changing the app state. The prior release is
retained, but a recovery switch was not rehearsed; recovery is retained, not
restore-test verified. The Android ARM64 archive remains an isolated-install
prototype rather than a production update path.

## Readiness for 5J.3

5J.2 is **not full functional acceptance** because several requirements need
the authenticated production UI, a controlled disposable content action, or
an iPhone. It is ready to proceed to the planned 5J.3 reliability acceptance
provided these gaps remain explicit carryovers. The header correction should
be included in a later approved release before production narrow-width
acceptance. Do not deploy or change recovery/data state as part of this
closeout.
