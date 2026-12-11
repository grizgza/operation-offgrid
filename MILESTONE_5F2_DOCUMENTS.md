# Milestone 5F.2 — Native Offline Books and Documents

**Baseline:** `5815bff` on `modernize-termux`  
**Status:** Implemented and verified on macOS; Android deployment awaits review  
**Scope:** Permanent local PDF/EPUB readers and storage-backed document discovery. This does not begin 5F.3.

## Implementation

- Added the Books & Documents dashboard card through the global dashboard registry and a native reader status panel under Settings → Apps.
- Added the `/documents` workspace with search, format and Books/Documents filters, paged results, manual rescan and diagnostics for unavailable storage. Cards show title, author when available, source volume and original relative path.
- Reuses configured Books and Documents locations from centralized storage. The scanner recursively discovers `.pdf` and `.epub` files, incrementally updates SQLite metadata and retains records when a removable volume disconnects. Stable identifiers are derived from category, storage location ID and relative path; a rescan marks returned files available again. The original document is streamed from its configured root and is never copied or modified.
- Added metadata and safe EPUB cover extraction to the existing SQLite database. PDF metadata falls back to its filename; PDF page count and generated thumbnails are not implemented in this milestone.
- PDF delivery is range-capable and streams the requested byte range. Routes re-resolve configured storage, reject symlinks and path escapes, and report disconnected or changed documents rather than selecting another volume.
- EPUB resources remain inside a sandboxed, script-disabled Foliate view. The archive reader only resolves archive resources; document scripts, unsafe links and external resource requests are blocked. ZIP metadata inspection has entry count, total-expanded-size, per-entry, path and CRC limits. SVG cover data is sanitized before it is cached and served.

## Reader choice, versions, footprint and licenses

| Reader | Shipped choice | Footprint | Licensing and source notes |
| --- | --- | ---: | --- |
| PDF | Mozilla PDF.js official v6.5.438 generic distribution | 10,701,318 bytes (407 runtime files; upstream demo PDF and debugger removed) | Apache-2.0; upstream notices and bundled notices are retained. The v6.5.438 source archive checksum recorded by 5F.1 is `fcbe9ba21d9911843e3502adc178a7f549a524a4055f887bedc942e5490c6ba1`. Scripting is disabled in the viewer and responses use a local-only CSP. |
| EPUB | Foliate-js source snapshot `f2752fb8754f` | 193,447 bytes (12 files, including notices) | Foliate-js MIT. Bundled zip.js retains BSD-3-Clause terms; fflate is MIT. This is a pinned source snapshot, not a tagged release, so future updates need explicit review and repinning. |

EPUB.js 0.3.93 was the 5F.1 candidate but did not render embedded illustrations after the fixture paths were corrected. It was not retained. The adopted Foliate view explicitly calls its section initializer after opening an archive; parsing alone does not paint a chapter. This resolved the empty reader state found during implementation.

## macOS verification results

- `npm run build` — passed.
- `npm run typecheck` — passed.
- `node ace test --files=tests/unit/native_documents.spec.ts` — 4 passed. Coverage includes secure SVG cover extraction, multiple storage roots, duplicate filenames across categories, incremental scans, retention and recovery of disconnected-volume records, symlink escape rejection, valid/invalid PDF byte ranges, the required bundled reader assets, strict local-only CSP settings, and disabled PDF/EPUB scripting.
- Chrome against the locally served, cold-cache reader harness loaded the 3-page PDF.js viewer from local assets. The outline listed all three sections; page navigation moved to page 2, zoom controls worked and the search panel opened. The document width remained equal to the 1280px viewport. There were no browser console errors. The harness CSP allowed only local scripts, workers, data/blob media and same-origin fetches.
- Chrome rendered an illustrated four-section EPUB from the local archive: title and chapter text appeared, an embedded 225×150 image loaded from a local blob URL, and the embedded font passed `document.fonts.check`. The rendered document contained no script elements or inline event handlers. The viewer uses local Foliate modules and vendored ZIP code; it does not request a CDN.
- The earlier 5F.1 Android and Mac measurements remain compatibility evidence for PDF.js, including cold-cache offline rendering, a scanned PDF and a 103 MiB range-served PDF. They are not a physical verification of this integrated implementation. No Android deployment, Android use, or WAN-isolated LAN test was performed for 5F.2.

The test command initially used an invalid Japa suite filter and did not run tests. The corrected focused `--files` command passed. Japa needed permission to bind its temporary test server to localhost; the sandbox denied the initial bind, and the successful rerun used the approved local test process. The build reports the repository's existing large-chunk advisory; build completed successfully.

## Storage, privacy and limits

- The scanner uses only configured Books and Documents roots and displays unavailable roots with remediation guidance. Existing storage assignments and files are unchanged.
- Application database records are local. Reader assets are served by N.O.M.A.D.; PDF byte ranges stream from the source file. EPUB.js was avoided partly because its whole-archive loading was a memory concern; Foliate's ZIP reader loads archive entries on demand, but no near-device-memory stress test was part of 5F.2.
- The database caches EPUB cover bytes (up to 5 MiB each), but does not copy source books. EPUB scanning caps archive entries at 20,000, an individual expanded entry at 128 MiB, aggregate expanded bytes at 512 MiB, and the central directory at 16 MiB. A scan is capped at 50,000 files per root and depth 32.
- Unsupported/encrypted ZIP features, malformed EPUBs and over-limit archives are skipped with diagnostic counts. PDF full text indexing, OCR, page-count extraction, generated thumbnails, reading history/position, favorites, advanced grid/list filtering and physical SD eject/reinsert behavior are not included. These are candidates for later 5F milestones.
- Browser and HTTP policies disallow remote resource loading from the reader. PDF scripting is disabled; EPUB content is isolated from N.O.M.A.D. session APIs and cannot run scripts. Unsafe external EPUB links are suppressed. No credentials or document bodies are sent to external services.

## Next steps

Review this macOS implementation before 5F.3. Later library work can add richer cover caching, persistent reading position and recent documents without changing source files. Physical Android deployment and verification are still required before calling the feature device-complete. Milestone 5E — Offline Music Player remains deferred.
