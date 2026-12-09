# Milestone 5A — Custom Local Service Cards and Plex

**Status:** Complete on macOS; deployed to the physical Moto G Power (2026) on December 9, 2026.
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

Plex-server playback was not verified because no Plex server was configured for this deployment. The feature is link-based, so live Plex availability depends on the configured address and the browser's network access.

## Physical Android deployment

Commit `7f9e0f4` was deployed using the established lightweight Termux update procedure. The deployment used the existing `nomad-src-m4b-lifecycle-fix` source checkout, Node 24.23.0 on ARM64, npm 12.2.3, and the preinstalled Android dependency tree. All four package manifests and lockfiles matched, so dependencies were reused without package installation or upgrades. The Vite production build and TypeScript compilation completed, then only the additive `custom_service_cards` migration was applied.

The running profile remains `NOMAD_HOME=~/nomad-m2b` and `NOMAD_ENV_FILE=~/nomad-m2b/verification.env`; that env file was already absent and remains absent. Application-key and administrator-credential SHA-256 values matched before and after deployment. SQLite integrity returned `ok`. The file path and size inventory matched before and after for the three GGUF models, four PMTiles archives, and the Wikipedia ZIM. No installed content or base asset was removed.

After restart, health, dashboard, Service Cards settings, and maps returned HTTP 200 through both Termux-local checks and Mac USB forwarding. The access settings page reported the actual active listener as `http://0.0.0.0:8080`, LAN enabled, and authentication disabled, preserving the previously authorized device policy. The deployment introduced no additional persistent process. Plex itself was not configured or tested because this deployment verifies the integration and the phone has no Plex server configured.
