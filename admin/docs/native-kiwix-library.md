# Native Information Library routing

## Cause

The Termux native-service mapper sent the Information Library dashboard card to `/settings/kiwix`, which is the Kiwix lifecycle and diagnostics page. Native `kiwix-serve` itself was healthy on loopback, but the dashboard did not have a protected path to its catalog. Docker mode already opens the Kiwix web library directly, and the upstream getting-started guide describes the card as opening the collection browser, where people can search and browse offline content.

## Correction

Native dashboard cards now open `/information-library`. N.O.M.A.D. streams GET and HEAD requests through that authenticated, same-origin gateway to the loopback-only Kiwix process. Kiwix serves its existing catalog and reader under the `/information-library` URL prefix, so its own archive titles, descriptions, illustrations, search and reading interface remain in use. The proxy rejects paths outside that prefix, restricts request methods, fixes the upstream host and port to loopback, and streams responses without buffering archive content.

Kiwix lifecycle details, logs, storage reporting and archive import/removal remain in Settings → Kiwix. If Kiwix is unavailable or there are no installed ZIM archives, the dashboard link leads to Settings with a clear next step. Existing ZIM archives are not modified by this routing change.

## Verification

The focused route/proxy tests pass (2/2); the production build and TypeScript compilation pass. The target Moto was online, and its existing N.O.M.A.D. health endpoint returned HTTP 200 before deployment.

The physical deployment did **not** complete. The staged update's checksum checks passed, but the replacement build did not accept connections on `127.0.0.1:8080` during both the normal and extended startup health windows. The updater restored the prior build after each attempt; the managed service and LAN health endpoint then returned HTTP 200. The old Kiwix process remains in place and the ZIM files were not changed. Therefore the new catalog route, proxy, and `/information-library` prefix are not yet verified on the phone. The observed failure is at app startup/readiness; its underlying exception remains undiagnosed, so no successful Android result is claimed.

An attempted transfer of the complete private web/admin logs to shared Downloads was rejected by the automatic approval reviewer because the logs could contain sensitive operational information. Those logs have not been exported. A small, purpose-built diagnostic result or user-provided Termux error output is needed before another deployment attempt.

## References

- [Project N.O.M.A.D. getting started guide](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/admin/docs/getting-started.md) describes opening Information Library from the Command Center and searching or browsing a collection.
- [Kiwix `kiwix-serve` documentation](https://github.com/kiwix/kiwix-tools/blob/main/docs/kiwix-serve.rst) documents `--urlRootLocation` for serving the catalog and content under a URL prefix.
