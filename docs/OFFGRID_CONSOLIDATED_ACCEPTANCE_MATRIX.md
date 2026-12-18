# OFFGRID Consolidated Acceptance Matrix

This matrix distinguishes earlier recorded evidence from checks completed in
5J.1–5J.4B. A feature being listed as verified means
only that the cited scope passed; it does not imply a full end-to-end retest in
this release-preparation session.

| Area | Existing verified evidence | Outstanding acceptance |
|---|---|---|
| Command Center and navigation | Unified dashboard ordering, service cards, theme-aware branding, and local navigation are covered by 5A and isolated tests. In 5J.3, the signed-in Moto rendered `/home` with cache disabled while Wi-Fi/mobile data were off; restored-Wi-Fi LAN `/api/health` returned HTTP 200. The 5J.2 mobile back-link/header correction is deployed in `a35452f`; the physical production bundle contains the accessible label and mobile visibility class. Headless layout checks reported no overflow at 320, 360, 390, 768, 1024, 1440 and 1920 CSS px. | Post-deployment authenticated visual inspection was not repeated after authorized session revocation; persisted card-order verification remains outside this milestone. |
| Information Library | Kiwix native integration and same-origin access are documented in 5H.5C and prior reports. The OFFGRID page rendered offline in 5J.3; no ZIM article was opened because Kiwix was stopped. Existing ZIM content was untouched. | Small archive provisioning/integrity/registration/article acceptance remains open. |
| Offline Maps | In 5J.3 the offline Maps page rendered a non-empty MapLibre canvas (1016×1458) and requested five local map/tile resources with cache disabled. Prior PMTiles integration and browser evidence remain applicable. | A named SD archive and its external-storage access were not independently selected/tested in this pass. |
| AI Assistant | The 5J.3 chat page rendered offline with cache disabled. Isolated harness tests cover mock chat, streaming, conversation persistence, cancellation and embeddings; focused manager/template/stream tests passed. No benchmark or new conversation was made. | Dashboard reported the native AI service stopped; real Moto offline inference, installed-model availability, cancellation and embeddings remain unverified. Qwen2.5, timing/thermal and Qwen3.5-2B remain deferred. |
| Data Tools | In 5J.3 the OFFGRID CyberChef page and local iframe rendered offline with cache disabled; prior offline CyberChef operation evidence remains applicable. | No new file selection/operation was run in this pass. |
| Retro Gaming | NES/SNES/Genesis/GBA offline gameplay and Android controls passed 5C.2/5C.3; portrait/fullscreen work passed 5I.5. In 5J.3 the library route rendered offline. | No game was launched in this pass. iPhone first-launch, overlay, blank-area taps, simulated fullscreen and touch remain pending. |
| Native File Manager | Unified storage navigation, removable storage access and browser transfer passed prior physical checks. The 5J.3 native manager route rendered offline. Focused disposable tests cover special-character operations and traversal/symlink guards. | No physical upload/download was repeated in 5J.3; user content was not changed. |
| Offline Translation | Six English/Spanish/French/German directions, pivot, swap/copy/clear, and cache-disabled offline Android use passed 5D.4. The route rendered offline in 5J.3; the microSD assignment was available/writable. | No translation was run in this pass; existing functional evidence remains. |
| Books and Documents | Reader/storage picker and library reconciliation passed 5N/5N.1. Scanned-page rendering passed 5F.1; integrated text and image-heavy PDF reading passed 5F.4. The library route rendered offline in 5J.3; current PDF local-asset/range tests passed. | No fresh document was opened in 5J.3. Preserve the Books directory and reader state. |
| Notes | Native Notes editor and formatting/fullscreen work are documented in 5I.2–5I.5. 5J.2 focused tests passed external-volume recovery, conflict detection and persistence using disposable storage. The Notes page rendered offline in 5J.3. | Current physical Notes assignment is internal shared storage; external-volume behavior was not physically repeated. |
| Education Platform | User confirmed online Mac playback for My Juffrou and Listen/Watch/Practice/Create; Chif 5 works from Library. In 5J.3 the local Education page loaded the loopback Kolibri sign-in frame offline. In 5J.3A one approved managed restart restored LAN gateway listeners; the user confirmed Education loads in Mac Chrome. Patch marker/helper match and database integrity passed; native Kolibri backends remain loopback-only. In 5J.4A.1 read-only checks found Chif 5's completed 4,343,637-byte MP4 on assigned microSD, matching its content-addressed checksum; native Kolibri served byte ranges as HTTP 206 `video/mp4`. The 5J.4B deployment did not restart or modify Kolibri. | Android learner sign-in/content playback and progress remain open. Live authenticated CSRF-token rejection and LAN toggle acceptance remain open; automatic listener recovery after network changes is deferred to 7C. Chif 5 Downloads remains a user-accepted, unresolved deferral: verified file integrity, native HTTP 206 delivery and prior Library playback do not establish Downloads playback. No further investigation or Kolibri change was made. |
| Custom apps and Plex | **User accepted.** Protected Plex `/identity` check, private-LAN target validation, and card ordering were previously verified. 5J.1 adds async auto-checking, a one-minute in-memory cache, deduplication, and forced manual refresh. The focused Command Center/Plex suite passed 9/9. The owner manually accepted this feature; see the [5J.1 report](MILESTONE_5J1_ACCEPTANCE_RELEASE_PREPARATION.md). | No 5J.1 Plex acceptance item remains. The live reachable/unreachable/timeout/offline-LAN browser scenarios were not separately tested; owner acceptance closes this UI item. |
| Easy Setup | **Implemented and deployed** in `f5137e5`; five editable profiles and installed-service/status, storage and catalog review are in production. The route rendered offline in 5J.3 and existing helper tests pass 4/4. | Remote-catalog offline fallback was not exercised; actual provisioning/download, storage-capacity failure and confirmation remain open. |
| Settings | Access, storage, service and appearance settings have prior route and implementation coverage. | Confirm saved theme, LAN/authentication and storage preferences after an approved deployment. |
| Branding and themes | Latest supplied transparent logos are deployed in `f5137e5`; Plex and login are owner-accepted. Dedicated OFFGRID theme checks and Kolibri theme checks passed; the 5J.2 focused suite passed 43/43 after stale assertions were refreshed. | The two historical theme failures still have no recorded test IDs/output to map. Current runs did not reproduce a theme defect. Narrow header overflow was corrected in source and verified at seven widths; not deployed. |
| LAN access and authentication | In 5J.3 auth/LAN were enabled and passwordless LAN disabled; unauthenticated `/home` redirected (302), status API returned 401, invalid Host returned 403, and private backends were refused. In 5J.3A the owner confirmed authenticated Mac Chrome Education loads after one managed restart. In 5J.4B unauthenticated `/home` returned 302, a protected API GET returned 401, and a disposable cross-origin PUT was rejected with 403 before mutation; administrator settings hash stayed unchanged. All file-store session records were revoked through Adonis `SessionCollection.destroy` after owner authorization; none remained. No secret/password rotation or Kolibri account change occurred. | Same-origin invalid-CSRF-token mutation and authenticated access after deployment were not retested. LAN disable/re-enable remains untested because it requires two saved-setting changes and service restarts; obtain separate approval for those exact production changes. Automatic Kolibri LAN listener recovery after network changes is deferred to 7C. |
| Offline operation | On the live Moto, Wi-Fi and data were off, cellular had no service, Android reported no default network, and cache-disabled Chrome rendered twelve local app routes. Maps canvas and local Education iframe loaded. Radios were restored; production LAN health returned HTTP 200. Prior Translation and local-gameplay evidence was reused. | Actual AI inference, Kiwix article, Android Kolibri learner content, Books reader, Retro game launch and Easy Setup catalog fallback were not exercised in this pass. True WAN-isolated LAN remains blocked. |
| Storage management | 5J.3 registry reported 13 authorized roots; internal shared aliases were deduplicated into one 106.7 GiB volume (32.9 GiB free), and microSD `FF72-BBDE` was 461.2 GiB (52.5 GiB free), both available/writable. Existing assignments were read and preserved; focused tests passed 51/51. | No production file operation or assignment change was performed; physical microSD removal/reconnection remains for 7D. External Notes behavior remains fixture-verified, not physically exercised. |
| Application lifecycle | Source revision `a35452f499538117374483e21d0d40764a9324a6` is active through the stable source alias; previous `f5137e5` and `d29d3cb` sources remain retained. Managed Redis, web and worker report running; health and SQLite integrity passed after deployment. Production environment file remained unchanged and no migrations ran. | The fresh-runtime-only installer is not an update mechanism for this source-based production layout. A release switch/restore rehearsal has not been performed. |
| Android production distribution | **6A.1 conditional PASS.** On the Moto, package `a35452f` (58,230 regular files; 58,229 embedded checksums; Android ARM64 / Node 24.23.0 / ABI 137) installed in a new isolated Termux runtime. Checksum, migrations/seed, SQLite, native dependencies, managed services, health, 19 local CSS/JS assets, Command Center, Settings and File Manager rendering passed. Allocated runtime measured 711.01 MiB; installation took 51.217 s, and a managed restart took 23 s. See [6A.1 report](MILESTONE_6A1_CLEAN_INSTALLATION_ACCEPTANCE.md). | Production remains source-based at `a35452f499538117374483e21d0d40764a9324a6` and returned HTTP 200 throughout. The isolated instance initially inherited Termux shared-storage discovery; its own HOME was isolated before continued checks, after which no removable roots were exposed. The isolated processes are stopped. Offline install/start was not tested because isolating WAN without disrupting production LAN was unavailable. Prebuilt upgrade/recovery is not implemented. |
| 6A.3 / 6A.3A Optional services and Easy Setup | **CONDITIONAL PASS in isolated Termux.** The five profile definitions and editable Essential flow were checked; confirmation submitted an actual five-archive Computing & Technology tier. Five ZIMs completed and FreeCodeCamp opened/read through Kiwix. Follow-up Android Chrome verification confirmed CyberChef 11.7.0 initializes, serves local assets, and completes Base64 encode/decode, SHA-256, and JSON formatting. The earlier “Decompressing malware…” state was not reproducible; exact cause remains unknown. | Fresh provisioning of maps, Translation packs, EmulatorJS/ROMs, AI models, and Kolibri was not exercised; there was no small map/ROM fixture or configured translation destination. Optional-service interruption/failure and true-offline coverage remain incomplete. `IconCpu` is fixed in source and future package inputs but awaits production deployment. Production remained unchanged. See [6A.3 report](MILESTONE_6A3_OPTIONAL_SERVICE_PROVISIONING.md) and [6A.3A follow-up](MILESTONE_6A3A_PROVISIONING_REMEDIATION.md). |
| Production deployment and recovery | 5J.4B deployed source revision `a35452f499538117374483e21d0d40764a9324a6` using the supported source procedure. Health and SQLite checks passed; production runtime/configuration and user content were preserved. Prior `f5137e5` and `d29d3cb` sources remain retained. | Recovery artifacts remain available, but a release switch/restore rehearsal has not been performed. |
| 5J.4A / 5J.4A.1 / 5J.4B consolidated closeout | 5J.4A prepared the source and Android package. 5J.4A.1 documented the Chif 5 Downloads defect and session-security requirement. 5J.4B deployed the source release and revoked existing OFFGRID file-store sessions. Post-deployment health, SQLite, managed processes, protected-route denial, cross-origin mutation rejection, gateway auth boundary and private backend binding passed in the stated scope. | Chif 5 Downloads is user-accepted as deferred and remains unresolved. Same-origin CSRF-token rejection, LAN disable/re-enable and post-revocation authenticated Android lesson playback remain unverified. Consolidated acceptance is conditional/partial, not complete. See [5J.4B report](MILESTONE_5J4B_FINAL_FUNCTIONAL_ACCEPTANCE.md). |

