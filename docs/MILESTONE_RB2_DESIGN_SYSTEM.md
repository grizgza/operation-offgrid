# Milestone RB.2 — Global design system and dark/light themes

**Status: implementation complete on macOS; Android deployment deferred to RB.6.**

## Implementation

RB.2 establishes `admin/inertia/css/app.css` as the single semantic token source using the existing Tailwind v4 theme and `data-theme` mechanism. It defines page/card/elevated surfaces, primary/secondary/muted text, olive and sandstone accents, readable action foregrounds, borders, status colors, focus rings, typography, control/card radii, panel shadows, content/control spacing and transition timing. Existing `desert-*` utility names remain aliases so unmigrated first-party screens continue to work.

The pre-hydration theme script applies the saved theme before React paints. Fresh installs default to dark; saved `light` and `dark` preferences remain effective, with legacy Day Ops values mapped to light and Night Ops values mapped to dark. The existing `nomad:theme` local-storage key and `ui.theme` setting update are retained. Theme changes apply immediately, and the page theme color follows the selected palette. No operating-system appearance auto-switch or new theme provider was introduced.

Shared first-party UI migrated to tokens includes buttons, modal, section header, sidebar, theme toggle, footer, switches, alerts/notifications, progress displays, category/collection cards, information cards, tables, chat chrome, and selected dashboard/settings/document pages. Default form surfaces, placeholders, disabled controls and visible keyboard focus are defined centrally. A reduced-motion media rule respects user preferences. Optional topographic contour assets are local SVGs, theme-specific, and applied only through an opt-in utility; no remote font, image or runtime dependency was added. Third-party application documents are not targeted by broad selectors.

### Contrast choices

- Light muted text uses `#626855` rather than the guide's `#73786B` for essential small text because the latter measures 3.88:1 on the page background.
- Light buttons use a darker sandstone action surface (`#71603F`) with white foreground instead of placing white text on the lighter accent.
- Dark olive actions use a dark foreground rather than cream text on dark olive.
- Status and focus foreground/background pairs are checked by the RB.2 test at WCAG AA 4.5:1 for normal text.

## Verification

- Focused test: `node ace test unit --files=tests/unit/offgrid_theme.spec.ts --no-assets` — **3 passed**. It covers palette and contrast pairs, theme preference normalization/pre-hydration, local contours, reduced motion, focus/control defaults and third-party selector scoping.
- TypeScript typecheck: passed.
- Production Vite build: passed. Vite notes that public contour URLs remain runtime-resolved; both files were served successfully from the local preview. Existing large-chunk notices remain.
- Mac Chrome visual review: shared representative UI in light and dark at **360, 390, 768, 1024, 1440 and 1920 px**. In all 12 theme/width combinations, document width did not exceed the viewport. Mobile collapsed the desktop sidebar; the larger desktop layout displayed it. Buttons, form fields, alerts, progress, cards and dialog surfaces remained within the viewport. Keyboard tab focus showed a 3 px visible outline. The preview loaded its stylesheet and contour images from localhost only.
- `git diff --check`: passed.

The review screenshots were captured and inspected in the live Chrome session; they were not retained as repository image artifacts. This is a macOS browser review, not physical Android/iPhone verification. Android deployment and device review remain in RB.6.

## Remaining scope

RB.2 provides a shared foundation, not a wholesale restyle of every page or embedded service. `desert-*` aliases and some page-specific colors remain during the staged migration. Maps may retain data-oriented map colors, and distinct upstream interfaces (Copyparty, Kiwix, CyberChef, EmulatorJS, document readers) remain scoped to their own styling. RB.3 covers the Command Center/navigation/card identity; RB.4 covers page and service-wrapper consistency. The approved logo lockups have opaque backgrounds, so no guessed compact emblem or icon was generated.

No Android deployment was performed. No service behavior, card ordering, application data, service settings, storage assignment, runtime identifier, authentication or LAN policy was changed.
