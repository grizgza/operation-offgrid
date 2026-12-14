# Milestone RB.3 — Command Center and navigation

**Status: implemented and verified on macOS; Android deployment remains deferred to RB.6.**

## Branding and shared chrome

Added `BrandLogo`, which selects the approved dark or light full Master Logo v1.0 lockup using the existing theme context. It preserves the supplied image proportions and routes to `/home` when used in navigation. The compact application header uses a 44–56 px high lockup, and Settings/Documentation sidebars use the same local logo. The full approved asset contains an opaque textured background; it is displayed intact without cropping, stretching, background removal or an invented compact mark.

`AppLayout` now has a short, responsive OFFGRID header and a real “Back to Command Center” link on non-dashboard pages. Command Center remains the dashboard title and introduces Digital Basecamp with the official “Always Operational.” tagline and optional local contour texture. The footer, chat sidebar, loading fade, common 404/server-error pages, default browser title, and iOS web-app title use the Operation OFFGRID name. Theme selection retains the existing preference behavior while its visible labels use “Light theme” and “Dark theme”; legacy Night Ops values remain recognized by RB.2.

## Dashboard cards and status

Added a shared `DashboardServiceCard` surface for built-in, native, registered and custom cards. Built-in icons use Field Olive; custom cards retain their icon, user accent, launch URL and open-in-new-tab behavior. Cards show names, descriptions, supporting provider text, visible open actions, focus/hover treatments, and status chips when there is a supported status to present.

`dashboardStatus` maps values returned by the existing service manager into Operational, Starting, Stopped, Unavailable, Not installed, Error, Unknown, or a specific non-health note such as Configured remotely. Custom-card checks remain explicitly user-triggered and display Online, Offline, Checking, Authentication required, Error or Not checked. Translation and Notes show their existing installation/storage readiness. Internet connectivity is not used as a proxy for system health; no status polling or new network request was added. The Home page continues to use the existing server-saved global mixed card order, `STATIC_DASHBOARD_CARDS`, destinations, and existing check APIs. No route, service lifecycle, database order or reset behavior changed.

The Command Center uses one column on mobile, two at small/tablet widths, three at large desktop, and four at 2XL. Cards preserve comfortable touch targets and keep long descriptions constrained. Shared navigation keeps its existing destinations and Headless UI drawer, with clearer active state, open label/expanded state, focus styling and branded sidebar. Settings and documentation continue to use the shared sidebar and the previously corrected 288 px desktop layout. Retro Gaming and document-reader fullscreen code was not changed.

## Verification

- Focused test: `node ace test unit --files=tests/unit/offgrid_dashboard.spec.ts --no-assets` — **3 passed**. Checks reported-status mapping (including remote and unknown), global order rendering hooks, static/custom registration, existing availability action, approved theme logos and accessible nav labels.
- TypeScript typecheck: passed.
- Production build: passed. Existing large JavaScript chunk notices remain; public contour assets are runtime-resolved URLs and were served successfully from localhost.
- Chrome visual review used the just-built production CSS and actual local OFFGRID logo/contour assets in a temporary localhost preview. Reviewed both themes at **360, 390, 768, 1024, 1440 and 1920 px**. At all sizes the document had no horizontal overflow; desktop sidebar appeared at 1440/1920 and collapsed below the desktop breakpoint. The service grid adapted 1/2/3/4 columns. Mobile navigation opened, locked page scrolling, and dismissed by close button, Escape and backdrop. The selected theme survived preview reload and loaded the matching logo. Keyboard tab focus was visible.
- Preview screenshots were captured in the Codex Chrome session: dark 360 px mobile dashboard, light 1440 px desktop dashboard, and the 390 px mobile navigation drawer. They were reviewed inline but not exported as files; there are no repository screenshot paths. The preview was not a live authenticated N.O.M.A.D. route, so this is visual/layout verification, not an end-to-end app runtime acceptance test. Browser console entries were Chrome extension storage/receiver errors; no page-origin application error was observed.
- `git diff --check`: passed.

## Preserved behavior and limitations

Service destinations, native lifecycle, availability API, mixed saved order, reset-to-default and custom card preferences are unchanged. No third-party frontend, server startup, authentication, storage mapping, LAN policy or application data was changed. No Android deployment was performed.

The supplied full logo lockups remain opaque, so headers and sidebars display the complete artwork at a compact, readable size; a faithful transparent compact mark/app icon still needs an approved vector or transparent source. RB.3 applies shared card and shell styling, not an exhaustive restyle of each individual service UI. RB.4 remains responsible for first-party service wrappers and page-level visual consistency, with upstream service interfaces kept intact where appropriate. RB.6 remains the physical Android branding and responsive acceptance gate.
