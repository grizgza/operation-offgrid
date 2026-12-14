# RB.6 — Operation OFFGRID Physical Deployment and Integrated Verification

**Status: deployed; physical acceptance remains in progress.** Updated December 14, 2026.

## Deployment

The RB.5 baseline `9fdab0d` was deployed to the Moto G Power (2026) using the existing Termux profile and rollback-safe core scripts. A focused Copyparty mobile layout correction was then committed and deployed as `d307af0`; **`d307af0` is the revision currently running**. The first deployment retained the prior source tree, and the second deployment retained `9fdab0d` as its rollback target. Both health gates passed.

The predeployment process was running from `nomad-src-5i4-49e196a`; the inventory could not resolve that folder to a Git commit (`GIT_REVISION=unavailable`). The device is Android 16/API 36, Termux F-Droid 0.118.3, ARM64, Node v24.23.0, npm 12.2.3 and Python 3.14.10. The existing runtime remains `~/nomad-m2b`.

The older Android dependency tree was incomplete: it lacked the pinned `@mdxeditor/editor` 4.3.4 package and related packages. For the initial RB.5 release, the isolated source deployment reconciled dependencies against the committed lockfile, verified the editor and native `better-sqlite3`, and completed the Android compiler preflight. The later CSS-only correction reused the now-compatible dependency tree without reinstalling packages. No Termux/system package upgrades were made. The normal build emitted the existing unresolved topographic-asset notices and large-chunk advisory; it completed successfully.

## Health, data and settings preservation

Final checks on `d307af0` returned HTTP 200 from `/api/health`, SQLite `integrity_check=ok`, and zero foreign-key violations. Managed Redis, web and worker services reported running. Process inspection found one Kiwix server, one Redis server, the web and worker Node processes, and one Copyparty Python process; no duplicate core services were observed.

The database retained 552 Retro Gaming library entries, six translation packs and one existing note. The initial postflight also observed seven registered services, one custom card, 14 dashboard ordering records, six chat sessions/23 messages, one ZIM archive and six PMTiles archives. The storage assignment file kept SHA-256 `fa3241392f8a84b00306b15bdd34cd4a1ec3fcbea8d19284c227294c5356d0a5` before and after the CSS-only redeployment. Internal and removable-storage assignments were not changed. No ROM, artwork, ZIM, map, model, document, note or credential was moved or deleted.

The existing Access page showed LAN enabled and authentication disabled, matching the saved configuration. The device remained out of airplane mode. Wi-Fi and mobile data were temporarily disabled for the localhost check and re-enabled afterward; the final device rejoined Wi-Fi and LAN health returned HTTP 200. The active address was `192.168.50.54:8080`. No router or VPN settings were changed.

## Integrated visual checks

The actual Android Chrome Command Center showed the supplied local OFFGRID logo, Command Center heading, “Always Operational.” tagline, 14 shortcuts, status cards and the saved light appearance. A fresh `127.0.0.1` URL loaded the Command Center and local branding while radios were disabled; a separate fresh LAN URL loaded it again after connectivity was restored. Screenshots are included below.

Mac Chrome over LAN loaded the live Command Center and the inspected Settings, Retro Gaming, Documents, Notes, Translator, Maps, CyberChef and Kiwix settings routes. The dashboard was checked at 360, 390, 768, 1024, 1440 and 1920 CSS-pixel widths without horizontal overflow. A 390px route sweep found one third-party exception: Copyparty's uploader had a 57px document overflow. The cause was confirmed in the installed Copyparty 1.20.29 assets: `#u2conf` was fixed at 30em and `#u2cards` imposed a 24em minimum with no wrapping. Commit `d307af0` constrains those controls in its mobile media query, wraps the status tabs and keeps any remaining overflow in the uploader region instead of hiding it at page level. The updated uploader was opened on the physical phone; its upload button, tabs, listing and navigation fit the screen in the captured view. (The 390px Mac DOM-width measurement was not repeated after this fix.)

