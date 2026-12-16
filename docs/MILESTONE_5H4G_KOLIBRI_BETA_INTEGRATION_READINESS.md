# Milestone 5H.4G — Kolibri Beta Integration and Upgrade Readiness

**Assessment date:** 2026-12-16
**Baseline commit:** `5c6e2b4`
**Production OFFGRID:** `a92ceb4` (unchanged)
**Production Kolibri:** 0.19.5 (unchanged)
**Candidate:** official Kolibri 0.20.0-beta1, isolated disposable Termux installation
**Device:** Moto G Power (2026), Android 16, Termux Python 3.14.10

## Decision

Keep production on Kolibri 0.19.5. Beta1 passed a much broader integration, offline-content, migration and snapshot-rollback rehearsal than the 5H.4F assessment. However, this is a prerelease and the assessment harness is not the production OFFGRID authentication gateway or service lifecycle. Authenticated LAN, production CSRF/session integration, LAN disable/re-enable and OFFGRID browser-driven restart were not verified. Those gaps prevent recommending production adoption under the acceptance criteria.

No beta files, accounts, database, content, or runtime settings were put into production. No application code or production configuration was changed, and no beta deployment was performed.

## Disposable setup and integration results

The existing three-origin assessment harness was reused. Its parent preview, Kolibri application, and ZIP-content gateway ran at separate origins on ports 18770, 18771 and 18772. The beta Kolibri process itself was bound to loopback; the assessment gateway was reachable from the Moto and Mac over LAN only under the explicitly confirmed passwordless-LAN test policy. The harness is explicitly not an authentication gateway and refuses LAN operation when authentication is enabled.

| Area | Result | Evidence and scope |
| --- | --- | --- |
| OFFGRID Education Platform template | **Pass in disposable preview.** | Education Platform header, Settings link and workspace control rendered around the embedded Kolibri application on Android Chrome and Mac Chrome. |
| Embedded app and application gateway | **Pass.** | Beta1 loaded through the `/kolibri/` prefixed route. Catalog, sign-in, library navigation and lesson routes loaded from the separate app origin. LAN access used the harness, not the production gateway. |
| ZIP-content gateway and route isolation | **Pass for representative requests.** | Separate ZIP origin served local media/content. The three origins remained distinct; parent-to-frame DOM/storage access and child-to-parent DOM access were rejected by browser same-origin policy. The parent accepted only allowlisted theme messages from the configured parent origin and exact `postMessage` source. |
| Checksum-addressed storage | **Pass for the exercised offline resources.** | Beta1 fetched its local checksum-addressed video and exercise resources through the isolated content origin. No production route or allowlist was changed. |
| Fullscreen workspace | **Pass in preview.** | The CSS viewport workspace toggle entered and exited without replacing the iframe; the current beta page remained loaded. This was the preview's simulated fullscreen control, not a native fullscreen test. |
| Theme | **Pass for core learner views.** | The existing theme prototype loaded in the beta venv. Mac Chrome switched dark to light and back; the frame reported the corresponding OFFGRID theme and computed background. Android and Mac rendered the exercise and video controls. Navigation and library routes rendered, but the beta login, Explore Libraries, every channel/folder state and all activity controls were not audited in both themes. No comprehensive visual redesign was attempted. |
| Beta restart and health | **Pass for manually managed disposable service.** | The assessment script stopped and restarted beta1; `/kolibri/api/public/info/` returned HTTP 200, Django `manage check` reported no issues (one silenced check), and the browser recovered after a new beta sign-in. |

After restarting beta, a fresh sign-in was required. The browser restored the learner's page only after signing in again; this is expected for a service restart and was not a test of N.O.M.A.D.'s browser-driven restart control. The native N.O.M.A.D. process manager, its health aggregation, and the OFFGRID Restart action were not invoked against beta1. Those production lifecycle paths remain unverified.

## Security compatibility

These checks were run against the disposable gateway and beta origins only. No OFFGRID auth policy or CSP was weakened.

