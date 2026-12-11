# Milestone 5F.3 — Document Library and Reading Experience

**Baseline:** `04b53aa` on `modernize-termux`  
**Status:** Implemented and verified on macOS; awaiting review.  
**Physical Android deployment:** Deferred to Milestone 5F.4.

## Implementation

- Replaced the document placeholder view with a responsive Books & Documents library: cover grid and compact list, title/author/filename search, format and storage filters, title/author/recently added/recently opened/size sorting, document counts, manual refresh, loading/empty states and disconnected-storage diagnostics.
- Added paged server results and a 250-document regression fixture. Scanning continues to use configured roots, retain records for unavailable volumes, and avoid moving or copying original files.
- Added lazy first-page PDF.js thumbnails. At most two thumbnail jobs run concurrently; generated WebP/JPEG images are size-limited and cached in the reading-state table, separate from source documents. Existing EPUB covers remain in use. Both formats have local fallback artwork.
- Added a shared reader toolbar. PDF.js provides page navigation, direct page selection, zoom, text search and outline access. Foliate-js provides section navigation, table of contents, font scaling, light/sepia/dark themes and progress. Both readers expose fullscreen when the browser supports the Fullscreen API.
- Added database-backed PDF page and EPUB CFI position, progress, recently opened state, Continue Reading, Start over and Clear progress. Position writes are debounced; positions and thumbnails reset when a source's size or modification time changes. State is keyed to stable document IDs and retained while configured storage is disconnected.
- Added an additive SQLite reading-state migration. Existing document databases gain `created_at` lazily and idempotently to support recently-added sorting; existing document rows receive their prior update time as the initial creation time.
- The document-specific policy allows a same-origin PDF.js iframe while continuing to disable document scripting and remote resource origins. EPUB archive content remains isolated in the local Foliate view; external links are suppressed.

## Focused verification

- `npm run build` — passed.
- `npm run typecheck` — passed.
- `node ace test --files=tests/unit/native_documents.spec.ts` — **6 passed**. Coverage includes safe EPUB cover handling, multi-root discovery and unavailable storage recovery, symlink isolation, range parsing, local-only reader assets and policy, 250-item pagination/filter/sort, and reading-state/thumbnail persistence and invalidation.
- Started a production build with an isolated profile, disposable SQLite database, loopback-only HTTP and Redis ports, and two generated/copy-only fixtures. The library reported `2 found · 2 added · 0 updated · 0 skipped · 0 inaccessible`.
- Chrome opened the three-page PDF through PDF.js; page 2/3 rendered, the outline was present, and local text-search controls were exercised. The PDF thumbnail appeared as a same-origin cached image. Chrome opened the illustrated four-chapter EPUB; chapter navigation, reading progress, font scaling and the sepia theme worked. Continue Reading showed both documents after leaving the readers.
- Grid and list controls, title search, PDF filtering and reset to the full library were exercised. At 360×800, 390×844, 844×390, 768×1024, 1280×900 and 1920×1080, the document width did not exceed the viewport. The reader controls wrapped at mobile portrait width, and the EPUB content remained within the reader panel.
- All observed document reader URLs were same-origin routes. The local PDF.js, worker, Foliate and EPUB resources loaded without internet. No external CDN/resource dependency was needed. This is a local-origin verification, not a physical radio-off or WAN-isolation test.
- Fullscreen was attempted in the connected Chrome automation browser, which reported that fullscreen is unavailable in this browser. The control reports the limitation and leaves the reader usable at its current size. Actual fullscreen behavior remains to be verified in a browser/device that grants Fullscreen API capability.
- Chrome's captured error list contained only extension storage errors from the browser's ad-blocking extension; no application-origin JavaScript errors appeared during the reader checks.

## Limitations and next milestone

This milestone was verified on macOS only. Android deployment, Android offline operation, SD-card read performance, and physical fullscreen behavior remain in 5F.4. Large/image-heavy PDF and constrained-memory stress behavior are not newly benchmarked here; the 5F.1 compatibility report remains the separate evidence for prior PDF.js large-file/range testing. No reading history beyond the compact recent section, favorites, bookmarks, annotations, OCR, or external metadata/artwork fetching was added.

Milestone 5E remains deferred. Do not begin 5F.4 until this implementation is reviewed.
