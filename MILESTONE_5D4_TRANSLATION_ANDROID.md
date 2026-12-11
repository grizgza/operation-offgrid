# Milestone 5D.4 — Physical Android Deployment and Offline Translation Verification

**Status:** Complete on the physical Moto G Power (2026), December 11, 2026. Baseline: `6896dae` on `modernize-termux`.

## Deployment and preservation

The approved source was deployed into a new Termux source checkout using the existing lightweight workflow. Android-built `node_modules` were reused after the dependency manifests and lockfile matched; no package installation, package upgrade, or system upgrade was performed. The final responsive adjustment was rebuilt in the same checkout. `NOMAD_HOME=~/nomad-m2b`, the existing `NOMAD_ENV_FILE`, runtime profile, credentials, database, and other installed content were preserved. The existing listener returned `{"status":"ok"}` after each final build/start, and SQLite `integrity_check` returned `ok`.

The Offline Translator card is on the dashboard and appears in Settings → Service Cards' shared ordering list. No order was changed. A normal browser-initiated application restart after pack installation preserved the engine, all six packs, and the removable-SD storage assignment.

## Engine and language packs

Bergamot Translator **0.4.9** is installed and available. The integrated manager shows the verified 5.06 MiB engine, all six pinned language directions, each pack's size and revision, installed volume, total installed size, and remaining storage. All six directions are stored on the configured removable microSD location, exposed to Termux through `~/storage/external-1/NOMAD-Shared/Translation Models`; the card is mounted at `/storage/FF72-BBDE`. The UI reported **216.4 MiB installed** and **56,510.6 MiB free** after installation. Models are served from their configured location; no bulk copy into internal application storage was made.

Pack installation and management ran through the integrated N.O.M.A.D. manager in Mac Chrome over LAN to the Android service. Download progress was observed. During a Spanish → English pack transfer, progress reached 98%; the browser cancelled it, the manager reported a resumable/paused operation, and retry completed successfully. The verified pack was then listed as installed on the SD card. The other five directions were installed from the same manager. On Android Chrome, the manager subsequently rediscovered all six directions and the SD assignment after application restart.

| Direction | Android offline result |
| --- | --- |
| English → Spanish | Passed: “The book is on the table.” → “El libro está sobre la mesa.” |
| Spanish → English | Passed: “El libro está sobre la mesa.” → “The book is on the table.” |
| English → French | Passed: “The book is on the table.” → “Le livre est sur la table.” |
| French → English | Passed: “Le livre est sur la table.” → “The book is on the table.” |
| English → German | Passed: “The book is on the table.” → “Das Buch liegt auf dem Tisch.” |
| German → English | Passed: “Das Buch liegt auf dem Tisch.” → “The book is on the table.” |
| French → German via English | Passed: “Bonjour, le livre est sur la table.” → “Hallo, das Buch liegt auf dem Tisch.” The UI disclosed the English pivot. |

The additional representative offline test translated “Good morning.” to “Buenos días.” Model-loading and translation progress states were observed. A 3,120-character local sample exposed the Cancel control; cancellation reported “Translation cancelled.” The user-visible language swap, Copy, and Clear controls were exercised on the phone. Copy reported “Copied”; Clear removed source and output; swapping reversed the selected languages.

## Offline, LAN, and privacy results

For the Android cold-cache offline run, Wi-Fi and mobile data were disabled, Chrome's HTTP cache was cleared and disabled, and the translator was opened at a fresh `127.0.0.1` URL. The page loaded and performed all six direct translations with the radios off. The captured fresh-page request set contained **29 requests, all to `http://127.0.0.1:8080`**; no external requests were observed. The French → English → German pivot also passed in Android Chrome with the UI's English-pivot notice, and it issued no external requests. The installed WASM, workers, model packs, and application assets were served from N.O.M.A.D. locally.

Mac Chrome also translated all six direct directions and French → German through the English pivot over the phone's LAN address. The browser observed only same-origin N.O.M.A.D. requests for the engine/model and page; no cloud translation service was used. The phone's primary router was not modified.

Translation remains in the browser worker. The translator page states that text is not saved or sent to a translation service. The implementation does not submit source text to a translation endpoint and adds no history/favorites tables. Acceptance text was cleared after testing. No external translation API or CDN request was observed.

## Responsive layout

Mac Chrome checks covered 360×800, 390×844, 844×390, 768×1024, and 1280×800 for the translator and language manager. Document width matched the viewport at all tested sizes. The translator panels stack at mobile/tablet widths and become side-by-side at desktop width; the settings sidebar retains its shared responsive layout.

Physical Android Chrome reported a 443×832 CSS viewport in portrait and 933×314 in landscape. The document width matched each viewport. The language manager rendered all six installed directions on the SD card in landscape. The initial phone view exposed that AppLayout's fixed AI chat launcher could cover the translator's offline-ready indicator or bottom action row, especially in landscape. The launcher now remains available in normal document flow after the translator content only on `/offline-translator`; other pages retain their existing floating launcher, and the chat modal remains available. Final portrait and landscape checks showed no control overlap or horizontal page overflow.

## Final state and limitations

Wi-Fi is connected to the original LAN, mobile data is enabled, airplane mode is off, and the original auto-rotate setting is restored. LAN access and authentication settings were not changed. The temporary ADB forwards and task-generated deployment/diagnostic files were removed. The language packs remain installed on the removable SD card, and the translator is left open with empty text and English → Spanish selected.

The Android cellular data setting is enabled; the cellular data connection itself was not active during the final check. The cold-cache test verified fresh HTTP resources and models from localhost, but did not isolate WAN access at the router. No translation-quality corpus benchmark or memory benchmark was performed in this milestone. Automatic source-language detection remains deferred. Translation history and favorites remain deferred and unimplemented. Milestone 5E has not started.

## Technical verification

- Android production rebuild and TypeScript compilation: passed; existing Termux dependencies reused.
- Android application health: passed (`{"status":"ok"}`).
- Android SQLite integrity: passed (`ok`).
- macOS `npm run build`: passed; Vite emitted the existing large-chunk advisory.
- macOS `npm run typecheck`: passed.
- Focused translation route planner tests: 6 passed.
- Focused native translation tests: 7 passed.

Milestones 5D.1 through 5D.4 are complete. The next milestone is not started pending review.