| Control | Result | Qualification |
| --- | --- | --- |
| Passwordless LAN policy | **Pass, explicitly enabled for the test harness.** | The harness served LAN only when the test access configuration explicitly confirmed passwordless LAN access. This does not verify the production gateway's authentication flow. |
| Authenticated LAN | **Not tested; harness fails closed.** | Per the assessment harness design, it refuses LAN when authentication is enabled. No real learner/admin credentials were entered into the harness. |
| Unauthorized gateway access | **Pass for harness routes.** | A protected fixture route returned 403 without the test fixture cookie and 200 with the one test-only fixture cookie. This is not proof of production session authorization. |
| Cookie safeguards | **Pass at the harness boundary.** | Forwarded cookie names were allowlisted, paths scoped to `/kolibri/`, and authorization headers were not forwarded. Cookie values were not recorded. Cookie collisions with the full production auth stack remain unverified. |
| Host and Origin checks | **Pass at the harness boundary.** | Invalid Host requests returned 403; a cross-origin POST returned 403. Production OFFGRID CSRF tokens and authenticated write flows were not exercised. |
| OFFGRID credential isolation | **Pass for browser origin isolation.** | Parent/frame direct DOM and local-storage access failed under the same-origin policy. No OFFGRID credentials were provided to Kolibri. |
| Interactive-content isolation | **Architecture retained.** | The app and ZIP content remained on separate origins. The exercise worked from the separate content origin. No adversarial HTML5 package or exploit fixture was run. |
| LAN disable/re-enable | **Not tested.** | This would require changing live network policy. The primary network configuration was left unchanged. |

The POC gateway applies its own restrictive `frame-ancestors` response policy to the known parent and beta app origins and keeps the parent page's frame source restricted to the beta app. These checks establish feasibility of the three-origin arrangement, not production security acceptance.

## Offline public educational content

The test used a small public sample, not a whole channel. The video and interactive exercise were downloaded to the isolated microSD content assignment and loaded in Android Chrome with Wi-Fi and mobile data disabled, no active default network, and Chrome cache disabled.

| Resource | Result |
| --- | --- |
| `Atomic Interactions - Chapter 2` public video | **Pass offline.** Played from the SD-backed local resource. Browser media reported `readyState=4`, no media error, and a 38.8702-second duration. The source file was 868,636 bytes. A cache-disabled reload also played it. |
| `Warm and Cold Fronts - Practice` interactive exercise | **Pass offline.** The exercise rendered with radios/cache disabled. Android accepted learner responses and displayed feedback (`Great! Keep going`); a later response displayed `Try again`. Mac Chrome also submitted an answer and displayed `Correct!` before service restart. |
| Learner progress after restart | **Pass in persisted records; post-restart browser session requires sign-in.** | Before and after beta restart, SQLite integrity was `ok`; the exercise had 3 attempt-log rows and 5 content-session-log rows, with 301 content-node rows. The migration rehearsal separately compared and preserved exact attempt/session rows across migration and rollback. |

This extends the earlier GDL book test with one downloaded video and one interactive exercise. It does not establish offline support for PhET, arbitrary HTML5 packages, or whole-channel downloads. No cold-cache external request was required for the tested resources.

## Migration and rollback rehearsal

The rehearsal source was a separate Kolibri 0.19.5 install using the installed production 0.19.5 executable but a separate `KOLIBRI_HOME`, configuration, database, ports and copied sample content. It contained disposable administrator and learner accounts, channel/content metadata, downloaded sample resources on an isolated SD directory, a storage assignment and learner activity. No production database or content path was opened for writing.

1. Stopped the disposable 0.19.5 instance and created a consistent snapshot of its database/configuration and matching SD content.
2. Cloned that source into a separate migration target and ran beta1 `manage migrate --noinput`.
3. Beta1 migration exited 0. The beta plugin upgrade ran; Django reported no migrations pending afterward. `manage check` found no issues (one silenced check).
4. The administrator and learner accounts, their identifiers, four imported content nodes, one attempt and one session remained. The learner's attempt/question response and progress value were preserved. All six SQLite databases passed `PRAGMA integrity_check` with `ok`.
5. Restored the pre-upgrade snapshot into a separate rollback target, restored the matching content directory, and started it with the preserved 0.19.5 environment. Kolibri 0.19.5 returned HTTP 302 to its setup/login route, `manage check` passed, both test users, four nodes, one attempt and one session were present, and SQLite integrity was `ok`.

This verifies a **snapshot restore rollback**, not an in-place downgrade. The earlier 5H.4F result remains applicable: a 0.19.5 runtime cannot safely use a beta-migrated content database because the beta schema has `content_localfile.file_size_bigint` where 0.19.5 expects `file_size`. Replacing the executable alone is not a rollback.

### Required production procedure if a later stable upgrade is approved

