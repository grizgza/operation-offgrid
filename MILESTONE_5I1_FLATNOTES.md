# Milestone 5I.1 — FlatNotes Native Termux Compatibility Assessment

**Status:** Compatibility assessment complete; FlatNotes integration was superseded by the user-approved native Notes direction in Milestone 5I.2. The Android dependency incompatibility findings below remain valid.

## Summary

FlatNotes is a strong feature and data-format fit for N.O.M.A.D.: its UI and FastAPI routes are served locally, notes are ordinary Markdown files, and the only persistent index is rebuildable. The macOS frontend build succeeded. The tested Moto G Power (2026), however, cannot install the pinned Python dependency graph with its existing Termux Python 3.14.10: upstream 5.5.5 explicitly supports Python `>=3.13,<3.14`, and dependency installation fails while building the Rust-backed `pydantic-core` for Termux's Android target. The full authentication dependencies also fail at `cryptography` for the same target. No FlatNotes server was started on Android, so no Android feature, browser, LAN, offline, or runtime-resource checks are claimed as passed.

The maintained v5.4.1 alternative is less suitable: it pins Python 3.11, FastAPI 0.115.4, Pydantic 2.10.0 beta and `pydantic-core` 2.26.0, with older auth dependencies. It retains the compiled `pydantic-core` dependency and does not establish a working Android path. Do not downgrade to it to bypass the latest release's declared Python range.

## Candidate and release