## Verification classes

- **Automated:** Node 24 typecheck/build; 57 focused tests; 47 isolated
  production-harness tests; five Android archive safety tests. The 5J.2 header
  correction is included in the prepared `a35452f` archive but not production.
- **Physical Android:** 5J.3 verified live source release/runtime, auth and LAN
  settings, production health, SQLite integrity, cache-disabled local page
  routes with radios off, local Maps canvas, Education iframe, and storage
  registry/capacity. In 5J.3A, one user-approved managed Kolibri restart
  restored gateway listeners to the Wi-Fi address; version, patch marker,
  database integrity, health and loopback backend bindings passed. The radio
  settings and temporary forwards were restored/removed. An isolated package
  runtime passed startup/migration, health, SQLite, local asset delivery and
  UI rendering. Production remains on its original release. In 5J.4A, the
  live Android Education route reached OFFGRID login; no credentials were
  entered, so learner playback could not be tested.
- **Desktop browser:** headless Mac Chrome rendered the isolated Android login
  page at all requested widths and themes. The production login route returned
  HTTP 200 over LAN. Login and Plex are owner-accepted; no further testing is
  requested for those features.
- **iPhone:** no physical iPhone check. No automated iOS Safari harness was
  connected to the application; desktop checks do not count as iPhone pass.
