# OFFGRID Consolidated Acceptance Matrix

This matrix distinguishes earlier recorded evidence from checks completed in
5J.1–5J.2. A feature being listed as verified means
only that the cited scope passed; it does not imply a full end-to-end retest in
this release-preparation session.

| Area | Existing verified evidence | Outstanding acceptance |
|---|---|---|
| Command Center and navigation | Unified dashboard ordering, service cards, theme-aware branding, and local navigation are covered by 5A and isolated application tests. The Moto `/api/health` returned HTTP 200 through a temporary ADB forward in 5J.2. | Full authenticated Android/Mac route review and persisted card-order verification remain open. A narrow shared-header overflow at 360/390px is fixed in source but not yet deployed. |
| Information Library | Kiwix native integration and same-origin access are documented in 5H.5C and prior Kiwix reports. Existing ZIM content remains untouched. | A small archive's Easy Setup provisioning, integrity, registration and local article workflow were not run in 5J.2. |
| Offline Maps | Local PMTiles integration and the Maps workspace have prior focused implementation and browser evidence. | Recheck assigned archives, offline rendering, and external-storage access on the target device. |
| AI Assistant | The isolated production API harness passed mock chat, stream, conversation persistence, cancellation and embedding checks; focused model-manager/template/stream tests passed. No performance benchmark was run. | Real Moto installed-model availability, production inference/chat, saved conversation, cancellation and embeddings remain unverified in 5J.2. Android offline, Qwen2.5, timing, sustained/thermal and Qwen3.5-2B remain deferred. |
| Data Tools | Visual integration is recorded in 5L/5M. | Confirm file selection and offline tool behavior in consolidated acceptance. |
| Retro Gaming | NES/SNES/Genesis/GBA offline and Android controls passed 5C.2/5C.3; portrait/fullscreen work passed 5I.5. Focused EmulatorJS/section tests passed in 5J.2. | iPhone first-launch, overlay, blank-area taps, simulated fullscreen and touch remain pending. No physical iPhone or connected iOS WebKit test harness was available. |
| Native File Manager | Unified storage navigation, removable storage access, browser upload/download, and targeted Android checks passed 5B.3/5B.4C. Focused 5J.2 disposable tests passed special-character listing/query encoding, download, rename and deletion; traversal/symlink guards passed. | Physical browser checks for special characters were not repeated; existing Android/storage evidence remains the device acceptance. |
| Offline Translation | Six English/Spanish/French/German directions, pivot, swap/copy/clear, and cache-disabled offline Android use passed 5D.4. | Reconfirm storage assignment and offline behavior in the final release. |
| Books and Documents | Reader/storage picker and library reconciliation passed 5N/5N.1. The scanned-PDF compatibility test rendered two image pages on Android in 5F.1; integrated text and image-heavy PDF reading passed 5F.4. Current PDF byte-range and local-worker tests passed. | A fresh scanned-PDF render through the integrated production reader was not performed in 5J.2. Preserve the Books directory and reader state. |
| Notes | Native Notes editor, lists/headings/links and fullscreen work are documented in 5I.2–5I.5. 5J.2 focused tests passed external-volume recovery, conflict detection, persistence and editor rules using disposable storage. | Physical browser interaction with the user's external Notes volume was not repeated. |
| Education Platform | Production Kolibri beta content rendering is documented in 5H.5/5H.5C; user acceptance confirmed My Juffrou and Listen/Watch/Practice/Create online, and Chif 5 playback from Library. | Chif 5 from Downloads remains a user-reported failure with unconfirmed cause. Android/offline playback, learner progress, prior session invalidation, authenticated/unauthorized LAN, CSRF/Host/Origin and LAN toggles remain open. Do not treat HTTP responses as playback acceptance. |
| Custom apps and Plex | **User accepted.** Protected Plex `/identity` check, private-LAN target validation, and card ordering were previously verified. 5J.1 adds async auto-checking, a one-minute in-memory cache, deduplication, and forced manual refresh. The focused Command Center/Plex suite passed 9/9. The owner manually accepted this feature; see the [5J.1 report](MILESTONE_5J1_ACCEPTANCE_RELEASE_PREPARATION.md). | No 5J.1 Plex acceptance item remains. The live reachable/unreachable/timeout/offline-LAN browser scenarios were not separately tested; owner acceptance closes this UI item. |
| Easy Setup | **Implemented and deployed** in `f5137e5`; five editable profiles and installed-service/status, storage and catalog review are in the deployed code. Profile/state/catalog-size tests pass 4/4; the isolated Android page returned HTTP 200. | Actual authenticated production provisioning, small disposable content download, storage/capacity failure and user confirmation were not tested. Keep acceptance open. |
| Settings | Access, storage, service and appearance settings have prior route and implementation coverage. | Confirm saved theme, LAN/authentication and storage preferences after an approved deployment. |
| Branding and themes | Latest supplied transparent logos are deployed in `f5137e5`; Plex and login are owner-accepted. Dedicated OFFGRID theme checks and Kolibri theme checks passed; the 5J.2 focused suite passed 43/43 after stale assertions were refreshed. | The two historical theme failures still have no recorded test IDs/output to map. Current runs did not reproduce a theme defect. Narrow header overflow was corrected in source and verified at seven widths; not deployed. |
| LAN access and authentication | 5J.1 preflight confirmed production authentication and LAN enabled; login/health returned HTTP 200 then. Focused isolated tests continue to cover session, CSRF and route protections. | 5J.2 did not rerun authenticated LAN controls; comprehensive security/offline access checks are reserved for 5J.3. |
| Offline operation | Translation and several local services have prior offline acceptance evidence. The Android archive installed and started in a new disposable runtime with Wi-Fi and mobile data disabled; health, Command Center, File Manager, Easy Setup and local login assets returned HTTP 200, and SQLite integrity passed. Radios were restored and production LAN health returned HTTP 200. | Full application and content behavior offline remain pending consolidated acceptance. |
| Storage management | The Moto reports internal and removable storage mounted; the read-only preflight confirmed all three configured internal-shared, Android-shared and removable `FF72-BBDE` assignments present/read-write. | Content-specific storage behavior remains subject to the service checks in the matrix. |
| Application lifecycle | Source revision `f5137e5` is active through the existing stable source alias; the previous `d29d3cb` source remains retained. Managed Redis, web and worker report running; health and SQLite integrity passed after the managed restart. Production environment file remained unchanged and no migrations ran. The isolated package also passed startup online/offline. | The fresh-runtime-only installer is not an update mechanism for this source-based production layout. Broader application/service acceptance remains open. |
| Android production distribution | Android ARM64 archive at `accdde5` passed archive validation and isolated online/offline startup. This is a prototype; the production Moto remains source-based at `f5137e5`. | No production upgrade path: the prebuilt installer refuses existing production/source roots, and automated staged upgrade/rollback is not implemented. The archive predates `f5137e5`. |
| Production deployment and recovery | `f5137e5` is active, the prior `d29d3cb` source remains retained, the persistent environment file was unchanged, and no migrations or user-data changes occurred. Health and SQLite passed after the managed restart. | The previous source is retained but a recovery switch was not rehearsed for this deployment. Describe recovery readiness as retained, not restore-test verified. |

