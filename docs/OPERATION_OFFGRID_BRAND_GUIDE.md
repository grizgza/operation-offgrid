# Operation OFFGRID brand guide

## Approved identity

- **Project:** Operation OFFGRID
- **Descriptor:** Digital Basecamp
- **Tagline:** Always Operational.
- **Approved mark:** Master Logo v1.0
- **Logo stack, top to bottom:** `OPERATION` / `OFFGRID` / `DIGITAL BASECAMP`

The tagline is separate from the logo. Preserve the supplied mark's typography, proportions, spacing, compass emblem, segmented square frame and sandstone lower-right corner. Do not reverse the word order, add arrow flourishes or decorations, substitute type, or reinterpret the mark. The user supplied dark and light Master Logo v1.0 images after the initial audit. Their originals are preserved in `admin/resources/branding/source/`, with exact byte-for-byte copies in `admin/public/branding/`. Do not use the existing N.O.M.A.D. badge as a substitute.

## Design direction

Use a modern, professional outdoor-inspired interface: muted olive and sandstone accents, dark forest/charcoal-green surfaces, warm cream text, subtle topographic contours, geometric layouts, restrained radii, consistent spacing, small transitions and clear accessible status indicators. Avoid camouflage, distressed or martial styling, neon, excessive gradients and decoration that competes with controls. All textures and fonts must be bundled locally; no runtime CDN is permitted.

### Approved palette

| Semantic role | Dark mode | Light mode |
| --- | --- | --- |
| Primary / Field Olive | `#A4AA72` | `#58633D` |
| Secondary / Sandstone | `#C5B89A` | `#8B7854` |
| Page background | `#1C2019` | `#F0EDE4` |
| Card background | `#292D23` | `#FAF8F1` |
| Elevated surface | `#343B2C` | `#E5E1D4` |
| Primary text | `#E8E2D3` | `#292D23` |
| Secondary text | `#B5B8A5` | `#626855` |
| Muted text | `#929881` | `#73786B` |
| Borders | `#444C39` | `#D2CEBF` |
| Coyote Brown | `#7A5E3B` | `#7A5E3B` |
| Blaze Orange | `#D08A3B` | `#A65D20` |
| Success | `#91B47A` | `#416D35` |
| Warning | `#D8B264` | `#926817` |
| Error | `#D77C70` | `#A63D32` |
| Information | `#8CA9B5` | `#416B7D` |

Contrast spot checks of the supplied colors: dark primary text on the page background is 12.8:1; dark secondary is 8.16:1; dark muted is 5.54:1. Light primary is 12.01:1 and light secondary is 4.94:1. Light muted on the page background is 3.88:1, so use the tested secondary text shade for small essential text. Light Sandstone on a white card is 4.27:1; use a darker sandstone derivative for small text and white foreground only on a tested darker action surface. Cream text on the dark Field Olive is only 1.9:1; use a dark foreground on that accent or a tested darker button treatment. White/cream on light Field Olive is approximately 6.05:1. RB.2 must validate text, controls, focus rings and status states over their actual surfaces; status must not rely on color alone.

## Existing theme and integration architecture

The single shared theme stylesheet is `admin/inertia/css/app.css`; Tailwind v4 semantic tokens are declared in its `@theme` block and overridden by `[data-theme="dark"]`. `ThemeProvider`/`useTheme` expose `light` and `dark`. The preference is stored in browser local storage under `nomad:theme` and synchronized as the `ui.theme` setting. A pre-hydration script sets the saved appearance before React renders, defaults fresh installs to dark, and maps the legacy “Night Ops” preference to dark; “Day Ops” values map to light. No system appearance auto-switch was added. RB.2 uses this existing provider and token namespace.

RB.2 contrast adjustments: the guide's light muted value (`#73786B`) is 3.88:1 on the page background, so essential small muted text uses the approved secondary shade (`#626855`). Sandstone (`#8B7854`) remains the accent, while the darker `#71603F` action derivative is used with white button text. Dark-mode olive actions use a dark foreground. Shared success, warning, error and information controls use explicit foreground tokens. These pairings are covered by the focused contrast test; retain both text/icon labels and color for status.

