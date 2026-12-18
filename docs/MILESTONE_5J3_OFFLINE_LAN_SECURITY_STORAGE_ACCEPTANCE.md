# Milestone 5J.3 — Offline, LAN, Security and Storage Acceptance

**Status:** Partial acceptance, accepted to proceed to 5J.4. Standalone offline
UI, storage registry, and Kolibri LAN recovery checks passed. True WAN-isolated
LAN is deferred because no suitable test network is available; remaining
physical playback/security checks carry forward.

**Production release:** `f5137e5` (source-based Moto installation)
**Repository checkpoint:** `afe283c`
**Device:** Moto G Power (2026), Android 16
**Date:** December 18, 2026

## Baseline and production state

The running Node application process was in the existing `f5137e5` source
release directory and used persistent runtime root `~/nomad-m2b`. The device
reported two Termux-owned Node processes (web application and worker), and
Redis was listening on loopback. `/api/health` returned HTTP 200 over the
device LAN after connectivity was restored. A later read-only check returned
`ok` for the OFFGRID database and Kolibri's primary and supporting SQLite
databases. No application deployment, rollback, content change, or storage
assignment change was performed.

Production Access settings are **authentication enabled**, **LAN enabled**,
password present, and **passwordless LAN disabled**. The active application
listener is `0.0.0.0:8080`. The access page reported no pending restart before
the offline radio test. The original settings were retained.

At baseline, the dashboard reported Copyparty running, CyberChef ready,
EmulatorJS ready, Kolibri installed/running/healthy, Translation installed and
available, Notes available/writable, and Kiwix and native AI installed but
stopped. No service was started solely for this milestone.

## Standalone offline check

The recorded radio state before testing was airplane mode off, Wi-Fi enabled,
and the mobile-data setting enabled. For the offline check, Wi-Fi and mobile
data were disabled. Android then reported no active default network, cellular
data state `-1`, and cellular registration out of service. Thus there was no
WAN path during the browser check; this was a device-local offline test, not a
LAN-without-WAN test. Browser cache was disabled through Chrome DevTools.

Android Chrome retained its signed-in OFFGRID session and loaded each route
from `http://127.0.0.1:8080` without redirecting to login. The visited pages
identified themselves as the expected OFFGRID page and showed no broken image
elements or visible network-error text:

| Area | Offline result | Scope and limitation |
|---|---|---|
| Command Center | Pass | Rendered with browser cache disabled. |
| Information Library | Partial | OFFGRID page rendered; Kiwix was stopped, so no ZIM article was opened. |
| Maps | Pass for local rendering | MapLibre canvas was 1016×1458 and the page requested five local tile/archive resources. Existing assigned archives were present. |
| AI Assistant | Partial | Chat page rendered; dashboard showed the native AI service stopped. No inference request was made, conversation created, or performance measured. |
| Data Tools | Pass for local interface | CyberChef page and its local iframe loaded. An operation was not repeated; prior offline CyberChef operation evidence remains applicable. |
| Retro Gaming | Pass for library interface | Library route rendered. No game was launched in this pass; prior physical offline NES/SNES/Genesis/GBA evidence remains applicable. |
| File Manager | Pass for interface | Native manager route rendered. No user files were changed and no upload/download was run. |
| Offline Translation | Pass for interface | Page rendered. The prior cache-disabled offline Android checks of all six directions remain the functional evidence. |
| Books & Documents | Pass for interface | Library route rendered; no document or reading position was changed. Existing Android reader evidence remains applicable. |
| Notes | Pass for interface | Notes route rendered; no note was created or edited. Physical use of the currently assigned Notes volume was not repeated. |
| Education Platform | Partial | OFFGRID page loaded its iframe from `http://127.0.0.1:39251/kolibri/`; the child frame loaded Kolibri's local `/kolibri/en/auth/` route. No Android Kolibri sign-in or learner content playback was performed. |
| Easy Setup | Partial | Local wizard route rendered offline. No catalog selection, provisioning action, or content download was attempted, so remote-catalog fallback behavior remains unverified. |

For pages other than Education, the browser reported no non-local resource
origins during the sampled route loads. Education's one additional origin was
the device loopback Kolibri gateway, not an Internet host. This verifies the
sampled UI asset path, not every optional service workflow.

The original radio settings were restored afterward: airplane mode off,
Wi-Fi enabled, and mobile-data setting enabled. Wi-Fi remained active for the
recovery in 5J.3A; no second radio cycle was performed. Temporary Chrome/ADB
forwards and task-created files were removed. No test files were written into
user content locations.

