# RB.4B — AI, Maps, Settings and Documentation Interfaces

**Status:** Complete on macOS; Android deployment and device review are deferred to RB.6.  
**Baseline:** `a03a3db` on `modernize-termux`.  
**Scope:** Apply the OFFGRID design system to first-party AI, map, settings and documentation interfaces without changing service behavior.

## Changes

- Updated the AI conversation workspace for narrow screens, including an accessible mobile conversation drawer, constrained model selector, readable message/code surfaces and a stop control for active streamed responses. Existing model selection, session persistence, chat APIs, remote Ollama configuration, and knowledge-base/model management routes remain in place.
- Applied the semantic design tokens to the map workspace, marker tools, region selector, scale toggle and map-library controls. Styling is scoped around the N.O.M.A.D. map wrapper; map data, archive URLs, rendering and third-party map controls keep their existing behavior.
- Added shared responsive sizing hooks to Settings and Documentation shells. Updated Markdoc headings, lists, links, code and callouts to follow the active theme, and converted input validation styling to semantic state tokens. The common stylesheet also maps remaining legacy state-color utilities to theme-aware state tokens, so existing settings/diagnostic pages inherit the same treatment without page-specific offsets.
- Added focused regression tests for AI integration seams, map wrapper/configuration boundaries and shared Settings/Documentation layout styling.

No API, database schema, runtime setting, service process, dependency, stored content, or upstream integration was changed.

## Verification

- Focused RB.4B tests: 3 passed.
- TypeScript typecheck: passed.
- Production build: passed. Existing build warnings remain for runtime-resolved contour texture URLs and large JavaScript chunks.
- Browser viewport review: static visual mock reviewed at 360, 390, 768, 1024, 1440 and 1920 CSS pixels in light and dark themes across AI, Maps, Settings and Documentation. All 48 viewport/theme/page measurements reported no horizontal document overflow.
- The local integrated application could not be opened during this review: `127.0.0.1:8080` refused the connection and the workspace contained no local `.env`. Therefore this browser check is a responsive composition review of an explicitly labeled static mock, not live Inertia interaction or service verification. No screenshot files were saved; the mock was temporary and removed after review.
- Android deployment and physical review: not performed; reserved for RB.6.

## Styling boundaries

MapLibre's rendering and technical content retain their upstream presentation where appropriate; only N.O.M.A.D.-owned controls and wrapper elements are themed. Chat remains connected to its existing server APIs and storage; the stop action aborts the current streaming request. Documentation content remains data-driven through the existing Markdoc renderer. RB.6 should review the integrated pages on-device and repeat responsive checks against the running app.

## Next steps

RB.4A and RB.4B are complete on macOS. Continue with RB.5 project identity, documentation and attribution, followed by RB.6 Android deployment and visual verification. See [rebranding plan](REBRANDING_PLAN.md), [roadmap](../MODERNIZATION_PLAN.md#approved-operation-offgrid-rebranding-track--2026-12-13), and [project status](../PROJECT_STATUS.md).
