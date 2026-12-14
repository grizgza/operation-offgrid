# Milestone RB.1 — Branding audit and asset preparation

**Scope:** inventory and planning only. No application styling, display names, runtime identifiers, Android content or device settings were changed. No visual change was deployed.

## Findings

### Identity and asset inventory

- Existing product display strings appear in `admin/inertia/app/app.tsx`, `admin/resources/views/inertia_layout.edge`, shared page `<Head>` titles, dashboard headings, Settings/Docs sidebars, footer, chat UI, legal/support text, error pages and installation/update messaging.
- `admin/inertia/layouts/AppLayout.tsx` owns the main dashboard header; `StyledSidebar`, `Footer`, `ChatSidebar` and `BouncingLogo` repeat the current Project N.O.M.A.D. mark and/or title.
- Administrator sign-in is inline static HTML from `admin/app/controllers/admin_controller.ts`, not a React page. It has a restrictive CSP, CSRF field, `no-store` response and request throttling; future branding must keep that security behavior and remain self-contained.
- Browser/PWA identity is defined in the Edge layout and `admin/public/site.webmanifest`: current page/app name, theme color, Apple web-app name, 16/32/192 PNG favicon links and 180px touch icon. Public PNGs also include a 512px app icon and a duplicate `favicon-512x512 - Copy.png`.
- `admin/public/project_nomad_logo.webp` is the current legacy badge: radio/device graphic in a hexagonal shield, with Project N.O.M.A.D. lettering. It is not Master Logo v1.0 and must not be substituted for it.
- The root and admin npm manifests currently identify packages as `project-nomad` and `project-nomad-admin` and declare `ISC`, while the repository `LICENSE` and upstream license are Apache 2.0. Treat this as an RB.5 legal/metadata reconciliation item; do not rename packages or infer that package metadata supersedes the root license during RB.1.
- A fading full-screen loading image uses that same legacy mark. Error and empty states are mostly local Inertia/React components; branding should use shared tokens and icons rather than custom per-page decoration.
- After the initial audit, the user supplied the dark and light Master Logo v1.0 PNGs. Both source files are preserved byte-for-byte in `admin/resources/branding/source/`; exact full-logo copies are in `admin/public/branding/`. They are 2172 × 724 opaque RGB images, and the source/public SHA-256 hashes are recorded in the source README. No separate usage license was supplied; the user approved these files for this project.

### Theme and colors

There is one current theme authority: `admin/inertia/css/app.css`, Tailwind v4 semantic color tokens and `[data-theme="dark"]` overrides. `ThemeProvider`/`useTheme` implement `light` and `dark`; browser preference `nomad:theme` is synchronized to the existing `ui.theme` setting. The dark appearance is labeled “Night Ops.” Recommendation: keep this architecture and both persistence paths, map the approved OFFGRID palettes into the present semantic roles in RB.2, and retain Night Ops as a recognized label/alias during any UI label transition.

The current CSS uses the older `desert-*` palette and mixes a semantic token layer with direct utility colors and component-specific hex values. The supplied palette contrast spot checks show good primary/secondary text pairings but the light muted text is 3.88:1 on the page background, and cream text on dark Field Olive is 1.9:1. RB.2 should use the approved values for their intended roles, select contrast-safe foregrounds, and test actual status, focus and disabled surfaces.

### Integration styling boundaries

- **Kiwix:** native Kiwix reader/search UI; theme N.O.M.A.D. entry/settings wrapper and use a supported Kiwix option only after verification.
- **Copyparty:** existing upstream web file manager behind the local N.O.M.A.D. gateway; preserve its identity, file UX and license; prefer wrapper/context styling over a fork.
- **EmulatorJS:** brand the native library and N.O.M.A.D. player wrapper; preserve the pinned runtime and Start Game/fullscreen/touch controls. Avoid replacing core UI/controls.
- **CyberChef:** local bundled upstream application; use its supported configuration or wrapper, retain GCHQ branding/credit and license.
- **AI Assistant:** native React/Command Center pages can consume global tokens; keep chat/model APIs and local/Docker/remote backend behavior.
- **Offline Maps:** brand surrounding controls and layouts; retain map cartography/style colors, MapLibre UI semantics and all local PMTiles assets.
- **Translation:** native Offline Translator and settings can use shared tokens; keep the local worker/model architecture and privacy wording.
- **Books & Documents:** brand the library and reader chrome; isolate any PDF.js/Foliate theme adjustments from upstream reader controls and attribution.
- **Notes:** use shared shell tokens plus MDXEditor-supported theme behavior; do not fork the editor.

This keeps third-party names and notices intact, avoids a second theme system, and makes clear that wrapper branding is not a claim that an upstream application itself was visually rebranded.

### Compatibility-sensitive identifiers

The visible N.O.M.A.D. brand and browser metadata are presentation concerns. RB must not rename or migrate runtime/data identifiers: `NOMAD_HOME`, `NOMAD_ENV_FILE`, related environment variables, `project-nomad` package/repository identifiers, Termux install paths, process/service IDs, API routes, database names/tables/records, configured content directories, storage location IDs or assignments. This is especially important for installed Android profiles and cross-version database/config loading.

### License and attribution review

The root `LICENSE` is Apache License 2.0 and the copy in the upstream Crosstalk Solutions repository confirms the same license and Copyright 2024–2026 Crosstalk Solutions LLC. Apache 2.0 redistribution requires retaining the license and relevant notices, clearly marking modified files, and preserving applicable attribution; it does not grant permission to use licensor trademarks. The repository README already links the original Project N.O.M.A.D. repository and identifies Apache 2.0, but the current legal page is not a complete inventory of newer integrations. The root/admin package manifests currently declare ISC, which RB.5 should reconcile with the actual file-level/repository license before changing package metadata. RB.5 should acknowledge this as a fork/adaptation and reconcile all currently bundled service, library, artwork, model and content notices. Preserve third-party product names and local notices.

Recommended acknowledgment is in [the brand guide](OPERATION_OFFGRID_BRAND_GUIDE.md). It explicitly attributes the origin and does not imply that Operation OFFGRID independently created all upstream software.

## Deliverables and state

- [Operation OFFGRID brand guide](OPERATION_OFFGRID_BRAND_GUIDE.md): identity, exact palettes, theme mapping, component/integration inventory, compatibility and attribution rules.
- [Rebranding plan](REBRANDING_PLAN.md): RB.1–RB.7 sequence and exit gates.
- `admin/resources/branding/`: source/derived asset organization scaffold and provenance rules.
- Roadmap and project status updated with the RB sequence, prepared full-logo assets and the remaining emblem/icon dependency.

The two full-logo asset pairs are staged unchanged; no image has been converted, traced, cropped or redrawn. A transparent/vector emblem remains required for faithful compact icons. No RB.2 work or Android deployment was performed.

## Readiness for RB.2

**Ready for theme architecture and token implementation.** Full dark/light lockups are available for shared-header planning. The current theme persistence, shared shell and local integration seams are understood. RB.2 should start with semantic token mappings and contrast/accessibility verification; compact icon exports can follow when a faithful transparent/vector emblem is available. Keep RB.7 deferred until user approves public repository/release identity changes.
