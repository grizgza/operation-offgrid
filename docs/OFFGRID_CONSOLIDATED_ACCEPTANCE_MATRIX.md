# OFFGRID Consolidated Acceptance Matrix

This matrix distinguishes earlier recorded evidence from checks completed while
preparing the 5J.1 acceptance release. A feature being listed as verified means
only that the cited scope passed; it does not imply a full end-to-end retest in
this release-preparation session.

| Area | Existing verified evidence | Outstanding acceptance |
|---|---|---|
| Command Center and navigation | Unified dashboard ordering, service cards, theme-aware branding, and local navigation are covered by 5A and focused dashboard tests. Current Moto health and LAN Command Center availability were observed during this preparation. | Verify the release on Android Chrome and Mac Chrome after any approved deployment; confirm persisted card order and route behavior. |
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
| Custom apps and Plex | Protected Plex `/identity` check, private-LAN target validation, and card ordering were previously verified. 5J.1 adds async auto-checking, a one-minute in-memory cache, deduplication, and forced manual refresh. The focused Command Center/Plex suite passed 9/9; see the [5J.1 report](MILESTONE_5J1_ACCEPTANCE_RELEASE_PREPARATION.md). | Actual reachable/unreachable Plex browser presentation, timeout behavior against a live server, offline-LAN browser operation, and Plex-card light/dark visual review remain pending. |
| Easy Setup | Five editable profiles, capability/status states, explicit review and storage estimates are implemented; the focused Easy Setup tests pass. | Physical Android interaction, six-width visual review, and actual service provisioning are not acceptance claims for this release preparation. |
| Settings | Access, storage, service and appearance settings have prior route and implementation coverage. | Confirm saved theme, LAN/authentication and storage preferences after an approved deployment. |
| Branding and themes | Latest supplied transparent logos are in shared local asset paths; token contrast and theme-selection tests pass. The isolated login page passed authentication/asset tests and rendered in headless Mac Chrome at 360, 390, 768, 1024, 1440 and 1920 px in both themes, with no horizontal overflow. Screenshots are in `docs/screenshots/5j1-login/`. | Physical Android Chrome interaction, password-toggle interaction, and virtual-keyboard behavior remain pending. |
| LAN access and authentication | Read-only preflight confirmed production authentication and LAN access are enabled; LAN health returned HTTP 200. Production DB integrity passed. Existing session/CSRF/host controls remain in place. | Full security acceptance remains in the Education Platform and final access checklist. |
| Offline operation | Translation and several local services have prior offline acceptance evidence. The Android archive installed and started in a new disposable runtime with Wi-Fi and mobile data disabled; health, Command Center, File Manager, Easy Setup and local login assets returned HTTP 200, and SQLite integrity passed. Radios were restored and production LAN health returned HTTP 200. | Full application and content behavior offline remain pending consolidated acceptance. |
| Storage management | The Moto reports internal and removable storage mounted; the read-only preflight confirmed all three configured internal-shared, Android-shared and removable `FF72-BBDE` assignments present/read-write. | Content-specific storage behavior remains subject to the service checks in the matrix. |
| Application lifecycle | Production health returned HTTP 200 and SQLite integrity passed. The active web and worker processes use the `d29d3cb` source directory and the expected production data root. The isolated packaged runtime passed startup, migrations, seeding, managed service status and clean shutdown online and offline. | Do not use the fresh-runtime-only installer to update production: its active source/data layout does not use `current`/`releases`. No production restart was performed; user approval remains required for deployment. |

## Verification classes

- **Automated:** Node 24 typecheck/build; focused Plex/dashboard/theme and login
  asset tests; isolated production authentication and File Manager test; archive
  safety fixtures and archive validation.
- **Physical Android:** current Moto identity, Android version, mounted storage,
  available space, production health/database/access/storage status, and
  isolated online/offline archive startup were inspected. The Android
  acceptance archive and detailed preflight results are in the companion 5J.1
  report.
- **Desktop browser:** headless Mac Chrome rendered the isolated Android login
  page at all requested widths and themes. Browser checks for the live Plex
  status remain pending.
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
