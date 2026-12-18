# Milestone 6A.3 — Optional Service Provisioning and Easy Setup Acceptance

**Disposition: CONDITIONAL PASS.** Easy Setup completed one isolated content
provisioning flow and several optional-service checks. Core behavior, Kiwix
content access, and CyberChef initialization plus four representative
operations passed in Android Chrome after follow-up. The exact cause of the
earlier CyberChef loading screen was not established. Other engines/content
were intentionally not installed where there was no suitably small fixture or
an authorized isolated destination. Production remained unchanged.

## Baseline and isolation

- Production remained at source revision `a35452f499538117374483e21d0d40764a9324a6`
  under `$HOME/nomad-m2b`, with port 8080. Health returned HTTP 200 before,
  during, and after this milestone.
- Testing reused the 6A.2 isolated installation at
  `$HOME/offgrid-6a2-acceptance`; its own `NOMAD_HOME`, config, database,
  storage, Redis, logs and supervisor were retained. The active release path
  was the isolated `releases/a35452f499538117374483e21d0d40764a9324a6`.
- Isolated web and Redis used ports 18081 and 16380. Kiwix was explicitly
  assigned port 18082 and reported `lanPort: null`; it exposed its test ZIMs
  through the isolated same-origin library route. Production ports, databases,
  content, settings and service processes were not changed.
- Shared Termux already contained `kiwix-tools` 3.8.2. No package install or
  shared Termux version change was made. CyberChef and the five ZIMs were
  installed only beneath the isolated runtime data directory.

## Easy Setup implementation and profile acceptance

The existing five profile definitions remain Core, Essential, Digital
Basecamp, Expedition and Custom. The profile helper checks passed and the
physical Android wizard rendered its selection, content, service and review
steps after a runtime defect was corrected. Essential was selected and edited;
larger profiles were not provisioned. Selection remains a plan: installed
engines show their actual status and direct users to service Settings for
installation. Easy Setup does not falsely mark a selected engine installed.

The isolated review displayed the selected Computing & Technology Essential
tier (five ZIMs, catalog estimate 22.0 MiB), map selections (none), and model
selections (none). It displayed 27.1 GiB free of 106.7 GiB in the isolated
environment. No storage assignment changed. Existing internal shared-storage
locations that were unavailable/read-only stayed so; the wizard did not
redirect them to another volume. Review and explicit confirmation worked.

### Easy Setup defect corrected

Android Chrome exposed `ReferenceError: IconCpu is not defined` while rendering
the AI-model portion of step 3. The component was used but missing from the
Tabler icon import. `IconCpu` is now imported in
`admin/inertia/pages/easy-setup/index.tsx`. TypeScript typecheck and production
build passed after the correction; the corrected built assets were applied
only to the isolated test release. The physical wizard then rendered and
completed the selected flow. This source correction is not deployed to
production.

The confirmation triggered the existing download API. It did not install
selected engines or alter assignments. The existing completion page and
downloads service reported no active jobs after completion.

## Optional-service and content results

| Service/content | Result | Device evidence |
| --- | --- | --- |
| Kiwix / Information Library | **PASS, isolated sample** | Started from Settings on port 18082. Five ZIMs appeared with titles; FreeCodeCamp opened and rendered its welcome/article list in Android Chrome. Kiwix reported `lanPort: null`. The final status was stopped and port 18082 was absent before the isolated runtime shutdown. |
| CyberChef 11.7.0 | **PASS, focused Android check** | The pinned install was compared read-only with production: both contain the same 135 files and matching SHA-256 inventory (about 80.0 MiB). After an isolated-runtime restart, Android Chrome rendered all 506 operations. Local HTML, JS, CSS, fonts and images loaded with expected MIME types; no failed requests or JavaScript exceptions were observed. Base64 encode/decode, SHA-256, and JSON formatting returned expected output. The prior “Decompressing malware…” screen was not reproducible; its exact cause is unknown. No production files or CSP were changed. |
| EmulatorJS 4.2.3 | **Review only** | API reported available version 4.2.3, not installed; no authorized disposable ROM fixture or isolated ROM location was available. No emulator package or ROM was downloaded. |
| Offline Translation | **Review only** | Bergamot 0.4.9 was available but not installed; no usable authorized translation-model destination was configured in this isolated profile. No engine or language pack was installed. |
| Offline Maps | **Review only** | Catalog loaded and selection/review UI was exercised. No PMTiles fixture existed in the repository; the smallest displayed regional collections were hundreds of MiB to GiB. No map was downloaded or assignment changed. |
| AI Assistant | **Review only** | No models were selected or downloaded. No model inference or benchmark was run. |
| Education Platform | **Review only** | Isolated instance accurately reported Kolibri as not installed/not running. Production Kolibri was not inspected for changes, installed, stopped or modified. |

