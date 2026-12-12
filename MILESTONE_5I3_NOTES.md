# Milestone 5I.3 — Native N.O.M.A.D. Notes

**Status:** Implemented, deployed to the Moto G Power (2026), and targeted Android verification completed in Milestone 5I.4.

**Baseline:** `modernize-termux` at `07e7dd3`.

## Architecture

Notes is a built-in Command Center service at `/notes`; it adds no separate process or installer. The dashboard registry includes the `Notes` card with the notebook icon, the approved description, persisted global ordering, and a storage availability indicator. The central Storage settings page has an independent `Notes` assignment, defaulting to internal shared content storage. Users may select removable storage. Changing assignments never migrates or duplicates note files.

The React route is loaded through the existing dynamic Inertia page resolver. MDXEditor **4.3.4** is pinned and its MIT license is shipped at `/licenses/mdxeditor-editor-4.3.4.txt` and listed on the Legal Notices page. All editor JS and CSS are part of local Vite build assets; there is no CDN request or added persistent process.

The feature allowlist exposes headings, bold, italic, strikethrough, bullet/number/check lists, block quotes, links, undo and redo. It does not load MDX components, source mode, image/table plugins or raw HTML processing. The WYSIWYG editor inherits the N.O.M.A.D. light/dark setting. Desktop uses a note list and editor panel; mobile starts in the list and opens a single editor view with Back to Notes. Toolbar controls wrap on narrow screens and content panes allow shrinking and vertical scrolling.

## Markdown files and search

Each note is an individual UTF-8 `.md` file in the configured Notes directory. YAML front matter stores stable UUID, title, tags and timestamps. Filenames are normalized and include an ID suffix; writes use a same-directory temporary file, restrictive permissions and rename, and do not replace another file with a matching title. Notes content remains canonical in Markdown; SQLite stores only derived metadata, revisions, filesystem stats, tags, availability and the FTS5 search index.

FTS5 indexes title, content and tags. Scans recurse nowhere (Notes are files at the selected Notes root), enforce a 50,000-entry scan bound and a 1 MiB per-file limit, skip hidden and non-regular files, and reject symlink escapes. Size, modification time and change time avoid rereading unchanged files. Manual Rescan detects added, removed and externally edited Markdown files. Rebuild Search clears and reconstructs the derived index from Markdown source. If FTS5 is unavailable, Notes reports an actionable SQLite capability error without preventing the rest of N.O.M.A.D. from starting.

An unavailable removable volume is never redirected to internal storage. Its indexed rows are retained and excluded from accessible search results; the UI reports the unavailable location. After reconnection and rescan, stable IDs and indexed notes return. SQLite remains in internal application storage.

## Saving, conflicts and links

Edits are automatically saved after a 700 ms debounce, with visible Unsaved, Saving, Saved, Save failed, Storage unavailable and Editing conflict states. Before switching notes or deleting, the page attempts to save dirty text. It warns before navigating away with unsaved changes, and preserves the draft when storage is unavailable or a revision conflict occurs.

Each read and save uses a SHA-256 file revision. A save compares the editor's revision with the current canonical file; newer external or browser edits produce HTTP 409 instead of an overwrite. The user can load the latest version or save the preserved draft as a separate note. Internal links use a stable ID at the reserved `https://nomad-note.invalid/<UUID>` address; the Notes page routes that host internally, and links to missing notes show a recovery message. Lexical renders unknown URL schemes as `about:blank`, so the reserved HTTPS host keeps links visible and serializable without making a request. External links are limited to HTTP(S) and mailto and open only on a deliberate click.

## Security and LAN privacy

All Notes pages and APIs remain under the application's existing request middleware, authentication, CSRF, host validation and LAN rules. The Notes page sends a restrictive same-origin CSP: scripts, connections, fonts and images are local; objects and frames are disabled; raw HTML handling is suppressed. No generic static file route exposes the Notes directory. Paths are checked against the configured root after canonicalization, symlinks are rejected, and opened files use `O_NOFOLLOW` plus regular-file and size checks. Titles, tags, front matter, IDs and generated filenames are validated.

Notes are shared by people who can access this N.O.M.A.D. instance. The Notes page states this directly; when passwordless LAN mode is enabled, connected users with Command Center access can read and edit the same notes.

## Verification results

| Check | Result |
| --- | --- |
| Focused Notes unit tests | Passed: 6 tests covering create, edit/rename, tags, FTS search, restart persistence, index rebuild, delete, external file modification, conflict protection, disconnected storage retention/recovery, multi-volume behavior, symlink/path isolation, bounded input and Markdown round trip. |
| Dashboard registry and ordering tests | Passed: 3 tests covering Notes in the unified registry, stable ordering and existing Plex availability behavior. |
| Notes editor/security/layout regression checks | Passed: WYSIWYG feature allowlist, HTML suppression, link validation, same-origin CSP and narrow-screen toolbar/content rules. |
| Typecheck | Passed (`npm run typecheck`). |
| Production build | Passed (`npm run build`). MDXEditor is in the lazy Notes route chunk; generated assets are local. |
| Offline/runtime network behavior | Build and Notes CSP contain no runtime CDN dependency. The integrated Notes route rendered in a fresh Android Chrome Incognito context with Wi-Fi disabled and cellular out of service. |
| Physical Android | Completed in 5I.4: local page and CSS HTTP 200, touch editing, on-screen keyboard, formatting, checklist toggle, restart persistence, SQLite integrity and cleanup. |
| Mac Chrome | The Notes interface was exercised against the deployed Android service through USB ADB forwarding. Direct LAN browser access was not confirmed in this pass due the Mac's active VPN/routing state. |

The focused Japa run passed all 9 selected tests (6 Notes and 3 dashboard/order tests). The runner required approval to bind its local test server at `0.0.0.0:3333`; that server is test-only and does not affect production listeners.

## Bundle footprint and limitations

The final production build emitted `notes-*.js` at approximately **588.72 KB raw / 186.25 KB gzip** and `notes-*.css` at **53.61 KB raw / 9.21 KB gzip**. The build reports a chunk-size advisory for this editor route. Because the route is lazy, those assets are not required until Notes opens; the existing global application bundle is separate. MDXEditor retains Markdown constructs outside the enabled editing toolbar only to the extent its core parser preserves them; unsupported content such as tables, attachments, executable MDX, nested folders, revision history, import/export, AI and collaboration remain out of scope.

Physical and integrated browser verification, including the Android narrow-screen checklist fix, is recorded in [Milestone 5I.4](MILESTONE_5I4_NOTES.md). Direct Mac-to-phone LAN access was not confirmed in that pass; Mac Chrome reached the actual Android service through a USB ADB forward. External modifications are detected by the next manual rescan, page scan or save conflict check; there is no filesystem watcher. Search rows for unavailable storage remain internal until that storage is rescanned.

## Deferred features

Markdown source editing, nested folders, attachments, tables, import/export, independent theme settings, note history, AI integration, and live collaboration are deferred.