## Verification classes

- **Automated:** Node 24 typecheck; focused 5J.2 unit and isolated production
  tests; 5J.1 build/login/Plex evidence remains recorded. The 5J.2 header
  correction was not built into a release.
- **Physical Android:** read-only 5J.2 check confirmed Android 16, Wi-Fi on,
  airplane mode off, the managed web/worker processes and HTTP 200 health via
  ADB forwarding. Production services were not restarted. The broader 5J.1
  preflight remains documented in its report.
- **Desktop browser:** headless Mac Chrome rendered the isolated Android login
  page at all requested widths and themes. The production login route returned
  HTTP 200 over LAN. Login and Plex are owner-accepted; no further testing is
  requested for those features.
- **iPhone:** no physical iPhone check. No automated iOS Safari harness was
  connected to the application; desktop checks do not count as iPhone pass.
- **Offline:** the isolated Android package started and served key routes while
  both device radios were disabled; full release/content offline acceptance
  remains pending.
- **Security:** focused route/auth checks are recorded; comprehensive LAN,
  session and Kolibri security acceptance remains pending.
- **Storage:** all configured volume assignments were present/read-write in the
  preflight; content-specific storage acceptance remains pending.

Deliberately deferred enhancements are not release defects. The pending checks
above are acceptance gaps and must remain labeled as such until actually run.