## LAN and authentication security

From a Mac client on the existing Wi-Fi network, the application health route
returned HTTP 200. Without an OFFGRID session, `/home` redirected to login
(HTTP 302) and `/api/kolibri/status` returned HTTP 401. An invalid Host header
was rejected with HTTP 403. Direct TCP connections to Redis (6379), llama
(32600), Kolibri's native backend (39253), and Ollama-compatible API (11434)
were refused. These checks show that the app is intentionally reachable while
private native backends are not directly exposed.

No credentials were read, changed, or recorded. The project owner later
confirmed that the Education Platform loaded in Mac Chrome over LAN after the
Kolibri gateway recovery. An authenticated mutation/CSRF round-trip,
passwordless LAN behavior, and LAN disable/re-enable remain untested. Source
review confirmed that CORS is disabled, application origin/Host checks are
strict, and cross-site mutation/Fetch Metadata protections remain in place.
Focused storage, file-manager and Kolibri integration tests passed 51/51,
including traversal/symlink boundaries and gateway origin/session policy.
These tests do not substitute for authenticated physical LAN acceptance.
An attempted filtered run of the isolated production core harness was
inconclusive: its health setup timed out, and a later selected case depended
on setup state from an omitted test. No production service was touched by that
harness attempt; it is not counted as a pass or a production security result.

### Kolibri LAN listener recovery (5J.3A)

After the offline radio cycle, both educational gateway listeners (`39251` and
`39252`) were bound to loopback and Mac LAN connections were refused. With
Wi-Fi active, the owner explicitly authorized one managed Kolibri restart.
Before it, Access settings showed authentication and LAN enabled, the app
listened on `0.0.0.0:8080`, health returned HTTP 200, and OFFGRID reported
Kolibri installed/running/healthy at `0.20.0-beta1`. No retry was made.

After that single restart, Kolibri returned to running/healthy at
`0.20.0-beta1`. Both gateways listened on the current Wi-Fi address
`192.168.50.54` as well as their loopback addresses. The Kolibri native
application and ZIP backends remained on `127.0.0.2:39253` and
`127.0.0.2:39252`; Redis and inference remained loopback-bound. Mac Chrome
direct LAN checks reached both gateway ports. The owner confirmed that the
Education Platform loads from Mac Chrome over LAN.

Post-restart, requests to the Kolibri frame, checksum-addressed content and
isolated ZIP gateway without an OFFGRID session returned HTTP 401. A
cross-origin request returned HTTP 403. Direct access to the Kolibri native
backend and other private service ports remained blocked. The OFFGRID health
endpoint remained HTTP 200. A read-only Termux check confirmed the installed
Kolibri metadata version `0.20.0b1`, the remote-URL patch marker in the active
managed environment, and an exact match between its patch helper and the
deployed release helper. The existing patched beta runtime is therefore still
active; no upgrade, reinstall, rollback or content import occurred.

This verifies recovery through the supported control, but not automatic
listener recovery after network changes. That reliability improvement is
deferred to Milestone 7C. No gateway policy was weakened.

The user confirmed no suitable isolated Wi-Fi network is available. No router
or household network setting was changed. Consequently true WAN-isolated LAN
acceptance—including remote access to local content while independently
verified WAN is unavailable—remains blocked. To close it, the project owner
must provide a separate WLAN/AP with WAN disconnected (or another approved
WAN-isolation network), a second LAN client, and independent confirmation that
WAN is unavailable from both clients. Then verify Command Center, local assets,
File Manager, Kolibri and representative local content from that second
client.

## Kolibri security boundaries and exposed-session disposition

The OFFGRID Education page and its localhost Kolibri authentication frame
loaded while offline. After the approved restart, the owner confirmed the
Education page loads from Mac Chrome over LAN. The native Kolibri backend
remained loopback-only, while gateway authorization and cross-origin rejection
were confirmed with focused requests.

Existing source and focused tests verify OFFGRID session authorization,
Host/Origin checks, cookie separation, read-only checksum-content routing,
restricted educational ZIP routes, and the separate sandbox origin.

