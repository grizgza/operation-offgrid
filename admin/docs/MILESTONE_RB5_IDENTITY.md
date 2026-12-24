# Milestone RB.5 — Identity, documentation and attribution

**Status: Complete on macOS. Android rollout and visual acceptance are deferred to RB.6.**

## Identity and assets

The application now presents **Operation OFFGRID — Digital Basecamp**, with the tagline **Always Operational.** The shared `BrandLogo` selects the supplied transparent full lockup for light or dark theme. The document title, login screen, Settings titles and prompts, service guidance, web manifest name/short name, browser icon links and About page use the approved identity. New PWA display colors match the fresh-install dark theme. Existing route and manifest scope/start URL remain unchanged.

The user supplied transparent light/dark full logos and matching compass icons. All source and public copies are byte-for-byte; their original dimensions, alpha mode and SHA-256 values are in [`admin/resources/branding/source/README.md`](../resources/branding/source/README.md). No artwork was cropped, resized, recreated or re-encoded. The existing legacy-named favicon files and N.O.M.A.D. WebP badge remain on disk but are no longer selected by the current app shell.

## Public and in-app documentation

The root README now explains current native architecture, actual installed/optional service capabilities, offline prerequisites, LAN boundaries, setup, development status and project origin. Active in-app About, Getting Started, Help, FAQ, add-on and use-case content was rewritten to remove stale Docker, Kolibri, FlatNotes, Ollama/Qdrant and other claims that do not describe the current native integration. Root FAQ, contribution, installation and security introductions identify the current project and explain that legacy names remain for compatibility.

The Settings page formerly titled Legal Notices is now About & Legal. It shows the current app version and approved logo, describes the project and its independent relationship to upstream, links to the active repository and serves the unchanged Apache license locally. It also gives privacy/network-use notes and third-party project acknowledgments without claiming each project's license is the same.

The update UI now states that version checks/releases and the release-notes subscription are from the original Project N.O.M.A.D. upstream. Subscription text explains that the entered email is submitted to the upstream mailing-list API. The Settings support links likewise identify themselves as upstream support/community destinations. The release-notes subscription was subsequently removed from OFFGRID.

## Attribution and compatibility

The root `LICENSE` remains unchanged and identifies Copyright 2024–2026 Crosstalk Solutions LLC under Apache License 2.0. An exact copy is served locally from `admin/public/licenses/apache-2.0.txt`. Root and admin package metadata now declare `Apache-2.0` to agree with the repository license. Existing `project-nomad` package names, package version values, original author attribution, third-party license files and code history remain intact. Dependencies were not changed.

The project is described as an independent native Android/Termux adaptation derived from Project N.O.M.A.D., not an official release, and not affiliated with, sponsored or endorsed by the upstream maintainers. No endorsement or trademark ownership is implied.

This audit intentionally retained technical and historical occurrences: `NOMAD_HOME`, `NOMAD_ENV_FILE`, other `NOMAD_*` environment variables and API headers, `~/.nomad_env`, `nomad` data/database paths, package/repository names, service IDs, routes, storage IDs and the `NOMAD-Shared` directory; the legacy `nomad-legacy` map schema label; upstream release/update and benchmark endpoint names; upstream credits and product names; and historic milestone reports/release notes. These are compatibility values, external destinations or project-history records rather than current public product naming. No database or installed content was migrated.

## Icon and home-screen audit

The existing manifest already had `start_url: /`, `scope: /` and `display: standalone`; these values were preserved. Its icon entries now point to the user-provided transparent compass icon files. The main Edge layout's favicon and Apple touch icon links also point to those supplied icon files. Existing iOS standalone metadata was retained. No service worker, aggressive cache policy, external branding asset or CDN dependency was introduced. The old icon files are kept in the repository to avoid deleting compatibility assets.

Standalone and regular-browser appearance were not physically reviewed on Android or iOS in RB.5. Browser chrome behavior is device/browser-specific; RB.6 remains the visual acceptance milestone.

## Verification

- Source and public logo/icon copies: SHA-256 hashes match the user-supplied files.
- Apache license served to the app: byte-identical to root `LICENSE` (`e4f125622d3c03c2ebd7caf0eb9f0e9a10029349f75b7e342699cb1a0c212aee`).
- No dependencies or service behavior were intentionally changed; no Android deployment was performed.
- `npm --prefix admin run typecheck` — passed.
- `npm --prefix admin run build` — passed. Vite emitted the existing large-chunk advisory; build completed successfully.
- `npm --prefix admin test -- --files=tests/unit/offgrid_theme.spec.ts` — 4 passed. Covers approved theme tokens, dark preference compatibility, byte-identical logo/icon/license assets and web manifest display/standalone metadata.

## Deferred

Physical Android visual review, home-screen installation and integration presentation are deferred to RB.6. Public repository metadata, release naming, migration of internal identifiers and any rename of retained historical documents remain deferred to RB.7 or a separately approved change.
