# OFFGRID Consolidated Acceptance Matrix

This matrix distinguishes earlier recorded evidence from checks completed while
preparing and deploying the 5J.1 acceptance release. A feature being listed as verified means
only that the cited scope passed; it does not imply a full end-to-end retest in
this release-preparation session.

| Area | Existing verified evidence | Outstanding acceptance |
|---|---|---|
| Command Center and navigation | Unified dashboard ordering, service cards, theme-aware branding, and local navigation are covered by 5A and focused dashboard tests. The `f5137e5` production deployment passed health and managed-service checks. | Full Android Chrome and Mac Chrome route/interaction review and persisted card-order verification remain open. |
| Information Library | Kiwix native integration and same-origin access are documented in 5H.5C and prior Kiwix reports. Existing ZIM content must remain untouched. | Recheck catalog/search/article reading offline and over LAN in the final acceptance session. |
| Offline Maps | Local PMTiles integration and the Maps workspace have prior focused implementation and browser evidence. | Recheck assigned archives, offline rendering, and external-storage access on the target device. |
| AI Assistant | Optimized llama.cpp 1.2.0/KleidiAI deployment and warm Qwen3 response/lifecycle behavior passed the limited 4E.4 scope. | Deferred: Android offline inference, production Qwen2.5, embeddings, cancellation, remaining timing metrics, sustained/thermal behavior, and Qwen3.5-2B. No performance benchmarks were run for 5J.1. |
| Data Tools | Visual integration is recorded in 5L/5M. | Confirm file selection and offline tool behavior in consolidated acceptance. |
| Retro Gaming | NES/SNES/Genesis/GBA offline and Android controls passed 5C.2/5C.3; portrait/fullscreen work passed 5I.5. | iPhone browser acceptance remains pending. Special-character ROM filenames and narrow mobile edge cases need final confirmation. |
| Native File Manager | Unified storage navigation, removable storage access, browser upload/download, and targeted Android checks passed 5B.3/5B.4C. In the 5J.1 read-only preflight, all three configured internal-shared, Android-shared and removable `FF72-BBDE` locations were present and read/write. | Special-character filename handling remains a consolidated check. |
| Offline Translation | Six English/Spanish/French/German directions, pivot, swap/copy/clear, and cache-disabled offline Android use passed 5D.4. | Reconfirm storage assignment and offline behavior in the final release. |
| Books and Documents | Reader/storage picker and library reconciliation passed 5N/5N.1. Populated Books location was confirmed on Android internal shared storage in 5B.4C.6. | Scanned-PDF reading and removable-storage reassignment remain to be checked. Preserve the Books directory and reader state. |
| Notes | Native Notes editor, lists/headings/links and fullscreen work are documented in 5I.2–5I.5 with focused Android/Mac checks. | External-storage notes and simultaneous-edit conflict behavior remain pending. |
| Education Platform | Production Kolibri beta content rendering is documented in 5H.5/5H.5C; user acceptance confirmed My Juffrou and Listen/Watch/Practice/Create online, and Chif 5 playback from Library. | Android offline playback, Downloads-area Chif 5 playback, progress persistence, session invalidation, authenticated/unauthorized LAN, CSRF/host/origin checks, and LAN disable/re-enable remain pending. Do not treat a successful import or HTTP response as playback acceptance. |
| Custom apps and Plex | **User accepted.** Protected Plex `/identity` check, private-LAN target validation, and card ordering were previously verified. 5J.1 adds async auto-checking, a one-minute in-memory cache, deduplication, and forced manual refresh. The focused Command Center/Plex suite passed 9/9. The owner manually accepted this feature; see the [5J.1 report](MILESTONE_5J1_ACCEPTANCE_RELEASE_PREPARATION.md). | No 5J.1 Plex acceptance item remains. The live reachable/unreachable/timeout/offline-LAN browser scenarios were not separately tested; owner acceptance closes this UI item. |
| Easy Setup | **Implemented and deployed** in `f5137e5`. Five editable profiles, capability/status states, explicit review and storage estimates are implemented; focused tests passed 4/4, and typecheck/build passed. The isolated 5J.1 Android runtime served the page with HTTP 200. | No separate user acceptance. Physical production interaction, six-width visual review and actual production provisioning were not performed; carry these into 5J.2 if they are in scope. |
| Settings | Access, storage, service and appearance settings have prior route and implementation coverage. | Confirm saved theme, LAN/authentication and storage preferences after an approved deployment. |
| Branding and themes | Latest supplied transparent logos are deployed in `f5137e5`. RB.2 token/theme tests passed 3/3; RB.5 theme/identity tests passed 4/4. Login page was manually accepted by the project owner and headless Mac Chrome rendered both themes at 360, 390, 768, 1024, 1440 and 1920 px without horizontal overflow. Screenshots are in `docs/screenshots/5j1-login/`. | The two reported theme test failures have no matching test IDs or output in the recorded reports and are classified as unverified, not confirmed defects. No further login tests are requested; owner acceptance closes the login UI item. |
| LAN access and authentication | Read-only preflight confirmed production authentication and LAN access are enabled. After deployment, LAN login returned HTTP 200 with the expected heading; LAN health returned HTTP 200 and SQLite integrity passed. Existing session/CSRF/host controls remain in place. | Full security acceptance remains in the Education Platform and final access checklist. |
| Offline operation | Translation and several local services have prior offline acceptance evidence. The Android archive installed and started in a new disposable runtime with Wi-Fi and mobile data disabled; health, Command Center, File Manager, Easy Setup and local login assets returned HTTP 200, and SQLite integrity passed. Radios were restored and production LAN health returned HTTP 200. | Full application and content behavior offline remain pending consolidated acceptance. |
| Storage management | The Moto reports internal and removable storage mounted; the read-only preflight confirmed all three configured internal-shared, Android-shared and removable `FF72-BBDE` assignments present/read-write. | Content-specific storage behavior remains subject to the service checks in the matrix. |
| Application lifecycle | Source revision `f5137e5` is active through the existing stable source alias; the previous `d29d3cb` source remains retained. Managed Redis, web and worker report running; health and SQLite integrity passed after the managed restart. Production environment file remained unchanged and no migrations ran. The isolated package also passed startup online/offline. | The fresh-runtime-only installer is not an update mechanism for this source-based production layout. Broader application/service acceptance remains open. |
| Android production distribution | Android ARM64 archive at `accdde5` passed archive validation and isolated online/offline startup. This is a prototype; the production Moto remains source-based at `f5137e5`. | No production upgrade path: the prebuilt installer refuses existing production/source roots, and automated staged upgrade/rollback is not implemented. The archive predates `f5137e5`. |
| Production deployment and recovery | `f5137e5` is active, the prior `d29d3cb` source remains retained, the persistent environment file was unchanged, and no migrations or user-data changes occurred. Health and SQLite passed after the managed restart. | The previous source is retained but a recovery switch was not rehearsed for this deployment. Describe recovery readiness as retained, not restore-test verified. |

## Verification classes

- **Automated:** Node 24 typecheck/build; focused Plex/dashboard/theme and login
  asset tests; isolated production authentication and File Manager test; archive
  safety fixtures and archive validation.
- **Physical Android:** current Moto identity, Android version, mounted storage,
  available space, production health/database/access/storage status, the
  source-based `f5137e5` build and managed restart, and isolated online/offline
  archive startup were inspected. The Android
  acceptance archive and detailed preflight results are in the companion 5J.1
  report.
- **Desktop browser:** headless Mac Chrome rendered the isolated Android login
  page at all requested widths and themes. The production login route returned
  HTTP 200 over LAN. Login and Plex are owner-accepted; no further testing is
  requested for those features.
- **iPhone:** Retro Gaming/Safari checks remain user-device dependent.
- **Offline:** the isolated Android package started and served key routes while
  both device radios were disabled; full release/content offline acceptance
  remains pending.
- **Security:** focused route/auth checks are recorded; comprehensive LAN,
  session and Kolibri security acceptance remains pending.
- **Storage:** all configured volume assignments were present/read-write in the
  preflight; content-specific storage acceptance remains pending.

Deliberately deferred enhancements are not release defects. The pending checks
above are acceptance gaps and must remain labeled as such until actually run.
