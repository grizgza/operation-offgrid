# Milestone 5I.4 — Native Notes Android Deployment and Verification

**Status:** Deployed and targeted physical verification complete on the Moto G Power (2026), Android 16 / ARM64.

**Baseline:** `modernize-termux` at `49e196a`.

## Deployment

The production source and prebuilt local assets were deployed to a new source checkout and run with the existing Termux Node and dependency tree. Android lockfiles did not match the Mac lockfile, so no dependency installation or package upgrade was performed. The existing runtime profile remained `/data/data/com.termux/files/home/nomad-m2b`; its configured `NOMAD_ENV_FILE`, database, credentials, storage assignments and installed content were preserved. The additive Notes migration ran against the existing SQLite database. Notes is part of the existing web application and did not add a persistent process.

The deployed Notes route, CSS and health endpoint returned HTTP 200. Android Chrome displayed the Notes list, editor, local storage status, tags and Markdown WYSIWYG controls. Touch editing opened the Android keyboard and persisted text. Heading, bold and task-list formatting were saved. A narrow-screen checklist adjustment keeps the checkbox inside the editor gutter; the checkbox remained visible and toggled correctly by touch. The Notes API and search index both reported zero task-created entries after cleanup.

## Verification results

| Check | Result |
| --- | --- |
| Android production deployment | Passed using the established foreground Termux update workflow; reused installed dependencies. |
| Android Notes page and local assets | Passed: `/notes` and Notes CSS returned HTTP 200; deployed mobile checklist CSS marker was present. |
| Physical Android editing | Passed: touch focus, virtual keyboard, text entry, heading, bold, checklist insertion and checkbox toggle. |
| Mac Chrome against the Android service | Passed through a temporary USB ADB port forward: integrated Notes page, search/tag state, editor and persisted Android-created edits were visible. This was USB-forwarded access, not LAN. |
| Fresh-context offline operation | Passed in Chrome Incognito on the phone. Wi-Fi was disabled and cellular service reported out of service (`mDataConnectionState=-1`). A fresh localhost Notes URL rendered the app shell and Notes library while Chrome showed “No internet connection.” |
| Portrait and landscape | Passed: Android portrait touch layout and temporary landscape layout were inspected. The shared header separated Back to Home from the Command Center title; landscape content remained within the display. Auto-rotation was restored to enabled, user rotation to 0. |
| Restart persistence | Passed across the deployed lifecycle stop/start used to apply the final asset update: both Notes created before the restart remained visible afterward with their saved title, tags and content. |
| Service lifecycle | Passed: the existing Termux core reported Redis, web and worker as running/managed. The Android TCP table showed one listener on port 8080. |
| Health and database | Passed: HTTP health 200; SQLite `integrity_check=ok`; `foreign_key_check` returned 0 rows; final `native_notes` and `native_notes_fts` counts were 0 after removing the two task-created notes. |
| Existing profile/content | Preserved: no changes to runtime profile, credentials, existing content or category storage assignments. |
| Cleanup | Passed: task-created Notes were removed through the CSRF-protected Notes API; task-only Downloads files and Mac temporary build/test directories were removed; temporary ADB forwards were removed. |

The Mac Chrome session reached the phone through USB forwarding. A direct Mac-to-phone LAN browser connection was not confirmed in this pass; the Mac had an active Windscribe VPN and the earlier direct connection attempt did not reach the phone. No VPN, router or LAN settings were changed. The phone’s Wi-Fi and mobile-data settings were restored to enabled (`1`), auto-rotation to enabled (`1`), and user rotation to `0`.

## Fixes completed during verification

- A title-only save to an empty note could send `null` content from MDXEditor and fail validation. The service now preserves the existing body when content is omitted or `null`, while an explicit empty string still clears it. A regression assertion covers this case.
- Lexical rewrote the custom `nomad-note:` scheme to `about:blank`, breaking internal note links. The editor now stores links as `https://nomad-note.invalid/<UUID>` and handles that reserved host internally, preserving stable-ID links without making a network request.
- The shared AppLayout header placed Back to Home over the Command Center title on narrow screens. The link now occupies a separate responsive header area.
- MDXEditor’s checklist marker could extend outside the narrow editor content gutter. The mobile Notes stylesheet now constrains task-list margins and touch-target dimensions.

## Automated checks

After the final source changes:

- `npm run build` — passed.
- `npm run typecheck` — passed.
- Focused Japa selection `native_notes.spec.ts` and `service_card_order_and_plex.spec.ts` — passed, 9/9.
- `git diff --check` — passed.

The build reports the existing large lazy Notes route chunk; all assets remain local. Notes stays lazy-loaded, and there is no CDN dependency.

## Remaining limits

True Mac-to-Moto LAN browser verification remains unconfirmed due to the active VPN/routing condition; Mac Chrome was verified against the actual Android service over USB forwarding. Router WAN isolation and a full device reboot were not part of this milestone. Broader application smoke checks remain assigned to the project's final service verification milestone.

The integrated Notes implementation and the narrow-screen fixes are available for user testing. No later milestone was started.