Use semantic roles (page, card, elevated, border, primary/secondary/muted text, interactive accent, focus and status) as the interface contract. Replace scattered hard-coded brand colors incrementally, beginning with shared shell components and application pages. Preserve each service's own non-brand colors where they convey data or upstream identity.

## Component inventory and rebranding scope

The current shared shell is in `admin/inertia/layouts/AppLayout.tsx`, `SettingsLayout.tsx`, `DocsLayout.tsx` and `MapsLayout.tsx`; sidebar, footer, chat and loading treatments are shared components. The current Command Center and Settings sidebar use `/project_nomad_logo.webp`; the root home page also presents a separate Command Center heading. The theme toggle is shared in the sidebar/footer. Reuse these seams rather than creating page-specific visual systems.

| Area | Current source / inventory | RB.2–RB.5 direction |
| --- | --- | --- |
| Shared shell, headers, sidebar, footer, chat and loader | `AppLayout`, `StyledSidebar`, `Footer`, `ChatSidebar`, `BouncingLogo`, shared theme-aware `BrandLogo` | RB.3 uses supplied local dark/light lockups, OFFGRID title, footer identity and responsive navigation; preserve navigation and AI chat behavior. |
| Dashboard/service cards | `pages/home.tsx`, `DashboardServiceCard`, `dashboard_card_registry.ts`, custom card components | RB.3 adds shared tokenized surfaces and actual status presentation; persisted mixed ordering, destinations, availability and custom card choices remain unchanged. |
| Authentication | `/login` is minimal HTML emitted by `AdminController`; CSP is restrictive and page is `no-store` | Brand within the self-contained HTML/CSS without adding external fonts/scripts or weakening CSP, CSRF or session handling. |
| Page title, browser metadata and install identity | `inertia_layout.edge`, `app.tsx`, `admin/public/site.webmanifest`, current favicon/Apple touch PNGs | Use OFFGRID display name, descriptor, theme colors and supplied mark-derived icons; keep all files local. Do not add service workers or aggressive caching. |
| Errors and empty/loading states | `pages/errors/not_found.tsx`, `server_error.tsx`, service-specific empty states, `BouncingLogo` | RB.3 brands shared 404/server-error and loading views; RB.4 continues with service-specific states. |
| Settings and native pages | `pages/settings/*`, `offline-translator.tsx`, `documents.tsx`, `notes.tsx`, and other Inertia pages | Migrate to shared tokens and spacing; preserve forms, permissions, APIs, process controls and device behavior. |
| Offline Maps | `MapsLayout`, `pages/maps.tsx`, MapLibre and saved map styles | Brand N.O.M.A.D. chrome and controls. Preserve map style palettes, controls, PMTiles schemas and offline assets. |
| AI Assistant | `pages/settings/models.tsx`, chat components and model APIs | Theme native controls with shared tokens; keep runtime, chat API, model files and Ollama/remote/Docker compatibility. |
| Translation | Offline Translator and language-pack management | Apply shell tokens; preserve local client-side processing, workers, privacy text and offline assets. |
| Books & Documents | PDF.js and Foliate-based reader inside native library | Brand library chrome; keep upstream reader controls and licenses intact. Scope reader-theme adaptation to supported customization surfaces. |
| Notes | Native Notes list/editor and MDXEditor | Theme app chrome through shared tokens and use the editor's supported theme API; retain editor license and functionality. |
| Copyparty / File Sharing | Loopback Copyparty behind N.O.M.A.D. gateway | Keep upstream file manager identity and notices. Prefer branded N.O.M.A.D. entry, Settings and wrapper chrome; investigate supported skinning before scoped CSS; do not fork its UI. |
| Kiwix / Information Library | Existing native Kiwix browser interface and N.O.M.A.D. Settings wrapper | Preserve Kiwix identity, collection/search/reader workflow and license; brand only the surrounding N.O.M.A.D. integration unless Kiwix exposes an appropriate supported theme. |
| EmulatorJS / Retro Gaming | Native library and player wrapper around pinned EmulatorJS | Theme the N.O.M.A.D. library/player controls and wrapper; preserve the verified player, Start Game, fullscreen and touchscreen fixes. Retain EmulatorJS/core credits and trademarks. |
| CyberChef / Data Tools | Local static upstream app and N.O.M.A.D. route/settings wrapper | Theme the wrapper and use supported configuration where possible; preserve the CyberChef interface identity, upstream attribution and offline files. |

