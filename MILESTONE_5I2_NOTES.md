# Milestone 5I.2 — Markdown Editor and Native Notes Architecture Assessment

**Status:** Assessment complete; implementation is not approved or started. Review this report before beginning Milestone 5I.3.

**Baseline:** `modernize-termux` at `1bf32e7`.

## Decision

Replace the proposed FlatNotes integration with a native N.O.M.A.D. Notes service. FlatNotes' Python dependency graph does not run in the existing Android Termux environment (see [Milestone 5I.1](MILESTONE_5I1_FLATNOTES.md)); the Notes feature should therefore use N.O.M.A.D.'s existing React, AdonisJS, SQLite, storage, authentication, service-card and shared-layout architecture. Do not add a second persistent server, Python runtime, container or proot environment.

For the WYSIWYG editor, use **MDXEditor 4.3.4** as the leading candidate. A disposable prototype built from the existing React stack worked in Mac Chrome over ordinary LAN HTTP and Android Chrome at `127.0.0.1` with Wi-Fi and mobile data disabled. Basic formatting, headings, lists, checklists, touch editing, keyboard input, and Markdown serialization were demonstrated on the browsers. The test never touched N.O.M.A.D.'s application data and was removed after verification.

## Candidate comparison

| Editor | Assessment | Package/licensing and maintenance | Decision |
| --- | --- | --- | --- |
| [MDXEditor](https://github.com/mdx-editor/editor) | React-first, visual Markdown editor with Markdown string input/output and composable plugins. Basic formatting, headings, lists, checklists, links and serialization passed in the prototype. Features can be limited by enabling only required plugins. | v4.3.4; MIT. npm package unpacked size was 640,404 bytes (package only, excluding dependencies). Active release/docs at review time. | **Recommend.** Fits the existing React app and permits a focused toolbar and feature allowlist. |
| [Vditor](https://github.com/Vanessa219/vditor) | Full-featured editor with WYSIWYG, instant-render and split modes; supports integration from React but is not React-native. Its documented CDN option defaults to `unpkg`, so production must point it to its bundled local asset directory. | v4.0.1; MIT. npm unpacked size was 23,638,046 bytes. | Viable fallback, but a materially larger distribution and CDN-default configuration add work. |
| [TOAST UI Editor](https://github.com/nhn/tui.editor) | React wrapper is available and its WYSIWYG Markdown workflow is established. | v3.2.3; MIT; npm unpacked size 3,275,233 bytes. Upstream repository was archived on 2026-09-02 and is read-only. | Do not select for a new integration because maintenance has stopped. |
| [Milkdown](https://github.com/Milkdown/milkdown) | Modular, React adapter, Markdown/GFM ecosystem and good option for a highly tailored editor. Requires composing editor core, plugins, keymaps and toolbar rather than enabling a small ready-made feature set. | MIT. `@milkdown/react` 7.25.0 wrapper was 109,224 bytes unpacked; this excludes the core and plugins, so it is not a fair full-editor size. | Suitable alternate if MDXEditor creates a specific compatibility or security problem; higher integration effort for this scope. |

MDXEditor is not a custom editor and keeps document content in ordinary Markdown. Its documentation covers [plugin composition](https://mdxeditor.dev/editor/docs/plugins), [Markdown change callbacks](https://mdxeditor.dev/editor/docs/markdown), [theming](https://mdxeditor.dev/editor/docs/theming) and [HTML processing controls](https://mdxeditor.dev/editor/docs/html-support). Pin the exact package and lockfile resolution in any future implementation; re-check current upstream versions and advisories before shipping.

## Prototype and compatibility results

The temporary prototype used React 19.3.1, ReactDOM 19.3.1, Vite 6.4.6 and MDXEditor 4.3.4. It served a two-panel note list/editor page, a deliberately narrow toolbar, an in-memory Markdown preview, and a no-store response policy. It was not connected to the N.O.M.A.D. backend or database.

| Check | Result |
| --- | --- |
| Mac Chrome on LAN HTTP | Loaded from `http://192.168.50.252:39452`. The page, JavaScript and stylesheet loaded from the local test server. A checklist and text edit changed the serialized Markdown shown in the page. The desktop screenshot showed separate list/editor regions without horizontal overflow. |
| Android Chrome localhost | Loaded at `http://127.0.0.1:39451` on the Moto G Power (2026), Android 16 / ARM64. Initial load and editor assets succeeded while Wi-Fi and mobile data were disabled. |
| Android touch and keyboard | A real touchscreen tap toggled a task item. Text entered using Android's virtual keyboard appeared in the visual editor and in serialized Markdown. The editor and page could be scrolled vertically. |
| Markdown round-trip | Headings, bold/italic, bullet and numbered lists, GFM-style checked/unchecked checklist items, and a Markdown link rendered from the seeded text. The edited document serialized back to Markdown, including the changed task marker and newly entered text. |
| Internal note link | A link with `nomad-note://field-guide` appeared as a link. This was only a presentation check: the browser does not resolve this URI. A production app must intercept a validated internal-link identifier and route it through the Notes UI rather than navigate to a custom protocol. |
| External requests | The Android test ran with both radios off. The Mac test response set `Content-Security-Policy` with same-origin-only scripts, connections and images (plus inline/data allowances needed by the prototype). The server log showed requests only for `/`, the local app JavaScript, local CSS and `/favicon.ico`; no CDN or remote image/font/worker request appeared. This was an asset/request observation with this prototype, not a general network penetration test. |
| Cold cache | `Cache-Control: no-store, max-age=0` was sent for the prototype page and assets. The test used a fresh launch URL but did not create a separate Android Chrome profile with its entire cache purged; do not describe it as a fully isolated clean-profile test. |
| Layout | Desktop two-panel and Android portrait single-panel editor were observed. Tablet, landscape and narrow-width breakpoint sweeps were not run. |

### Footprint and resource observations

| Measurement | Observed |
| --- | ---: |
| Production JavaScript chunk | 877.90 KiB raw; 279.90 KiB gzip |
| Production CSS chunk | 56.87 KiB raw; 10.24 KiB gzip |
| Combined browser payload, gzip estimate | about 290.14 KiB, excluding the small HTML document and HTTP headers |
| Generated `dist` transfer archive | 291,601 bytes (about 285 KiB) |
| Build | Vite transformed 680 modules successfully; it warned that the single JavaScript chunk exceeded 500 kB. Consider lazy-loading the editor route and toolbar/plugin split if integration proceeds. |
| Android Chrome process PSS | Two snapshots while open measured about 307–310 MiB for the whole Chrome main process. No editor-free baseline was recorded, and Chrome uses multiple processes; this is not the editor's incremental memory cost. |
| Android SQLite runtime | Existing Termux `better-sqlite3` used SQLite 3.54.1. `ENABLE_FTS5` was present; an in-memory FTS5 virtual table create/insert/query passed. The production application database was not opened or modified. |

Bundle numbers describe this prototype's production build, not a guaranteed installed size. The `node_modules` install and build tooling are development-only; do not ship them. The browser assets and all dependencies were local to the bundle. The observed total Chrome PSS is context, not a capacity claim; profiling on representative devices remains appropriate during implementation.

## Recommended storage and indexing design

- Add a dedicated `notes` content category to the existing centralized storage manager. Default it to internal content storage; permit an explicit removable-SD assignment using the existing storage-location abstraction. Do not reuse Books or Documents assignments.
- Store each note as an individual UTF-8 `.md` file so it remains readable in any text editor. Put metadata in portable YAML front matter (`id`, `title`, `tags`, `created`, `updated`) and separate that metadata before passing the body to the editor. Use a stable UUID and a human-readable, normalized filename with a short ID suffix; do not use a user title as a path. Keep attachments out of the initial scope.
- Keep the service configuration and SQLite search/index metadata in internal N.O.M.A.D. state. SQLite rows should include stable ID, configured storage-location ID, relative file path, title, tags, last indexed modification time/size and revision metadata. Store only derived/index data in SQLite, not the canonical note body.
- Use a local SQLite FTS5 virtual table for title/body search and tag filters. The current Mac and Termux SQLite builds both passed a basic FTS5 capability check. Still perform a startup feature check and provide an actionable error or a simple scan fallback if another device build lacks FTS5.
- Reindex changed files incrementally on service startup, explicit rescan and file read. Compare canonical path plus size/mtime first; re-read and update the FTS row only when changed. Keep stable index rows for temporarily unavailable storage and mark their location unavailable rather than deleting them. Never fall through to internal storage if the selected SD card is absent.
- Search may include only accessible locations and show a visible unavailable-volume notice. On reinsertion, rescan the same configured path/location and restore availability without replacing IDs or metadata. Guard all paths using canonical root containment, reject symlink escapes, and derive operations from validated IDs and database-relative paths.

## Automatic save and concurrent editing

Debounce writes (approximately 500–800 ms after typing) and show `Saving`, `Saved`, or an actionable failure with a retry. Flush pending changes on editor navigation and visibility/page lifecycle changes; warn before leaving if a write remains unsaved. Each note should be written through a same-directory temporary file and atomic rename where the selected filesystem supports it. If a removable location disappears or becomes read-only, retain the editor buffer and show the configured location error; never silently save another copy internally.

For two browsers editing the same note, attach a revision token (content digest or monotonically updated revision) to each read and save. On save, compare it with the current file/index revision and return a conflict response instead of overwriting newer content. Keep the user's unsaved editor buffer and offer reload or save-as-new. No real-time collaborative editing is proposed. Add stale-file detection for external edits; reconcile on the next rescan/open. For external storage formats that do not guarantee same-volume atomic rename, surface that limitation and preserve the old file on failed replacement where possible.

## Security and access controls

- Route all browser operations through existing same-origin Adonis APIs and current authentication, authorization, CSRF, host validation and LAN policy. Do not add a listener or bypass gateway access rules.
- Render Markdown using a constrained plugin/renderer set. Set MDXEditor `suppressHtmlProcessing`; never execute MDX or arbitrary embedded HTML, and do not use unsafe `dangerouslySetInnerHTML` for note preview. If a separate preview renderer is added, sanitize it with an allowlist and block raw HTML.
- Permit only safe link schemes (`https:`, `http:`, `mailto:` as appropriate) and validated internal note IDs. Intercept internal links in the app. Block `javascript:`, `data:` navigations and custom protocols. Require a deliberate user click before opening an external link.
- Do not enable image embeds or remote resource fetching in the initial feature. An allowlisted same-origin CSP should constrain scripts, connections, fonts, images, frames and objects; verify actual headers through LAN and localhost routes.
- Enforce a configurable note size limit on the backend; validate UTF-8, title, tags, IDs and normalized paths. Protect against traversal and symlink escape after canonical path resolution. Never expose the storage root or note files by a generic static route.
- Deletes require confirmation and should use a recoverable trash or explicit confirmation policy. Protect writes/deletes by per-request authorization and CSRF; passwordless LAN means connected clients may gain the user's Notes access according to the existing gateway policy, and this must be disclosed.

This assessment did not run adversarial XSS payloads, full path-fuzzing, or multi-client conflict simulations. Those are implementation acceptance tests, not demonstrated prototype results.

## Proposed initial interface and scope

Use the existing shared responsive layout and global card registration/order. The dashboard receives a built-in Notes card. Desktop uses a searchable/tag-filterable note list beside the open editor. On smaller screens, show a list view and a separate single-note editor view with a back-to-list control. The editor header contains title/rename and confirmed delete actions; the toolbar exposes only headings, bold/italic, lists, task checklists and links; a visible autosave state remains near the editor. New note, empty state, unavailable-storage state, conflict state and save failure each need clear actions.

Initial 5I.3 feature set: create, edit, rename, confirm-delete, individual Markdown files, WYSIWYG, visible autosave, full-text search, tags/filtering, validated internal links, checklists, basic headings/formatting, bullet/numbered lists, responsive desktop/mobile layout, and internal/removable SD storage.

Defer Markdown-source editing, folders/nested organization, attachments, tables, import/export UI, user-selectable light/dark themes, note history, AI features, collaboration, and advanced editor controls. Keep the integration native to the existing N.O.M.A.D. process and service lifecycle.

## Limitations and next gate

- Android visual/touch behavior was demonstrated on one Moto G Power model only; tablet, landscape and older Android devices need focused implementation verification.
- The test was a disposable static prototype and did not exercise application API auth, actual file writes, database migration, storage disconnection, conflict handling, or production gateway CSP.
- The custom internal-link URI was displayed but not followed; production must route by ID inside the app.
- Chrome process memory was not isolated to the editor and cannot predict the device's editor memory delta.
- The prototype archive received no separately published publisher checksum; it was generated locally from the npm-installed package lock for temporary testing only.
- SQLite FTS5 worked in the current Termux `better-sqlite3` build, but runtime capability detection remains necessary across devices.

Proceed to Milestone 5I.3 only after this architecture is reviewed. Start from the documented baseline or resulting documentation commit; implement the native Markdown service, not FlatNotes. Preserve user data and existing services.

## Roadmap update

- Milestone 5I.1 — FlatNotes Termux compatibility assessment: complete; its incompatibility findings remain valid.
- FlatNotes integration: superseded by the user's decision to build native N.O.M.A.D. Notes.
- Milestone 5I.2 — Markdown Editor and Native Notes Architecture Assessment: complete and awaiting review.
- Milestone 5I.3 — Native Markdown Notes Service: not started; review 5I.2 first.

## Sources

- [MDXEditor repository and license](https://github.com/mdx-editor/editor), [releases](https://github.com/mdx-editor/editor/releases), [docs](https://mdxeditor.dev/editor/docs), [HTML support](https://mdxeditor.dev/editor/docs/html-support), [theming](https://mdxeditor.dev/editor/docs/theming).
- [Vditor repository/docs](https://github.com/Vanessa219/vditor).
- [TOAST UI Editor repository](https://github.com/nhn/tui.editor) and [releases](https://github.com/nhn/tui.editor/releases).
- [Milkdown repository](https://github.com/Milkdown/milkdown) and [React package](https://www.npmjs.com/package/@milkdown/react).
- Existing project storage implementation: `admin/app/services/storage_locations.ts`.
