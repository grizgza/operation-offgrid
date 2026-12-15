# Information Library routing correction

## Cause and correction

On the Moto, `/api/system/services` reported the native Kiwix card as running and installed, with `ui_location=/settings/kiwix`. The Kiwix status endpoint independently reported Kiwix Tools 3.8.2 and the installed Best of Wikipedia archive. The card renderer uses the service URL supplied by the system service. The native fallback in `system_service.ts` assigned the Settings URL whenever a native service status existed. The stored service row contained the upstream seed value `8090`; it did not cause the Settings redirect.

Native Kiwix now resolves to `/information-library` without changing the stored row. The OFFGRID page provides Command Center, Library home and Manage Kiwix navigation and embeds the existing Kiwix catalog and reader. Settings remains at `/settings/kiwix`. Docker card routing is unchanged.

The gateway exposes only GET/HEAD under `/kiwix-content`, forwards selected request headers to the fixed loopback Kiwix port, filters response headers and redirects, and uses the existing application access middleware and stream tracking. Kiwix's supported `--urlRootLocation` option supplies local links and assets under that prefix. A running legacy listener is migrated on first library entry using the existing managed stop/start workflow. The native listener remains on 127.0.0.1. No ZIM is copied or modified. The optional separately configured LAN gateway handles both prefixed and legacy listeners.

The library and content routes have distinct prefixes. This avoids the prior duplicate registration of `/information-library` and `/information-library/`, which failed in the compiled Adonis application. Empty, stopped, not-installed and failed storage/service states present guidance with a management link. No database migration or card configuration update is required.

## Verification

- Mac typecheck and production build passed. Two focused tests passed, including an isolated compiled application startup with health, settings, distinct routes and SQLite integrity, plus availability-state cases.
- Moto deployment passed checksum, production build, HTTP health and SQLite integrity. The deployed revision is `17c5ef146e5c85ebe50a8682a651cc6d7a39765c`. The previous release remains available for rollback.
- The live native card resolves to `/information-library`. Mac Chrome over LAN displayed Best of Wikipedia, opened its reader, searched for Earth, opened an article and followed an internal article link. Library home, Command Center and the Kiwix Settings link were checked. The browser session used a disabled cache and blocked HTTPS requests. No external requests were observed in that session.
- Android Chrome displayed the catalog and the Earth article through localhost while Wi-Fi was off and mobile-data disable was requested. Chrome showed “No internet connection” during the article check. Android's global `mobile_data` value remained 1, so independent confirmation of the per-subscription data toggle is still limited. Wi-Fi and data were restored, with airplane mode off.
- The browser-initiated restart returned 202. After recovery, health returned 200, the library reported ready and the catalog returned 200. The Kiwix socket was bound to 127.0.0.1:8081. The stored card value remained `8090`, and SQLite integrity returned `ok`.
- Chrome reported two JavaScript exceptions from the installed archive's `_res_/script.js` during browsing, involving a missing DOM element and `$`. Catalog, search and article navigation completed despite these archive-script errors. The archive was left unchanged.

## Limitations

Empty and unavailable cases were covered by isolated state tests; the installed archive was never removed to induce those conditions. The optional separate Kiwix LAN gateway is disabled on this device and was not physically exercised. Mobile data's per-subscription state was not independently established. No unrelated service smoke checks were run.