The latest stable candidate reviewed was [FlatNotes v5.5.5](https://github.com/dullage/flatnotes/releases/tag/v5.5.5), release commit `fcad9cf`. The upstream release notes say Python was updated from 3.11 to 3.13 alongside dependency and JavaScript updates. The source archive downloaded from the official tag had SHA-256 `f8973e42576d29b82d0b580d31af154670b3069debca658d9a73f2ff528ab160`; this is a locally calculated tag-archive digest, not a separately published upstream checksum. The frontend package reports version 5.5.5, while `pyproject.toml` reports 5.5.4, a packaging metadata mismatch to resolve or explicitly account for when pinning.

FlatNotes is a self-hosted, database-less Markdown note application with raw and WYSIWYG editors, full-text search, tags, wikilinks, themes and a REST API. Its notes are plain files and external file changes are synchronized into the search index on startup and each search ([upstream README](https://github.com/dullage/flatnotes)). The project is MIT licensed; retain its copyright and license notice ([LICENSE](https://github.com/dullage/flatnotes/blob/v5.5.5/LICENSE)). The upstream [security advisories page](https://github.com/dullage/flatnotes/security/advisories) showed no published advisories when reviewed.

## Device and dependency compatibility

| Check | Observed result |
| --- | --- |
| Device | Moto G Power (2026), Android 16 / API 36, ARM64 (`aarch64`). |
| Existing Termux Python | Python 3.14.10; pip 26.3; `uv` absent. No FlatNotes dependencies were present before the assessment. |
| Device capacity snapshot | 8 CPUs; 7,842,348 KiB total RAM, 2,541,700 KiB available at baseline; Termux home filesystem 107 GiB total, 67 GiB available. These are device baseline values, not FlatNotes measurements. |
| Upstream Python declaration | `requires-python = ">=3.13,<3.14"`; the installed Python 3.14.10 is outside the supported range. |
| Runtime launcher | Upstream `entrypoint.sh` invokes `python -m uvicorn`; `uv` is a dependency/lockfile management tool, not a runtime requirement. The current app can be launched without `uv` only after a compatible dependency environment has been installed. |
| Pinned direct Python dependencies | Whoosh 2.7.4, FastAPI 0.141.1, Uvicorn 0.52.1 with `standard`, aiofiles 25.1.0, python-jose 3.5.0 with `cryptography`, pyotp 2.10.0, qrcode 8.2 and python-multipart 0.0.32. The lock pins Pydantic 2.13.4 and `pydantic-core` 2.46.4 transitively. |
| Full dependency installation attempt | Failed in a disposable Termux target while building `cryptography`: SOABI was `cpython-314-aarch64-linux-android`; maturin selected `aarch64-unknown-linux-android`, which its rustup bootstrap rejected as unsupported; Rust was absent. |
| Scoped install without jose/cryptography | Also failed before installation while building required `pydantic-core` (the pip resolver selected 2.50.5 because `uv.lock` was not used): `Target triple not supported by rustup: aarch64-unknown-linux-android`; `ERROR: Failed to build 'pydantic-core'`. The upstream locked core is also a Rust extension and was not built. |
| Native package lookup | A read-only `pkg search pydantic` found no Termux pydantic package. It refreshed package indexes only; no packages were installed or upgraded. |
| Result | No dependency set completed installation; no FlatNotes listener or process was started. No N.O.M.A.D. packages, profile, data, credentials or settings were changed. |

The precise attempt logs and temporary files were removed after recording the failure. The failure is not evidence that every Python package is incompatible with Android; it is evidence that this release's required compiled dependencies have no working install path in the existing Termux environment without additional Android/Rust build support or a different supported Python runtime.

## Frontend build, footprint and offline assets

On macOS, Node 26.13.1 and `npm ci` installed 267 packages and `npm run build` succeeded. The generated `client/dist` contains 21 files totaling 2,628,535 bytes (about 2.51 MiB), including the editor bundle and locally bundled Poppins font files. The local `node_modules` tree was about 244,276 KiB and is build-time content; it should not be shipped as the runtime installation. The built source/tag archive was about 1.45 MB compressed. A Python runtime installation footprint could not be measured because dependency installation did not complete.

Static inspection found no required CDN assets. JavaScript, CSS, icons and fonts are built under `client/dist`. The upstream editor configuration sets `usageStatistics: false`; an analytics URL string remains in the bundled third-party code but this setting disables that telemetry path. Note content can contain ordinary external links or image references, so the integrated gateway should apply a restrictive same-origin CSP and avoid implicit remote image loading. A fresh-cache browser request audit was not possible because no service could be started.

The `npm ci` audit report contained 16 findings (1 critical, 13 high, 2 moderate) across the dependency tree. Reported production-tree packages included Vue/server-renderer, Axios, Toast UI Editor, DOMPurify and ProseMirror; the report also included build-time packages such as Vite and cross-spawn. The attempted refreshed command `npm audit --omit=dev --json` failed with `getaddrinfo ENOTFOUND registry.npmjs.org`, so a current production-only audit could not be confirmed. Review and update vulnerable frontend dependencies before distributing a FlatNotes bundle; the advisory absence for the FlatNotes repository itself does not clear its third-party dependencies.

## Functional, browser and offline results

| Requested behavior | Result |
| --- | --- |
| Create/edit/rename/delete notes; Markdown and WYSIWYG; search/tags/wikilinks/checklists/tables | Not run on Android or macOS: backend dependencies failed before the app could start. These remain upstream features, not verified N.O.M.A.D. results. |
| Image attachments | Not run. Upstream stores uploads under an `attachments/` child directory and serves them through API routes. |
| Light/dark themes and responsive mobile UI | Static frontend built on macOS; actual browser behavior not run. |
| External Markdown discovery and indexing | Reviewed source: FlatNotes scans top-level `*.md` files, syncs on startup and before each search using file modification times. It is a flat-directory design; recursive nested-note discovery is not supported by this scanner. |
| Persistence after FlatNotes restart | Not run; no server started. Source notes are Markdown files; index files live in `.flatnotes` under the configured notes directory. |
| Android Chrome localhost, Mac Chrome LAN, fresh-cache and radios-off offline | Not run because the server could not start. These are explicitly unverified, not failed browser tests. |
| Startup, search latency, idle/active memory and CPU | Not measurable; no FlatNotes process was created. Device baseline above is not an application resource measurement. |

The frontend build demonstrates that static assets can be produced locally; it does not prove offline application operation or browser compatibility. Restore checks confirmed Wi-Fi enabled, mobile-data setting enabled, airplane mode off, and no ADB forwards. There were no temporary FlatNotes processes after cleanup.

## Alternative release review

The previous maintained stable release inspected was [v5.4.1](https://github.com/dullage/flatnotes/releases/tag/v5.4.1), commit `fcefe78`. Its official source declares Pipenv/Python 3.11 and pins FastAPI 0.115.4, Pydantic 2.10.0 beta, `pydantic-core` 2.26.0, Uvicorn 0.32.0, python-jose 3.3.0 and cryptography 43.0.3. It also carries the same Rust-backed Pydantic core class of Android build issue, while regressing the supported Python baseline and dependencies. It was inspected but not installed. It is not a suitable fallback for this phone.

## Storage architecture recommendation

- Add a dedicated `Notes` content category to centralized storage; default notes to internal storage. The existing Books and Documents category paths should not be repurposed.
- Keep service configuration, credentials and the search index in the internal N.O.M.A.D. state area. FlatNotes currently co-locates `.flatnotes` with `FLATNOTES_PATH`; keeping the index internal while Markdown/attachments use removable storage requires a small, explicit index-path adapter or upstream option. Do not silently copy notes or switch to internal notes when a configured removable volume is absent.
- Before starting, verify the exact configured volume is mounted and readable/writable. On disconnection, fail the Notes service and keep its saved path; recover when the same configured storage becomes available. Do not rewrite or reorganize source Markdown documents.
- Notes are top-level Markdown files. The index is rebuildable from files and tags. Backups should include `.md` files and `attachments/`; `.flatnotes` may be backed up for speed but must be recoverable by a clean reindex.
- External changes are found by FlatNotes on startup/search, not by a continuously running watcher. Avoid extra polling. The filesystem backend does not expose a revision/compare-and-swap contract; concurrent browser edits can overwrite one another. Keep one server worker and consider a stale-edit warning or serialization before multi-client production use.

## Security and gateway recommendation

- The environment docs support `FLATNOTES_PATH`, `FLATNOTES_AUTH_TYPE` (`none`, `read_only`, `password`, `totp`) and `FLATNOTES_PATH_PREFIX`. The prefix is applied to API/router/static mounting and the HTML base URL ([environment-variable documentation](https://github.com/dullage/flatnotes/wiki/Environment-Variables)). This would have required proxy testing for attachments, redirects, authentication and CSRF if FlatNotes had been selected; FlatNotes was superseded, so that work is not part of 5I.2.
- The upstream container entrypoint defaults to `0.0.0.0` and trusts forwarded headers from `*`; the native adapter must explicitly set `127.0.0.1` and trust only the local gateway hop. The entrypoint also applies the base-path rewrite to the installed `index.html` at startup, so the integration must ensure that asset is writable or apply the rewrite to a per-install copy.
- Bind the child listener only to `127.0.0.1`, then expose it solely through the N.O.M.A.D. authenticated gateway. `auth_type=none` can avoid duplicate credentials only if the gateway consistently applies session authorization, host/origin validation and CSRF protection to reads and every mutation/upload route. An optional read-only mode is useful for sharing.
- Explicitly disclose that passwordless LAN mode may allow any connected client to read, edit, upload or delete shared notes through the gateway.
- FlatNotes validates note titles and attachment filenames against path separator and reserved characters, and attachments are kept in a fixed subdirectory. The inspected filesystem code does not perform canonical-path/symlink containment checks; do not expose the Notes directory as a generally writable Copyparty share unless symlinks are rejected or resolved paths are constrained to the authorized root. Keep notes and attachments isolated from N.O.M.A.D. config/database paths.
- The TOAST UI viewer uses its built-in HTML sanitization and the app does not enable editor usage statistics. Treat Markdown as untrusted regardless: test script/event-handler payloads and external image URLs; use a same-origin CSP (including `connect-src`, `img-src`, `object-src`, `frame-src` and `form-action`) at the gateway. Permit outbound links only as an explicit user action.
- Preserve upstream MIT notices and inventory third-party notices for bundled fonts and frontend packages. Complete a refreshed production dependency audit before integration.

## Original FlatNotes integration recommendation (superseded)

The service/gateway/storage notes below describe the initial FlatNotes proposal and are retained as historical assessment findings. They do not authorize FlatNotes integration. The user subsequently approved replacing FlatNotes with native N.O.M.A.D. Notes; see [Milestone 5I.2](MILESTONE_5I2_NOTES.md).


The shape of an eventual integration is straightforward once the runtime is supported: a managed native service adapter for start/stop/status/restart/update/remove; one loopback Uvicorn process; a built-in Notes dashboard card in the global ordering system; Settings → Apps controls; a protected `/notes` gateway route; and a dedicated `Notes` storage assignment. Updates must preserve Markdown and attachments, while uninstall removes only application assets unless the user explicitly chooses to delete notes. Backup/restore should copy the plain files and rebuild the index when needed.

The prior recommendation to gate FlatNotes integration on Python compatibility is superseded. The user chose a native Notes service in the existing React/AdonisJS stack, avoiding FlatNotes and its Python dependency graph. The findings above remain useful only as compatibility evidence; follow the native architecture in [Milestone 5I.2](MILESTONE_5I2_NOTES.md).

## Roadmap

- Milestone 5E — Offline Music Player: deferred by the user.
- Milestone 5F — Books and Documents: approved and complete through targeted physical verification; known limitations remain in [5F.4](MILESTONE_5F4_DOCUMENTS.md).
- Milestone 5G — Offline HTML5 Games: deferred by the user.
- Milestone 5H — Kolibri Educational Platform: pending.
- Milestone 5I.1 — FlatNotes Native Termux Compatibility Assessment: complete; findings documented here. FlatNotes integration was superseded.
- Milestone 5I.2 — Markdown Editor and Native Notes Architecture Assessment: complete; see [MILESTONE_5I2_NOTES.md](MILESTONE_5I2_NOTES.md).
- Milestone 5I.3 — Native Markdown Notes Service: not started; pending review of 5I.2.

## Cleanup

The test used only task-created files under a task-specific Termux temporary directory and Downloads. No system Python packages were installed, no N.O.M.A.D. data or settings were changed, no service listener or ADB forward remained, and Wi-Fi/mobile-data/airplane settings were verified at their original values. The disposable source, test scripts, downloaded alternative tag and pip logs were removed.

## Sources

- [FlatNotes v5.5.5 release](https://github.com/dullage/flatnotes/releases/tag/v5.5.5) and [v5.4.1 release](https://github.com/dullage/flatnotes/releases/tag/v5.4.1).
- [Upstream README and feature description](https://github.com/dullage/flatnotes).
- [Upstream `pyproject.toml` v5.5.5](https://github.com/dullage/flatnotes/blob/v5.5.5/pyproject.toml), [lockfile](https://github.com/dullage/flatnotes/blob/v5.5.5/uv.lock), [entrypoint](https://github.com/dullage/flatnotes/blob/v5.5.5/entrypoint.sh), and [security advisories](https://github.com/dullage/flatnotes/security/advisories).
- [Environment-variable documentation](https://github.com/dullage/flatnotes/wiki/Environment-Variables) and [MIT license](https://github.com/dullage/flatnotes/blob/v5.5.5/LICENSE).
