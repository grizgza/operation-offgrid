# RB.4A — First-party service interfaces

**Status:** Complete on macOS; Android deployment is deferred to RB.6.
**Baseline:** `da4bd06` on `modernize-termux`.
**Scope:** Presentation updates for Retro Gaming, Books & Documents, Notes, and Offline Translator.

## Changes

Added shared service-page components for page headings, toolbars, empty states, and service status badges. Books & Documents, Notes, and Offline Translator now use these patterns and the OFFGRID semantic palette. Notes' editor wrapper uses scoped semantic styling. Retro Gaming's library and player wrapper palettes now use the approved tokens while retaining console art, emulator core behavior, input mappings, fullscreen behavior, and the existing player controls.

The service page layouts retain their existing routes, APIs, database behavior, storage assignments, editor configuration, document-reader preferences, translation worker, and EmulatorJS runtime. No service process, dependency, server configuration, content, or database schema was changed. Reader and editor content retain their own appropriate display treatment; the changes do not attempt to recolor imported documents or third-party application interfaces.

The temporary static review page is [rb4a-preview.html](../admin/public/rb4a-preview.html) while the local preview server is running at `http://127.0.0.1:4173/public/rb4a-preview.html`. It provides page and dark/light theme selectors for the four representative surfaces. It is a hand-authored visual approximation using the compiled theme and Retro Gaming styles, not the authenticated Inertia application; controls on the mock pages are not wired to service behavior. The preview file is temporary and is not part of the release commit.

## Verification

- Focused RB.4A tests: 3 passed.
- TypeScript typecheck: passed.
- Production build: passed.
- `git diff --check`: passed.
- Browser visual review: dark and light palettes, representative page compositions, and responsive structure reviewed at 360, 390, 768, 1024, 1440, and 1920 CSS pixels. The preview document did not exceed its CSS viewport width in the measured views. These checks are static visual review, not end-to-end interaction tests of the authenticated pages.
- Android deployment and physical-device review: not performed; reserved for RB.6.

## Styling boundaries and remaining hardcoded styles

The app theme stylesheet remains the authority for shared OFFGRID colors. Service page shell elements now use reusable components and semantic tokens. Some local styling remains intentionally specific: the Notes rich-text editor depends on MDXEditor class structure; PDF.js and Foliate retain reader-specific controls and document presentation; EmulatorJS core canvas, touchscreen input layout, and upstream settings remain isolated behind its wrapper. These surfaces were not broadly overridden because doing so could affect editing, reading, or game controls. Imported artwork and document content retain their original colors. Future RB.4B work can audit remaining first-party pages and supported upstream theming surfaces individually.

## Review artifacts

The preview is kept open in the Codex in-app browser for review. No screenshot files were committed: the captures were browser-session output rather than stable repository artifacts, and the preview itself is explicitly temporary. The preview can be reopened at the local URL above while the temporary server is active.

## Next steps

RB.4B covers remaining service surfaces. RB.6 remains the approved gate for Android deployment and device visual verification. No 5C.4, 5C.5, or other deferred milestone was started by this work.
