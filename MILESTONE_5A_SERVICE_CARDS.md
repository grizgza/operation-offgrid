# Milestone 5A — Custom Local Service Cards and Plex

**Status:** Complete on macOS; Android deployment was not in scope.  
**Branch:** `modernize-termux`  
**Date:** December 9, 2026

## Delivered

- The dashboard renders user-managed cards alongside the existing Command Center tiles, using the established card layout and a validated accent color.
- Settings → Service Cards supports create, edit, remove, and up/down reordering. Card configuration is stored in the existing SQLite database and survives application restarts.
- Cards support a name, description, HTTP(S) address, optional port, allowlisted Tabler icon or uploaded PNG, accent color, new-tab behavior, and an optional availability indicator.
- The optional indicator checks the configured destination from the user's browser only when requested. The server does not fetch user-provided URLs, so the feature adds no server-side SSRF path or polling process.
- The Plex template supplies local Plex defaults (including port 32400) and lets the user configure the existing server address. It opens the Plex web interface directly; N.O.M.A.D. neither installs Plex nor requires Plex cloud login.
- Mutations use the existing authenticated, CSRF-protected, origin-validated application routes. URLs reject non-HTTP(S) schemes, embedded credentials, and fragments. Uploaded icons are limited to complete PNGs no larger than 1 MiB or 512×512; they receive generated filenames, private file permissions, and are served with `nosniff`.
- No external assets, new persistent processes, or changes to AI functionality were introduced. Existing AI routes, interfaces, model management, and runtime behavior were untouched.

## Regression coverage

Automated tests cover URL and port validation, icon allowlisting and PNG bounds, authentication and CSRF/origin checks, card creation/edit/removal, custom icon serving and cleanup, dashboard rendering with escaped text, reorder, and SQLite persistence over a production server restart.

On macOS, `npm run typecheck` and `npm run build` passed. `npm test` passed all 11 unit tests and `npm run test:production` passed all 13 production integration tests. The production suite includes the new service-card coverage plus the existing restart, Kiwix, PMTiles, CyberChef, LAN, and SQLite regression checks. Vite reported the existing large-chunk advisory; the build completed successfully.

No physical Android or Plex-server verification was performed. The feature is link-based, so live Plex availability depends on the configured address and the browser's network access.