- Preserve the complete current 0.19.5 application environment and configuration.
- Stop Kolibri before taking a consistent SQLite backup; include all relevant database files, WAL/SHM state as appropriate, and the exact assigned content and metadata trees.
- Record and preserve internal/SD assignments, ownership/access settings, account and gateway configuration.
- Verify checksums and SQLite integrity of the snapshot before upgrading.
- Migrate only a disposable copy first, then confirm users, content availability and learner progress.
- For rollback, stop the upgraded service, restore the original application, configuration, database and matching content snapshot as one set, then validate health and integrity. Never point 0.19.5 at the beta-migrated database.

## Storage footprint and capacity

| Measurement | Kolibri 0.19.5 | Kolibri 0.20.0-beta1 | Notes |
| --- | ---: | ---: | --- |
| Release wheel | 103,738,893 bytes (historical report) | 63,252,498 bytes / about 60.3 MiB | Beta SHA-256: `d11b0839a882be02c69529d774493d190d1f406e821c3357ca6ca9bb2792bb9c`. |
| Installed venv | 374,777 KiB (this rehearsal's isolated venv) | 214,005 KiB (this rehearsal; includes the OFFGRID theme wheel) | About 42.9% smaller in this non-controlled comparison. The 5H.4F beta venv was 175,266 KiB without the theme; environments are not directly comparable. |
| Dependencies exclusive to Kolibri | Not isolated | Not isolated | No reliable package-by-package footprint subtraction was made. |
| First start / idle memory | Prior 0.19.5 observation: 3.69 s / about 109 MiB RSS | Prior 5H.4F observation: about 15 s / 114–167 MiB RSS | Historical, non-controlled measurements; not repeated as part of 5H.4G. |
| Production data paths at measurement | Kolibri home 10,018 KiB; configured content path 128 KiB | — | Read-only measurement from the running production 0.19.5 process environment. It is not a measurement of beta data or a guarantee about future downloaded content. |
| Disposable offline fixture content | — | About 7.8 MiB on SD | Small public sample used for the beta exercise/video rehearsal; not a whole channel. |
| Available storage | Internal `/data`: about 58 GiB free; removable exFAT SD: about 53 GiB free | Same device at assessment time | Capacity is time-dependent. |

The exact production data-path measurement totals about 9.9 MiB, but safe rollback needs a consistent full snapshot of every assigned database, content and configuration location. A rough minimum additional internal-space plan that retains the old venv, stages beta1 and its wheel, and holds a backup of the measured current data is approximately **645 MiB** (374,777 KiB old venv + 214,005 KiB beta venv + 60.3 MiB wheel + about 9.9 MiB measured home/content). Add extraction, migration working space and a substantial operational buffer; no peak temporary-upgrade measurement was taken. Any future downloaded content increases the matching backup requirement and should normally remain on the configured SD volume. The beta and rollback rehearsal did not silently change storage assignments.

## Required production integration changes

No beta-specific template, prefix, static-asset, or separate ZIP-origin incompatibility was found in the disposable preview, and the existing three-origin architecture remained viable. That does **not** establish that zero production changes are required: the real process manager, OFFGRID auth/session middleware, CSRF integration and browser-driven restart were intentionally not used. Do not copy the assessment gateway into production. Before considering a later stable Kolibri update, repeat the focused checks using the real OFFGRID service lifecycle and authorization boundary; make only the small, evidence-backed changes those tests require.

## Production status, cleanup and limitations

- Production OFFGRID revision `a92ceb4` and Kolibri 0.19.5 were preserved. The production process remained running on loopback; production health/database settings were not modified during this assessment.
- Device radios remained restored: airplane mode off, Wi-Fi enabled and mobile data enabled. No network profile or router settings were changed.
- The isolated beta and gateways were stopped; their temporary listeners and the assessment ADB forward were removed. Marker-checked disposable internal and microSD roots and task-prefixed artifacts were removed. Production content, accounts, progress and storage assignments were not touched.
- Focused assessment gateway tests passed **2/2** (explicit passwordless-LAN policy and strict Host allowlist). Beta HTTP health returned 200; migration and rollback checks passed; all relevant SQLite integrity checks returned `ok`.
- Remaining limits: authenticated LAN and actual production gateway/CSRF flows; N.O.M.A.D.-initiated restart; LAN disable/re-enable; broad content formats and PhET; hostile HTML5 content; physical SD eject/reinsert; and controlled performance/peak-upgrade measurements.
- `PUBLIC_DOMAIN_EBOOKS_REPORT.md` was preserved unchanged.

**Recommendation:** do not adopt beta1. Keep the deployed stable release and revisit only with a stable Kolibri release plus focused verification of the untested production authentication and lifecycle boundaries.