The previously exposed OFFGRID cookie was not read, correlated, or replayed.
The installed session configuration uses a file store with a two-hour age; the
store rejects session data whose last modification exceeds that age when the
session is read. The disclosed request was over 30 hours old at this review,
but the corresponding session record was not inspected and intervening use
cannot be independently ruled out. Therefore the configured expiry policy is
not proof that this specific OFFGRID session was invalidated; session
invalidation remains unverified. The owner separately confirmed signing out
of and back into Kolibri in Mac Chrome. An XSRF value alone does not
authenticate a request. No global secret rotation or credential change was
necessary or performed. No credential, cookie or token value appears in this
report.

Android learner sign-in, lesson rendering, H5P interaction, learner progress,
and cold-cache offline playback remain open; the Android frame was at
Kolibri's sign-in page.

## Unified storage registry

The live registry reported 13 authorized roots and four explicit directories.
The physical storage state was:

| Physical volume | Capacity | Available | State |
|---|---:|---:|---|
| Internal Android shared storage | 106.7 GiB | 32.9 GiB | Available, writable |
| Removable microSD `FF72-BBDE` (exFAT) | 461.2 GiB | 52.5 GiB | Available, writable |

`internal-shared` and `android-shared` resolve to the same physical internal
volume; the registry groups them once for capacity totals. It separately
reports the microSD volume. Existing assignments were unchanged: Documents,
Downloads, Music, Notes, Photos, Software and Videos use internal shared
storage; ROMs and translation models use the removable card; Books retains its
existing SD and explicit Books-directory assignments. The live registry
reported all configured locations available and writable. The Notes category
is currently assigned internally; external-volume Notes preservation/recovery
is covered by disposable automated fixtures, not a physical external-Notes
write in this pass.

The 51 focused tests passed for storage registry physical-volume de-duplication,
assignments, unavailable-volume behavior without fallback, authorized roots,
path traversal/symlink rejection, File Manager operations, Notes recovery,
PDF local assets/ranges, Translation storage, and Kolibri gateway policy.
No actual upload/delete or storage assignment change was performed in
production. The SD card was not removed; disconnect/reconnect remains deferred
to 7D.

## Offline dependency review

The source review found no remote font imports or mandatory remote
script/style/image references in the sampled first-party pages and local
service shells. Translation, PDF.js/Foliate, Notes, File Manager, CyberChef and
EmulatorJS are served locally. External Kiwix/remote catalog discovery and
user-configured remote services are optional online functions. Kolibri
remote-streamed assets intentionally require Internet; downloaded educational
assets are served through its local content store. The browser route check
found zero external origins on the sampled non-Education pages. This is a
targeted review, not a full packet capture of every service.

## Verification record and remaining acceptance

| Requirement | Result |
|---|---|
| Production app health | HTTP 200 over Wi-Fi LAN after restoration. |
| Active revision/runtime | Existing `f5137e5` release path; persistent `nomad-m2b` runtime. |
| Database integrity | SQLite check `ok`; no database changes were made. |
| Standalone offline UI | All twelve sampled first-party routes loaded with cache disabled; detailed exceptions above. |
| Actual offline content | Local MapLibre canvas passed; other content/playback checks use cited prior evidence or remain open. |
| LAN auth/security | Unauthenticated redirect, protected API 401, invalid Host 403, direct private backend ports refused. Owner confirmed authenticated Education page loading; Kolibri logout/login was owner-confirmed. The OFFGRID session's configured TTL is known, but token-specific invalidation was not independently verified. CSRF mutation, passwordless LAN and LAN toggles remain open. |
| Educational gateway | One approved managed restart restored 192.168.50.54 gateway listeners; native Kolibri backends stayed loopback-bound. Owner confirmed Education loads in Mac Chrome. No-session requests returned 401; cross-origin request returned 403. |
| Storage | Registry locations available/writable and capacity de-duplicated; focused tests 51/51. No user files or assignments changed. |
| WAN-isolated LAN | Blocked: no suitable isolated WLAN/second-client setup; no infrastructure changes made. |
| Production changes | One user-approved managed Kolibri restart only; the service remained enabled with existing settings. No app deploy, upgrade, reinstall, rollback, storage assignment change or content change. |

5J.3 remains **partial** and is accepted to proceed to 5J.4. True WAN-isolated
LAN is deferred because a suitable test network is unavailable. Automatic
Kolibri LAN listener recovery after network changes is deferred to Milestone
7C. Android educational playback, learner progress, live CSRF mutation,
LAN-disable/re-enable, and iPhone checks carry into 5J.4 or their assigned
milestones. The 51 focused test passes and previously verified offline
functionality remain accepted; no additional broad suite was run.