Existing local license files are under `admin/resources/native/` for Copyparty, CyberChef, Maps, PDF.js, Foliate and Bergamot; EmulatorJS includes its bundled license/metadata; Kiwix, map data, Libretro artwork, translation models and other content have separate notices or rights. Before RB.5 closeout, reconcile the live integrations against all shipped notices and distinguish software licenses from data/artwork rights. `settings/legal.tsx` currently lists Kiwix, Kolibri, Ollama, CyberChef, FlatNotes, MDXEditor and Qdrant, but does not yet cover every component now integrated by the native fork.

## Logo and local asset rules

The existing public assets are a Project N.O.M.A.D. WebP badge plus PNG favicons (16, 32, 180, 192 and 512 px), including a duplicate-named 512 px copy, and a `site.webmanifest`. These are legacy assets, not the approved Master Logo. The user supplied dark and light 2172 × 724 RGB PNG lockups; exact copies are staged at `admin/public/branding/operation-offgrid-dark-full.png` and `operation-offgrid-light-full.png`. Their source and public-copy SHA-256 hashes are recorded in `admin/resources/branding/source/README.md`. They have opaque contour backgrounds, so no transparent mark, compass crop, favicon or square app icon is derived in RB.1. Use the full logos as local assets with CSS sizing; request a separately approved transparent/vector emblem before generating faithful compact icons. Preserve aspect ratio and compare any future derivatives against the originals. The tagline is not present in the supplied lockups and should remain separate.

RB.2 implementation and remaining migration scope are recorded in [the design-system report](MILESTONE_RB2_DESIGN_SYSTEM.md). Shared first-party controls and common app chrome now consume semantic surface, text, action, border, focus, status, radius and motion tokens. Existing `desert-*` Tailwind names remain compatibility aliases while individual screens migrate. Embedded third-party content remains protected from broad recoloring. Supported interface chrome may use documented native theme APIs or app-owned scoped styling: Copyparty has a gateway-served local skin, PDF.js viewer chrome follows the app theme in its same-origin frame, and MDXEditor chrome/portals use its public theme variables. EmulatorJS game content, PDF/EPUB document content, Kiwix archived websites, CyberChef internals, and map cartography retain their own presentation. Details and limitations are recorded in the [RB.4C report](MILESTONE_RB4C_THIRD_PARTY_INTERFACES.md).

RB.3 Command Center, shared branding and navigation changes are recorded in [the RB.3 report](MILESTONE_RB3_COMMAND_CENTER.md). The approved opaque lockups are used intact; no derivative marks were introduced. Individual service-page restyling remains in RB.4.

## Compatibility and identifiers

The visual refresh must not rename/migrate `NOMAD_HOME`, `NOMAD_ENV_FILE`, `NOMAD_ENV_*` settings, database files/tables/records, service IDs, routes/APIs, storage folders/assignments, Termux process names, install paths or repository paths. Keep the interface functional on Android localhost and ordinary LAN HTTP, with no internet dependency. Preserve authentication, CSRF, host validation, LAN rules, local storage preferences, offline behavior, current service card order and all user data. UI brand strings and visual assets can change; operational identifiers cannot.

## Upstream attribution

The repository's root `LICENSE` matches the upstream Apache License 2.0 and states Copyright 2024–2026 Crosstalk Solutions LLC. The [upstream repository](https://github.com/Crosstalk-Solutions/project-nomad) also identifies Apache-2.0. Preserve the full license, copyright and attribution notices. Under Apache 2.0 redistribution, retain the license, mark modified files with prominent change notices, retain relevant copyright/patent/trademark/attribution notices, and carry forward relevant notices if an upstream `NOTICE` file is present. Apache 2.0 does not itself grant trademark rights; identify the project as a fork to explain origin without implying endorsement or ownership of third-party marks.

Recommended public acknowledgment for RB.5:

> Operation OFFGRID is a native Android and Termux fork derived from Project N.O.M.A.D., originally developed by Crosstalk Solutions. This fork has been adapted and extended for its supported environments. Project N.O.M.A.D. and integrated third-party components retain their applicable licenses, credits and product identities.

Review this wording and component notices before release. Keep it distinct from the approved logo and tagline.
