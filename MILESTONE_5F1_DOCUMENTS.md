# Milestone 5F.1 — Offline Books and Documents Compatibility Assessment

**Assessment date:** December 11, 2026  
**Baseline:** `e4cf53c` on `modernize-termux`  
**Result:** Assessment complete. PDF.js is recommended for PDF. EPUB.js is the first EPUB candidate, with archive resource rewriting and untrusted-content handling as integration gates. No permanent reader integration was made.

## Recommendation

Use PDF.js for PDFs and EPUB.js for EPUBs in a single browser-based Books & Documents service. Both run locally in Android Chrome and desktop Chrome over ordinary HTTP, so they need no added persistent process or backend conversion service. Serve the original files from the configured Books/Documents locations, and keep catalog metadata, thumbnails, and reading positions in the existing database. Do not copy document files into the runtime.

PDF.js passed the required representative Android and Mac browser checks, including an image-heavy 103 MiB PDF, text selection/search, outline and byte-range delivery. EPUB.js rendered chapter text and navigation, and its theme/font controls worked in Mac Chrome. Android opened the EPUBs offline. Embedded EPUB illustrations were **not accepted as verified**: the test EPUB fixture initially had incorrect relative paths, and the corrected fixture still exposed requests for archive-relative resources instead of rendering the embedded image. Milestone 5F.2 must resolve and test EPUB asset replacement on known-good EPUB fixtures before claiming full EPUB support.

## Candidates

