# RB.4C — Operation OFFGRID Third-Party Interface Integration

## Scope and outcome

RB.4C audited the pinned interfaces and applied OFFGRID styling only where a documented, local extension point was available. Upstream bundles, product identity, application behavior, route security and licensing files remain intact. The Copyparty skin is served by N.O.M.A.D. through its existing protected same-origin gateway. The PDF.js viewer now follows the selected N.O.M.A.D. theme through its same-origin frame. Other interfaces keep their existing supported native theme controls or already-scoped wrapper styling.

## Integration audit

| Interface | Installed/pinned version | Supported styling and configuration | RB.4C result and boundary |
| --- | --- | --- | --- |
| Copyparty | SFX 1.20.29, SHA-256 pinned in `native_copyparty_service.ts` | Official `--theme` and `--css-browser` options; browser CSS variables and theme classes are the supported styling seam. | Added app-owned OFFGRID color-variable stylesheet through `--css-browser`. It honors Copyparty's light theme class and is fetched through `/file-manager`, under the normal auth, host, origin and LAN checks. No user volume or arbitrary file path serves the skin. Upgrades remain compatible as long as the supported option and CSS variables remain available; recheck them when changing the pinned release. Copyparty remains MIT; its upstream license is preserved. |
| EmulatorJS | 4.2.3; upstream archive hash verified | `EJS_color` and documented launch configuration; N.O.M.A.D. owns local player/library wrapper CSS. | Existing wrapper already uses OFFGRID theme tokens and scoped controls. Upstream game menu/core assets are left intact. Recheck against the pinned configuration when upgrading. Upstream GPL-3.0 and bundled core notices remain. |
| MDXEditor | 4.3.4 | Official `dark-theme`/editor class hooks, public CSS classes and Radix CSS variables. | Existing Notes integration applies scoped semantic token styling and the supported dark-theme class. Editor content/toolbar remains upstream-generated. MIT license retained. |
| PDF.js | Reader runtime 6.5.438; separate thumbnail dependency is `pdfjs-dist` 5.4.296 | Local same-origin viewer DOM/CSS and public CSS custom properties; viewer and worker are served from pinned local files. | Added runtime token synchronization to the local reader frame. It uses N.O.M.A.D. semantic colors and changes on app theme updates; no upstream viewer CSS or JavaScript edits. Same-origin frame and restrictive PDF CSP remain. Apache-2.0 and bundled notices retained. |
| Foliate-js | Vendored snapshot `f2752fb8754f` | `renderer.setStyles` and public reader APIs. | Existing reader uses this styling hook for explicit light, dark and sepia reading modes and font sizing. The reader's own theme is user-controlled so it is not overridden by app-shell theme changes. MIT and nested dependency notices retained. |
| Kiwix | Native `kiwix-tools` package; runtime-reported version, not pinned by the app | `kiwix-serve` has a `--customIndex` option; stock frontend assets live under `/skin`. No general supported theme/CSS injection option was identified for this deployment. | Kept the upstream content/catalog browsing interface and Kiwix identity. Diagnostics stay in Settings. No iframe CSS injection or upstream patch was introduced. The installed Termux package version remains the source of truth. Kiwix tools licensing/attribution remains in existing notices. |
| CyberChef | 11.7.0, release archive SHA-256 pinned | Native theme selector offers Classic, Dark, GeoCities and Solarized themes; preferences are maintained by the app. | Kept its native theme selector and GCHQ attribution instead of injecting theme code into its self-contained upstream page. The local same-origin integration and strict CSP are unchanged. Apache-2.0 notice retained. |
| MapLibre | 6.21.0 | Local CSS import and map-style JSON govern the map canvas; N.O.M.A.D. can theme surrounding controls. | Existing RB.4B wrapper styles MapLibre controls using scoped OFFGRID styles. Map/tile appearance remains controlled by the selected locally served style and data, not by a broad CSS override. License and Protomaps notices retained. |

The implementation follows the preferred customization order: native app theming for CyberChef and the EPUB reader, supported official options for Copyparty/EmulatorJS/MDXEditor, and same-origin scoped styling for PDF.js. No upstream source patch was necessary.

## Changes

- Added `admin/resources/native/copyparty/offgrid.css`, mapping Copyparty's documented theme variables to the OFFGRID olive, field and paper palette for dark and light modes.
- Enabled Copyparty's `--css-browser` hook with a fixed reserved path. The proxy controller serves only that fixed local asset after its existing access check, rejects other methods, and does not expose it through a shared storage volume.
- Synchronized PDF.js public color variables from the current N.O.M.A.D. semantic theme into its same-origin frame after initialization and when the selected theme changes.
- Added focused regression checks for the supported hooks and same-origin security boundary.

No runtime dependencies, external assets, CDN requests, new processes, upstream bundle edits or changes to user content/settings were added.

## Verification

Focused RB.4C tests passed (2/2), TypeScript typecheck passed, and the production build completed. Automated tests validate the integration hooks and security boundary. The Android design-system deployment/review remains in RB.6; this milestone does not claim physical Android visual acceptance. Copyparty's runtime theme CSS and the PDF frame theme need visual review in both modes during RB.6.

## Licensing and attribution

The integrations continue to ship or install upstream components with their existing license and attribution files. No source was copied into the new CSS override. This milestone does not replace the RB.5 comprehensive legal notice reconciliation.

## Upstream references

- [Copyparty upstream project and documentation](https://github.com/9001/copyparty)
- [MDXEditor theming documentation](https://mdxeditor.dev/editor/docs/theming)
- [PDF.js getting started and viewer documentation](https://mozilla.github.io/pdf.js/getting_started/)
- [Kiwix `kiwix-serve` documentation](https://github.com/kiwix/kiwix-tools/blob/main/docs/kiwix-serve.rst)
- [MapLibre GL JS documentation](https://maplibre.org/maplibre-gl-js/docs/)