Kiwix installed five ZIMs totaling 21,585,239 bytes (20.6 MiB on disk):
`devdocs_en_css_2026-07.zim`, `devdocs_en_html_2026-07.zim`,
`devdocs_en_javascript_2026-07.zim`, `devdocs_en_python_2026-08.zim`, and
`freecodecamp_en_all_2026-08.zim`. Each file existed in the isolated ZIM
directory, had a completed catalog entry, and had a recorded SHA-256 digest.
The API reported no active download jobs. SHA-256 values were computed locally
as file fingerprints; a separate expected upstream digest was not available
for comparison. The FreeCodeCamp archive was opened and read. True offline
playback was not verified because network radios were left untouched and no
independent WAN-isolated LAN was available.

The measured CyberChef installation footprint (including its install-lock
database) was about 80.0 MiB. No maps, translation packs, EmulatorJS package,
AI models, ROMs, or optional external dependencies were added. Kiwix used the
already-present shared Termux binary, so its binary size is not charged to the
isolated runtime or double-counted.

## Failure handling and test evidence

- Focused production tests: 6/6 passed (`easy-setup.test.mjs`, Kiwix library
  state and managed Kiwix startup). The loopback-bind test initially met the
  execution sandbox restriction; rerunning it with local socket permission
  passed. Typecheck and Vite/Adonis production build passed after `IconCpu`
  correction.
- Focused engine unit coverage: EmulatorJS-related file 10/10 and translation
  engine file 7/7 passed. Those tests cover pinned archive/engine handling,
  failed update retention, cancellation/retry, insufficient storage,
  unavailable storage, and invalid translation imports. They are unit tests,
  not physical tests of the corresponding installation flows.
- A direct Kiwix state-change request without the application CSRF token
  returned HTTP 403. Kiwix was started through its Settings control instead.
- The Android 6A.2 installer tests had already covered existing-target
  refusal and final-confirmation cancellation. They do not represent
  optional-engine cancellation.
- This milestone did not inject a failed remote catalog, insufficient-storage
  state, partial/failed optional-engine download, wrong service checksum,
  cancelled engine install, interrupted engine install, or repeat install.
  Those failure modes remain unverified; helper/unit coverage for a particular
  engine must not be generalized to all provisioners.
- Easy Setup cancellation stops submission of later operations; previously
  submitted downloads remain managed through Downloads. No cancellation or
  process interruption was induced during this test.

## Lifecycle, offline limits, and remaining work

The isolated runtime health was HTTP 200. Its own supervisor stop completed:
Redis/web/worker reported no managed process, port 18081 became unavailable,
and test port 18082 was absent. Production health remained HTTP 200 afterward.
The existing isolated package, ZIMs, CyberChef files, backups and configuration
were retained. Other existing isolated runtimes were not stopped.

### 6A.3A follow-up evidence

The isolated CyberChef workspace was opened again after restarting only the
isolated OFFGRID runtime. The initial loading/decompression screen disappeared
and remained usable through focused browser verification. A read-only compare
found production and isolated CyberChef 11.7.0 file inventories identical
(135 files; matching per-file hashes). The pinned archive is SHA-256 checked
by `native_cyberchef.ts`, extraction checks the entry point and required files,
and the installed worker-enabled bundle initialized in Chrome. Therefore
archive damage, incomplete extraction, a persistent asset-path/MIME failure,
and a reproducible CSP or browser exception were not supported by evidence.
The transient screen's cause remains undetermined; no speculative application
or CSP change was made.

The browser check executed locally: `OFFGRID` encoded to
`T0ZGR1JJRA==`, that value decoded to `OFFGRID`, SHA-256 produced
`b728e01ff9e26d28c0613ec7d93020eb63399aa61f01ea5f14cee09a418258d4`, and a
sample JSON object was formatted into an indented structure. Asset requests
were local to the isolated host; no external dependency was required. No
operation data was sent to a remote service.

The `IconCpu` import fix remains present in the Easy Setup source. The
production packager builds from `admin/build`, which is generated from that
source, so future packages built from this source include the correction. The
currently accepted production revision/package (`a35452f`) predates the fix;
deployment remains pending. The isolated runtime was stopped with its managed
supervisor after verification: Redis, web and worker reported no managed
process, isolated health became unavailable, and production `/api/health`
remained HTTP 200. No production release, service or data was changed.

No radios or production LAN settings were changed. This was not a true offline
test. Catalogs and packages depend on upstream access until cached. Offline
operation still depends on previously provisioned local assets, engines,
content and Termux prerequisites; complete offline prerequisite recovery is
deferred to 6D.

## Focused readiness for 6A.4

The isolated Easy Setup content plan and ZIM provisioning path are usable,
Kiwix can display/read installed content, and CyberChef now initializes and
passes its focused browser checks. Acceptance remains conditional because fresh
provisioning of EmulatorJS/ROMs, translation packs, maps, and AI models was not
physically exercised, and the optional-engine failure/interruption matrix is
incomplete. These are acceptance gaps, not confirmed defects. Offline startup
and content use were not tested with radios disabled. The `IconCpu` correction
still awaits production deployment. 6A.4 may proceed as a conditional
acceptance milestone with those gaps carried forward; no production release is
authorized or implied by this report.
