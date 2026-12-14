# Operation OFFGRID rebranding plan

## Scope and sequencing

The approved visual identity is **Operation OFFGRID — Digital Basecamp**, tagline **Always Operational.**, using Master Logo v1.0. This track changes the visible brand in controlled stages while preserving the current native Termux architecture, offline behavior, service data, settings and public compatibility.

| Milestone | Priority / objective | Main work | Exit gate |
| --- | --- | --- | --- |
| **RB.1 — Branding audit and asset preparation** | High; current | Inventory visible identity, theme code, assets, integration seams and identifiers; record license obligations; prepare source/derived asset organization. | Audit, guide, plan and milestone report committed. Master Logo v1.0 dark/light source assets supplied and provenance recorded before final derivatives are accepted. |
| **RB.2 — Global design system and dark/light themes** | High; complete on macOS | Centralize approved colors as semantic tokens in the existing shared stylesheet; preserve `light`/`dark` preference persistence and map Night Ops; add accessible status/focus states and optional local topographic texture. | Contrast test, typecheck, production build and Chrome review in both themes at six widths passed. Android deployment remains for RB.6. See [RB.2 report](MILESTONE_RB2_DESIGN_SYSTEM.md). |
| **RB.3 — Command Center, navigation and service cards** | High; complete on macOS | Use the supplied full lockups in shared chrome; add OFFGRID dashboard intro, reusable service cards, status badges and tokenized navigation. | Typecheck, production build, focused regressions and six-width/two-theme Chrome review passed. Android deployment remains for RB.6. See [RB.3 report](MILESTONE_RB3_COMMAND_CENTER.md). |
| **RB.4A — First-party service interfaces** | High; complete on macOS | Apply shared tokens and reusable page components to Retro Gaming, Books & Documents, Notes, and Offline Translator. Keep integration-specific reader/editor/player surfaces intact. | Focused tests, build, typecheck and six-width/two-theme browser review. Android review remains in RB.6. See [RB.4A report](MILESTONE_RB4A_SERVICE_INTERFACES.md). |
| **RB.4B — AI, maps, settings and documentation interfaces** | High; complete on macOS | Apply the OFFGRID design system to AI chat, maps, Settings and Documentation, with responsive shared shells and scoped integration controls. | Focused tests, typecheck, production build and six-width/two-theme static responsive review passed. Live integrated browser review was unavailable because the local app server was not running. Android review remains in RB.6. See [RB.4B report](MILESTONE_RB4B_SYSTEM_INTERFACES.md). |
| **RB.4C — Third-party interface integration** | High; complete on macOS | Audit installed third-party interfaces and apply their native or documented local styling hooks while preserving upstream code, attribution, security and update paths. | Focused tests, typecheck and production build passed. Copyparty uses a protected `--css-browser` theme asset and PDF.js follows app theme in its same-origin reader frame. Other surfaces retain native controls or scoped styles. Physical review remains in RB.6. See [RB.4C report](MILESTONE_RB4C_THIRD_PARTY_INTERFACES.md). |
| **RB.5 — Project identity, documentation and attribution** | High | Update public/local documentation, legal notices, app titles/manifest/home-screen branding and contribution/release attribution. Reconcile all shipped software/content notices. | Clear fork acknowledgment; original Apache 2.0 and third-party notices retained; platform metadata and documentation agree. |
| **RB.6 — Android deployment and visual verification** | High | Stage and deploy an approved, rollback-safe release to the Moto; review phone/tablet/browser appearances, offline startup, home-screen installation, theme persistence and legacy content. | Physical Android review passes; all existing profiles, content, service settings, LAN/auth policy and offline behavior are preserved. |
| **RB.7 — Repository and public release identity** | Deferred until RB.1–RB.6 accepted | Review repository description/readme/release titles and distribution identity. Separate public metadata from internal runtime compatibility identifiers. | User-approved release identity; preserved license attribution; no incompatible internal rename/migration. |

## Asset workflow and dependency

Use only the user-approved Master Logo v1.0 as the source of logo shapes. The user supplied dark and light 2172 × 724 RGB PNGs; originals are preserved byte-for-byte in `admin/resources/branding/source/`, and exact full-logo copies are in `admin/public/branding/`. Their source/public hashes and dimensions are recorded in `admin/resources/branding/source/README.md`. The images have opaque contour backgrounds, so RB.1 does not remove backgrounds, crop the compass emblem or make square icons. Required future variants include a faithful compact header mark, favicon, Apple touch and 192/512 web icons once a suitable transparent/vector emblem is approved. Do not redraw, substitute or generate an approximation. The tagline is separate and absent from the supplied logo lockups.

## Design implementation strategy

1. Keep `admin/inertia/css/app.css` as the only global theme-token authority. Map the approved palette to current Tailwind semantic roles instead of adding another provider/system.
2. Preserve `nomad:theme` and the `ui.theme` app setting. Current `light`/`dark` values map directly; preserve Night Ops as the existing dark preference/alias until UI copy migration is accepted.
3. Replace semantic token values first, then migrate shared shell/layout components. Avoid unrelated page-by-page restyling before shared tokens are stable.
4. Review direct hex/rgb utilities and component-local styles, prioritizing visible shell, status/action/error surfaces and high-use native pages. Brand functional status with text/icons as well as color.
5. Keep upstream application frontends and their logos/credits where they are distinct products. Use supported options, N.O.M.A.D. wrappers and narrowly scoped overrides only when integration testing supports them.
6. Keep fonts, patterns, marks, metadata and CSS bundled locally. Ordinary HTTP, localhost, LAN and cold-cache offline loading must remain supported; no service-worker or cache-policy expansion is in this branding track.

## Compatibility and release gates

- UI display names, titles and static asset URLs may change in RB.2–RB.5.
- Internal runtime identifiers are out of scope: `NOMAD_HOME`, `NOMAD_ENV_FILE`, database path/schema/rows, service IDs and process names, APIs/routes, content storage paths, Termux installation paths and repository paths must remain byte-compatible unless a separately approved migration exists.
- Keep Docker and remote backends, native services, existing card order, authentication/CSRF/host/LAN rules, user-selected theme, storage assignments and all content.
- RB.6 must use the established backup/health-check/automatic rollback deployment process. Keep the installed Android runtime profile, ZIMs, PMTiles, ROMs/artwork, documents, translation/AI models, Notes, credentials and database untouched.
- Verify accessible contrast in both themes and status states, keyboard/focus behavior, screen-reader names, mobile safe areas and no horizontal overflow.
- Regression-check the existing local service interfaces and offline paths before claiming a complete rebrand. Do not claim a service UI was recolored when only its N.O.M.A.D. wrapper changed.

## Current state

RB.1–RB.4C are complete on macOS. RB.4C audited the third-party interfaces and applied documented hooks to Copyparty and PDF.js; other embedded applications retain upstream-native themes or the existing scoped N.O.M.A.D. wrappers. Focused tests (2 passed), typecheck and production build passed. Physical Android review of the updated interfaces remains in RB.6. A transparent/vector emblem remains a dependency for faithful compact icons and favicons. See [RB.1](MILESTONE_RB1_BRANDING.md), [RB.2](MILESTONE_RB2_DESIGN_SYSTEM.md), [RB.3](MILESTONE_RB3_COMMAND_CENTER.md), [RB.4A](MILESTONE_RB4A_SERVICE_INTERFACES.md), [RB.4B](MILESTONE_RB4B_SYSTEM_INTERFACES.md), [RB.4C](MILESTONE_RB4C_THIRD_PARTY_INTERFACES.md) and [brand guide](OPERATION_OFFGRID_BRAND_GUIDE.md).