- **Offline:** the live production app served twelve sampled first-party routes
  with Chrome cache disabled while Android had no active network. Several
  service-specific flows remain open; see [5J.3 report](MILESTONE_5J3_OFFLINE_LAN_SECURITY_STORAGE_ACCEPTANCE.md).
- **Security:** unauthenticated LAN, invalid Host, private-backend exposure,
  and unauthenticated Kolibri gateway checks passed. The owner confirmed the
  authenticated Education page loads over LAN. The two-hour OFFGRID session
  store age is documented, but token-specific invalidation of the exposed
  session was not independently verified. The owner confirmed logout/login
  for the Kolibri session. No credential values were inspected. CSRF mutation,
  passwordless LAN and LAN disable/re-enable remain open.
- **Storage:** live assignments, volume capacity and availability were
  verified without changing them; focused automated boundary and registry
  tests passed. Production file operations were not performed.

5J.4B is conditional/partial, not full consolidated acceptance. True WAN-isolated LAN is
deferred because no isolated WLAN and second client are available. Automatic
Kolibri listener recovery after a network change is deferred to 7C. Remaining
physical playback and security checks remain open; page rendering
and HTTP authorization results do not substitute for content-playback
acceptance.

Deliberately deferred enhancements are not release defects. The pending checks
above are acceptance gaps and must remain labeled as such until actually run.

The Android candidate archive is validated for a fresh isolated install but
does not update the existing source-based production layout. 5J.4B deployed
the source release; Chif 5 Downloads remains an explicitly accepted deferral,
while the outstanding security and physical checks remain acceptance gaps.
See the [5J.4B report](MILESTONE_5J4B_FINAL_FUNCTIONAL_ACCEPTANCE.md) and
[5J.4A preparation report](MILESTONE_5J4A_FINAL_ACCEPTANCE_PREPARATION.md).