| Component | Assessment | License / maintenance |
| --- | --- | --- |
| [PDF.js](https://github.com/mozilla/pdf.js) | Recommended PDF renderer. Official v6.5.438 static distribution worked on the Moto and Mac Chrome. Includes reader UI, worker, local fonts, locale and image decoders. About 12 MiB installed in this test bundle. Supports page navigation, zoom, text selection/search, outline, and range reads for large PDFs. | Apache-2.0; retain upstream license and bundled notices. Release archive SHA-256: `fcbe9ba21d9911843e3502adc178a7f549a524a4055f887bedc942e5490c6ba1`. v6.5.438 was the upstream latest signed release at the assessment date. The known PDF JavaScript execution advisory is fixed in 6.2.108 and later; still disable document scripting for N.O.M.A.D. documents. |
| [EPUB.js](https://github.com/futurepress/epub.js) | Recommended first EPUB candidate, subject to resource-handling gate. npm package 0.3.93 plus JSZip rendered chapter content and TOC on Android/Mac, with font and theme changes on Mac. Browser-side, no server required. About 368 KiB for the tested minified reader/ZIP assets. | BSD-2-Clause for EPUB.js; JSZip is dual MIT/GPL-3.0. Keep both notices. npm package SHA-256: `180b33059ca15e2b4f129eb7fef6cae0bf6005c02af5194d13e5cb48378d538f`. The GitHub release page lists v0.3.88 as its latest tagged release, despite the tested npm package being 0.3.93. Pin and review the exact package source before distribution. |
| [Foliate-js](https://github.com/johnfactotum/foliate-js) | Alternative if EPUB.js archive/resource behavior cannot be made reliable. The project is pure JavaScript, modular, supports multiple ebook formats and states it does not require loading the whole file into memory. Not physically benchmarked because EPUB.js met basic text/navigation compatibility. Its demo is explicitly incomplete, the API is unstable, and it has no formal release; ordinary HTTP may also limit font obfuscation because Web Crypto is unavailable outside secure contexts. The inspected main-branch archive SHA-256 was `f2752fb8754f231b44bbc2b5aeae881f0c4fb111d483190aca5abec2505f0cd2`. | MIT main license; inspect and preserve notices for vendored dependencies (including zip.js and fflate) if adopted. |

The EPUB.js API documents `replacements` modes (`base64`, `blobUrl`, or `none`) for archived EPUB assets. The assessment set `blobUrl`, but still did not obtain a passing embedded-image render in its Android harness. Treat this as an implementation requirement to resolve, not evidence that EPUB.js is already fully compatible.

## Physical and browser verification

### Test environment and storage

- Physical Moto G Power (2026), Android 16, ARM64, Chrome 158.0.8127.107.
- Removable volume `/storage/FF72-BBDE`, exFAT; device storage inspection reported about 461 GiB total and 55 GiB free. Test files were placed beneath Termux's app-specific external-storage path on this volume, not the internal N.O.M.A.D. runtime.
- Termux could read and serve those task-created files. Android shared-storage/scoped-storage access remains permission-mediated: the app-specific external directory is accessible; arbitrary `/sdcard/Download` content was not accessible to Termux under the current permission state. No Android permissions or storage setup were changed.
- Android Wi-Fi and mobile data radios were disabled for localhost cold-cache tests. A fresh Chrome load of PDF.js and EPUB.js from `127.0.0.1` succeeded with cache disabled/cleared and no off-origin browser resource entries. Wi-Fi and mobile-data settings were restored afterward; the Wi-Fi association returned to `Amstel 1600 5GHz` at `192.168.50.54`. Auto-rotate was restored to enabled and rotation to its prior value.
- Mac Chrome loaded the temporary service over the phone's LAN address. The service used `Cache-Control: no-store` and a restrictive CSP (`connect-src 'self'`); the requests observed for tested reader resources were same-origin. This is browser-level external-request blocking, not a WAN-isolated router test.

### PDF results

- Text PDF (2.1 KiB): three pages; selectable text, outline Parts 1–3, search for “blue lantern” (1/1 match), next-page navigation and zoom passed on Android. Search, navigation and 140% zoom also passed in Mac Chrome.
- Scanned PDF (52.9 KiB): both image pages rendered on Android. No OCR was added or evaluated.
- Large image-heavy PDF (108,034,478 bytes / about 103 MiB): three pages rendered on Android and Mac Chrome. The phone server log recorded 15 requests for this test file, including successful 206 Partial Content range responses. The PDF viewer therefore read ranges instead of requiring a complete file transfer before display.
- On Android, the small PDF became interactive in under a second; the scanned PDF's observed browser resource timing was about 116 ms. The large PDF's first page appeared after roughly 3.5 seconds in the observed run. These are single-run browser observations, not controlled performance benchmarks.
- The generated PDF contained a JavaScript action. When opened through the actual assessment wrapper, `enableScripting` was false, one page rendered, no script marker appeared, and no off-origin resources were requested.

### EPUB results

- Standard three-chapter EPUB (4.9 KiB) and illustrated four-chapter EPUB (7.4 KiB) opened in Android Chrome over localhost with radios disabled. Chapter text, TOC entries, next-chapter navigation and persisted reading position were observed.
- Mac Chrome over LAN verified four TOC entries, chapter navigation, font increase, sepia theme, reload and restored reading position.
- The EPUB assets loaded locally and the browser had no off-origin resource entries. However, embedded image rendering was not confirmed. Browser/server logs contained requests for `/OEBPS/...` paths from the test harness rather than resolved archive blob URLs. The synthetic fixture was corrected once its relative path problem was identified; the corrected Android run still did not produce a visible image, so this remains an open compatibility issue for 5F.2. Do not claim illustrated EPUB support as verified from this assessment.
- EPUB.js generally parses the complete EPUB ZIP in browser memory. No decompression-bomb or near-device-memory stress test was performed; establish compressed-size, entry-count and expanded-size limits before loading untrusted books.

### Layout, fullscreen, and resources

- Android portrait browser viewport was 443 CSS px wide with document width 443 px. Forced landscape rendered at 933 CSS px wide, also without horizontal overflow. The EPUB pane fit its container in both orientations.
- An actual Android screen tap entered browser fullscreen; the full reader remained present and the fullscreen viewport had no horizontal overflow. Mac automation's Fullscreen API call returned `TypeError: not granted`, so fullscreen was not accepted on Mac.
- PDF.js static viewer bundle occupied about 12 MiB including viewer, `pdf.mjs`, worker, fonts, locales, wasm decoders and UI images. EPUB.js plus JSZip and the assessment shell occupied about 368 KiB.
- Android Chrome PSS was about 333 MiB before reader testing and 356 MiB afterward; `MemAvailable` after testing was about 2.15 GiB on a 7.84 GiB device. These readings include other Chrome tabs and are not isolated reader peaks. No thermal instrumentation or single-document peak sampling was done.

## Security, privacy, and licensing requirements

- Treat PDFs and EPUB ZIP contents as hostile. Keep PDF.js current; explicitly set `enableScripting: false` even though the tested build defaulted to disabled in the wrapper. PDF.js discloses CVE-2026-16633 / GHSA-hq66-cqwq-w95j: affected versions with scripting enabled and no CSP allowed script execution; patched upstream at 6.2.108. Apply a strict HTTP CSP independently of any viewer meta policy.
- Isolate EPUB chapter documents in a sandboxed frame without script permission. Serve local archive resources through validated blob URLs or another same-origin-safe mapping. Block network navigation/resource fetches from document content; permit external links only through an explicit safe action. Do not give document frames access to application APIs, sessions, credentials, or privileged origins.
- Reject unsafe archive entry paths, cap compressed and expanded sizes, entry count and per-entry size, and avoid materializing every image or chapter simultaneously. Keep reading-position and metadata writes separate from the original files.
- Preserve all upstream license, copyright, font and localization notices. Review any standard fonts or decoder assets included by PDF.js separately before shipping.
- No user documents were modified. All temporary files were generated test fixtures. No permanent service, package or N.O.M.A.D. content/configuration was changed.

## Storage and proposed integration architecture

1. Add a Books & Documents service card through the global service-card registry and ordering store; expose management through Settings and the existing Storage categories.
2. Discover configured internal and removable storage roots incrementally. Store stable document metadata, cover/thumbnail references and reading position in SQLite. Retain records and mark a volume unavailable when removable storage disconnects.
3. Serve documents through an authorized route rooted at configured Books/Documents directories, rejecting traversal and symlink escapes. Stream/range-serve PDFs without whole-file buffering. Open EPUBs locally and lazily; resolve chapter resources inside the EPUB archive rather than copying the source file.
4. Keep all reader libraries, workers, fonts, locales and image decoders local. Use cache versioning/fresh document URLs while avoiding stale HTML viewer shells. Support ordinary localhost and LAN HTTP without requiring SharedArrayBuffer, COOP/COEP or a secure context for the tested workflows.
5. Provide a unified library with PDF/EPUB type and storage filters, title/author/filename search, cover grid/list, recent documents and reading-position restore. Cache thumbnails and metadata in the database/cache, not the original archive.

### Recommended implementation gates for 5F.2

- Fix/confirm EPUB.js archive replacement and render a known-good EPUB with images, stylesheet, fonts and internal links on both Android and Mac, with all assets local and external requests blocked.
- Test compressed/expanded archive limits and a large illustrated EPUB on the Moto.
- Preserve original document files on SD/internal storage and verify range reads from configured roots.
- Run a cold-cache offline test after installing the static assets; verify PDF worker, EPUB scripts, fonts, locale and wasm assets are local.
- Keep history as a single position per document unless separately approved; do not add unrelated features.

## Cleanup and outcome

The temporary service bound only to `127.0.0.1` and the phone Wi-Fi address on port 43821, and was accessed from the Mac through a temporary ADB forward. After testing, the service stopped, the task-only assessment folder and helper files were removed, the port forwards were removed, and network/rotation settings were restored. No Android app permission or user content was changed.

Milestone 5E Offline Music Player is deferred. Milestone 5F.1 compatibility assessment is complete and documented. Do not begin 5F.2 until this report is reviewed.

## Sources

- [PDF.js releases](https://github.com/mozilla/pdf.js/releases) — v6.5.438 release and signed artifact.
- [PDF.js security advisory GHSA-hq66-cqwq-w95j](https://github.com/mozilla/pdf.js/security/advisories/GHSA-hq66-cqwq-w95j) — affected/patched versions and mitigations.
- [EPUB.js releases](https://github.com/futurepress/epub.js/releases) and [API documentation](https://github.com/futurepress/epub.js/blob/master/documentation/md/API.md) — current tagged release and archived-resource replacement options.
- [Foliate-js repository](https://github.com/johnfactotum/foliate-js) — supported formats, memory approach, license and stability warning.
