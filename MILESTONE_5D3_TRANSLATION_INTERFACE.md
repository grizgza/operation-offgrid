# Milestone 5D.3 — Offline Translation Interface

**Status:** Approved and complete. The physical Android deployment and 5D.2 device checks are recorded in [Milestone 5D.4](MILESTONE_5D4_TRANSLATION_ANDROID.md).

## Interface

The Offline Translator now presents responsive source and destination panels, language selectors, swap, multiline input, translated output, character counts, clear and copy actions, translate progress, model-loading state, cancellation, actionable errors, and offline readiness. The page identifies installed, missing, and temporarily unavailable directions and links to Settings → Translation without persisting its text. Only installed packs required by the selected route are loaded into the local browser worker; the worker instance is reused for subsequent translations in that page.

The six catalog directions are selectable: English ↔ Spanish, French, and German. Direct routes are preferred. If a non-English direct direction is not in the catalog, the planner uses language → English → language when both packs are installed, and the UI discloses the two-step route and possible meaning shift. Automatic language detection is deferred because this integration has no reliable lightweight offline detector. Translation history and favorites are deferred; this milestone adds no tables or text persistence.

## Focused macOS verification

Tests ran in a disposable production N.O.M.A.D. instance with its own SQLite database, storage directories, Redis listener, and HTTP listener under `/private/tmp`. The pre-existing application data was not used or changed. Official Mozilla model packs were installed through the management page and verified against the pinned catalog's sizes and SHA-256 digests.

| Browser workflow | Result |
| --- | --- |
| English → Spanish | Passed: “The book is on the table.” → “El libro está sobre la mesa.” |
| Spanish → English | Passed: “El libro está sobre la mesa.” → “The book is on the table.” |
| English → French | Passed: “The book is on the table.” → “Le livre est sur la table.” |
| French → English | Passed: “Le livre est sur la table.” → “The book is on the table.” |
| English → German | Passed: “The book is on the table.” → “Das Buch liegt auf dem Tisch.” |
| German → English | Passed: “Das Buch liegt auf dem Tisch.” → “The book is on the table.” |
| French → German through English | Passed: “Bonjour, le livre est sur la table.” → “Hallo, das Buch liegt auf dem Tisch.” The page disclosed French → English → German before translating. |
| Missing direction | Passed: unavailable packs were identified, translation was disabled, and management links were offered. |
| Swap, copy, clear | Passed in the browser; clipboard contents matched the translation, swapping reversed the language pair and moved text, and Clear reset input/output. |
| Text while managing packs | Passed in an earlier production browser check: management opened separately and the original translator text remained in its page. |

The browser reported local processing. The page's Content Security Policy limits scripts, workers and network connections to same-origin resources (`script-src 'self'`, `worker-src 'self'`, `connect-src 'self'`). The client loads the pinned engine by a same-origin `/api/translation/engine/...` URL and independently rejects model URLs with a different origin; registry and pack fetches also use same-origin authenticated routes. The language files are served by N.O.M.A.D. after the one-time user-initiated downloads. Translation was exercised with this external-request-blocking browser policy active, using only local service routes; no firewall-level WAN isolation was performed.

At the available 1280px desktop browser viewport, document width matched viewport width (1280px). The responsive panel uses a one-column mobile layout and switches to two panels at the large-screen breakpoint, with minimum-width constraints on flex/grid children. Follow-up Mac Chrome viewport checks and physical Android portrait/landscape measurements are recorded in [5D.4](MILESTONE_5D4_TRANSLATION_ANDROID.md).

The temporary runtime used the built-in 5.06 MiB engine and three model directions (English → German 36,719,532 bytes, German → English 37,317,656 bytes, French → English 37,200,311 bytes), about 111 MiB total including the engine. The temporary server, Redis process, downloaded model files, and data directory were removed after testing. No Android assets or production translation models were installed.

## Automated verification

- Translation route planner: 6 focused tests, covering direct, missing, English-pivot, same-language, and catalog-driven language selector cases.
- Existing native translation integration suite: 7 focused tests (pinned installation/update safety, cancellation/retry state, disconnected storage, capacity, path isolation, invalid package handling).
- `npm run typecheck`: passed.
- `npm run build`: passed. Vite reported its existing large-chunk advisory; output completed successfully.
- `git diff --check`: passed before commit.

The app keeps translation text only in React page state. No API request sends entered text to the N.O.M.A.D. server or an external service. Cancellation is supported through the engine's AbortSignal; as with worker/model initialization in the upstream engine, cancellation during initial worker startup may not interrupt initialization immediately. The tested interface does not persist conversation/history/favorites.

## Physical Android follow-through

- Android deployment, removable-SD language packs, six direct offline directions, the French → German pivot, and physical copy/clear/swap interactions passed; see [Milestone 5D.4](MILESTONE_5D4_TRANSLATION_ANDROID.md).
- Mac Chrome and Android Chrome responsive checks passed at the documented mobile, tablet, desktop, portrait, and landscape sizes.
- No router-level WAN isolation, translation-quality corpus benchmark, or memory benchmark was performed. Automatic language detection, history, and favorites remain deferred.

Milestone 5D.3 implementation and focused verification are complete. Milestone 5E has not started.
