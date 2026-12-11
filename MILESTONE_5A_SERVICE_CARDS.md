# Milestone 5A — Custom Local Service Cards and Plex

**Status:** Complete on macOS and physical Android; service-card edit and host LAN address fixes deployed December 9, 2026.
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

At the initial 5A deployment there was no configured Plex server, so only the link workflow was verified. The later configured-server reachability check is documented below.

## Service-card edit and Plex address regression fix

The follow-up browser investigation found the save failure: SQLite returned `open_in_new_tab` and `availability_indicator` as integer `1`/`0`, while the form submitted string values and the update validator accepted only booleans or the strings `true`/`false`. The API therefore rejected edits with a validation error. The public card serializer now normalizes these values to booleans, and the validator accepts both SQLite representations and the existing boolean forms. The editor displays server and network errors rather than silently ignoring them.

The Plex template now receives a LAN IPv4 detected on the N.O.M.A.D. host using the local interface inventory. Selection excludes loopback, link-local, public, cellular, VPN and virtual adapters when identifiable, prefers the active default interface and then Wi-Fi/Ethernet. Android's `systeminformation` package marks `wlan0` virtual and does not identify its type, so recognizable `wlan`/`wifi`/`eth`/`en` interface names are still considered; dummy, VPN, cellular, and other virtual interfaces remain excluded. No client IP or external lookup is used. On the Moto, detection returned `192.168.50.54`; a new Plex form showed the editable value `http://192.168.50.54:32400/web`. Existing saved Plex addresses are retained during edits. If detection yields no eligible address, the value is blank and both Plex dialogs show `http://the_devices_lan_ip:32400/web`. Generic card creation remains unchanged with its `http://192.168.1.20` placeholder.

Mac Chrome over the phone's LAN confirmed the existing Plex card's saved address, the dynamic new Plex value and fallback placeholder configuration, and the generic placeholder. Existing Plex and generic cards were edited and saved; changed values appeared on the dashboard and persisted after refresh. A temporary generic verification card was removed after the user approved its removal. The prior Plex name, description, URL, icon and color were restored. No Plex server itself was configured.

The final code commit, `6e48352` (`fix: save service card edits and detect Plex LAN address`), was deployed to the Moto using the lightweight source update. Android production build and TypeScript checks passed with reused dependencies. The profile, credentials, database, installed content and base assets were preserved; SQLite integrity returned `ok`. The physical listener remained `0.0.0.0:8080`. The code verification on macOS passed `npm run build`, `npm run typecheck`, `npm test` (14/14 unit tests) and `npm run test:production` (13/13 integration tests). Production integration coverage drives the actual Chrome edit form, clicks Save for both Plex and generic cards, verifies the updated dashboard and refresh persistence. The three focused LAN-address detector unit tests cover Android WLAN, default Ethernet preference and excluded interfaces. Existing Vite large-chunk advisory remains non-fatal.

## Physical Android deployment

Commit `7f9e0f4` was deployed using the established lightweight Termux update procedure. The deployment used the existing `nomad-src-m4b-lifecycle-fix` source checkout, Node 24.23.0 on ARM64, npm 12.2.3, and the preinstalled Android dependency tree. All four package manifests and lockfiles matched, so dependencies were reused without package installation or upgrades. The Vite production build and TypeScript compilation completed, then only the additive `custom_service_cards` migration was applied.

The running profile remains `NOMAD_HOME=~/nomad-m2b` and `NOMAD_ENV_FILE=~/nomad-m2b/verification.env`; that env file was already absent and remains absent. Application-key and administrator-credential SHA-256 values matched before and after deployment. SQLite integrity returned `ok`. The file path and size inventory matched before and after for the three GGUF models, four PMTiles archives, and the Wikipedia ZIM. No installed content or base asset was removed.

After restart, health, dashboard, Service Cards settings, and maps returned HTTP 200 through both Termux-local checks and Mac USB forwarding. The access settings page reported the actual active listener as `http://0.0.0.0:8080`, LAN enabled, and authentication disabled, preserving the previously authorized device policy. The deployment introduced no additional persistent process. Plex itself was not configured or tested because this deployment verifies the integration and the phone has no Plex server configured.

## Plex availability and global dashboard ordering (December 10, 2026)

### Plex availability root cause and fix

The configured card on the Moto launches `http://192.168.50.54:32400/web`. On the LAN, `/web` redirects to Plex's web application at `/web/index.html#!/`; a direct request to `http://192.168.50.54:32400/identity` returned a token-free Plex `MediaContainer` identity for server version `1.43.4.10903-e5521bd8c`. The prior check ran from the browser with `mode: no-cors` and `redirect: error`. As a cross-origin fetch, it could not inspect the response, and the expected `/web` redirect was explicitly treated as a failure. The URL and server were healthy; the browser probe was the cause of the repeated “No response.”

The availability button now posts to a protected N.O.M.A.D. endpoint keyed only by the saved Plex card ID. The server checks `/identity` on the saved origin without changing the launch URL or sending a Plex account/token. The check is on demand only. It rejects credentials, fragments, non-HTTP(S) schemes, non-32400 ports, public/loopback/link-local targets and hostnames with any non-private DNS result; DNS answers are pinned for the request and redirects are not followed. Lookup and connection/read timeouts, an 8 KiB response cap, and specific offline/authentication/redirect messages bound the check. The UI displays Online, Offline, Authentication required, or Not checked and includes the returned next step.

### Unified dashboard order

Settings → Service Cards now uses a shared dashboard card registry and stable keys for registered service cards, Maps/system cards, and every custom card (including Plex). A new additive SQLite table persists one global order across browsers. Desktop/touch pointer drag-and-drop and accessible up/down buttons edit the same list. Save and Reset to Default Order are protected by the existing authentication, CSRF and host/origin controls. New service registrations append to the current order; hidden/uninstalled registrations keep their saved slot; removed custom cards are removed from the order. Dashboard rendering uses the saved order while preserving each card's existing icon, accent, description, launch target and optional availability control.

On the physical Moto, Mac Chrome over LAN clicked Check availability for the saved Plex card and received the actionable Online result from the local identity endpoint. The initial cross-browser check was reproduced as “No response” before the fix. The ordering interface listed Information Library, AI Assistant, File Sharing, Maps, Retro Gaming, Data Tools, system destinations, and Plex without duplicates. The user-visible Mac Chrome workflow moved Plex among built-in cards, saved it, and confirmed the same mixed order after page refresh and a browser-initiated N.O.M.A.D. restart. The default order was then restored. Desktop drag-and-drop moved Maps ahead of File Sharing and saved successfully. The accessible arrow controls moved Plex and saved successfully at a 390 px viewport; document/body widths matched the viewport at 390 px (mobile) and 1280 px (desktop), with no horizontal overflow. This was responsive viewport testing in Mac Chrome, not physical Android touch-drag acceptance.

Mac verification: focused service-card/order/Plex unit tests passed 3/3; production build and TypeScript check passed; complete production integration suite passed 14/14. The isolated integration test checks the saved Plex target rather than accepting a client-supplied probe URL, protects mutations, saves mixed card order, and confirms the order after process restart. Vite emitted its existing non-fatal large-chunk advisory. Android deployment reused the installed Termux dependencies, applied the additive order-table migration, completed the production build/typecheck, returned healthy HTTP status, and reported SQLite integrity `ok`. The app profile and existing service-card URL/settings, database, credentials, SD card assignments and installed content were preserved. LAN remains enabled and authentication disabled.