The saved appearance remained light. Dark/light switching and persistence after a browser restart were not physically re-tested in RB.6. The logo and page assets visibly loaded from the local service during the radio-off test; request-by-request external-resource auditing was not performed.

## Targeted service checks and limits

| Interface | Observed result |
|---|---|
| Command Center and navigation | Live Android localhost and LAN pages rendered with local OFFGRID branding; Mac Chrome page and responsive dashboard checks passed. |
| File Sharing / Copyparty | Service reported operational; protected gateway rendered its file listing and actual Android upload panel. The mobile overflow correction is deployed. No disposable file was uploaded or downloaded in RB.6. |
| Information Library / Kiwix | Dashboard reported operational and one ZIM archive was present; the Kiwix process was running. Archive reading, article navigation and search were not exercised in this pass. |
| Retro Gaming | Library route rendered in the Mac route sweep; 552 records remained. A game was not launched during RB.6; prior accepted gameplay remains separate evidence. |
| Books & Documents | Route rendered in the Mac sweep; the document database contained zero registered documents, so PDF/EPUB reader interactions were not available to verify. |
| Notes | Route rendered; the one existing note was preserved. No disposable note was created or edited. |
| Translation | Interface route rendered and six installed packs remained present. No translation request was made in RB.6. |
| AI Assistant | Dashboard accurately showed the service as stopped. No inference service was started and no response was generated. |
| Offline Maps | Route rendered and six PMTiles archives remained present. Map rendering and interaction were not exercised in this pass. |
| CyberChef | Route rendered in the Mac sweep; a recipe operation was not run in RB.6. |
| Service Cards, About/Legal and documentation | Main settings routes were available; no changes were made to order, settings or content. |
| Browser-initiated restart | Not run in RB.6; the Termux deployment workflow rebuilt/restarted services and passed its health gate. |

The Android screenshot of the live Command Center confirms the service-card state; it visibly marks AI Assistant as stopped rather than presenting the offline installation as unhealthy. The physical iPhone is unavailable, so iPhone Safari/Chrome and Home Screen acceptance remain pending. The required manual checklist is: header and mobile navigation; both themes; Copyparty listing/upload controls; Notes toolbar; PDF/EPUB readers; Retro Gaming simulated fullscreen and first-launch Tap to Play; blank controller taps; fullscreen exit and theme restoration. RB.6 does not establish true WAN-isolated LAN behavior.

This is a verified deployment with partial integrated acceptance, not a claim that every service interaction or theme/browser combination passed. RB.7 is **not ready to begin** until the remaining focused service interactions, dark-theme checks and review are completed.

## Physical Android screenshots

![Moto Android Chrome, fresh localhost Command Center while Wi-Fi and mobile data were disabled](screenshots/rb6-android-offline-command-center.png)

![Moto Android Chrome, Command Center over LAN after radios were restored](screenshots/rb6-android-lan-command-center.png)

![Moto Android Chrome, Copyparty upload interface after the mobile layout correction](screenshots/rb6-android-copyparty-upload.png)

## Build and focused verification

- macOS production build: passed.
- macOS typecheck: passed.
- Focused `rb4c_integrations.spec.ts`: 3/3 passed after the Copyparty fix. The test asserts the narrow uploader rules and guards against page-level `overflow-x:hidden`.
- Android compiler preflight, production build, database migration/seed, service startup and health gate: passed for both deployments.
- Final Android health: HTTP 200; SQLite integrity: `ok`; foreign-key violations: 0.
- Existing broad regression and application interaction checks remain deferred; they were not represented as completed here.

Temporary ADB forwards used during verification were removed. Wi-Fi/mobile data were restored and the phone's Chrome was returned to the live LAN Command Center. The retained rollback sources are `nomad-src-5i4-49e196a` and `nomad-src-rb6-9fdab0d`; the active source is `nomad-src-rb6-d307af0`.
