# Native Information Library routing

## Cause

The Termux native-service mapper sent the Information Library dashboard card to `/settings/kiwix`, which is the Kiwix lifecycle and diagnostics page. Native `kiwix-serve` itself was healthy on loopback, but the dashboard did not have a protected path to its catalog. Docker mode already opens the Kiwix web library directly, and the upstream getting-started guide describes the card as opening the collection browser, where people can search and browse offline content.

## Correction

Native dashboard cards now open `/information-library`. N.O.M.A.D. streams GET and HEAD requests through that authenticated, same-origin gateway to the loopback-only Kiwix process. Kiwix serves its existing catalog and reader under the `/information-library` URL prefix, so its own archive titles, descriptions, illustrations, search and reading interface remain in use. The proxy rejects paths outside that prefix, restricts request methods, fixes the upstream host and port to loopback, and streams responses without buffering archive content.

Kiwix lifecycle details, logs, storage reporting and archive import/removal remain in Settings → Kiwix. If Kiwix is unavailable or there are no installed ZIM archives, the dashboard link leads to Settings with a clear next step. Existing ZIM archives are not modified by this routing change.

## Verification

The production build and TypeScript compilation pass. The focused Retro Gaming unit suites pass (18/18), the production integration suite passes (14/14), and the isolated Information Library production startup test passes (1/1).

### Moto deployment diagnosis

Two update attempts failed their startup health check and rolled back automatically. The first partial overlay and a later checksummed, complete production build both failed. A subsequent controlled Android investigation established the cause: Adonis normalizes trailing slashes when committing routes, so these two definitions in commit `4dd5716` collided:

```text
GET /information-library
GET /information-library/
```

The route table failed to commit with `Duplicate route found. "GET: /information-library" route already exists` before the HTTP listener opened. The two complete release archives contained the same duplicate registrations. In the append-only `web.log`, this multiline route error was missed by the earlier line-oriented filter; it surfaced an older `app.booted` logger error instead. That historical logger error is not the cause of these rollbacks. The missing `@mdxeditor/editor` Termux package and Android Node/runtime compatibility were ruled out by controlled isolated experiments.

The correction registers one normalized GET/HEAD root route plus a GET/HEAD descendant wildcard. The handler redirects only the bare path to `/information-library/`, preserving the query string; at the canonical root it renders the proxied catalog, or redirects to Settings for unavailable/empty-library guidance. It does not redirect a populated canonical URL back to itself. The proxy remains same-origin and loopback-only.

The production integration test now boots the compiled HTTP app and checks both root spellings, GET/HEAD, canonical redirect, query preservation, no redirect loop, nested proxy behavior, and Kiwix Settings availability. A focused isolated startup test also verifies app health, worker readiness, fixture catalog/article proxy responses on native Android, and SQLite integrity. These checks passed on macOS; the Android run is pending deployment.

`install/termux_core.sh` now records the web log byte offset for each start/restart and prints only a short, redacted excerpt from that attempt when startup fails. It preserves historical logs and the existing updater rollback behavior. The isolated test and shell syntax check pass.

The previous automatic rollback restored the prior build. The Moto's LAN `/api/health` endpoint returned HTTP 200 afterward; the managed Node and loopback Kiwix processes remained present. Before the corrected deployment, `/information-library` was absent from that restored build. The actual configured Kiwix library contains zero ZIM archives, so archive listing, article reading and search cannot be physically tested unless an existing archive is present. No ZIM was downloaded or modified.

### Physical content limitation

Before this update, the integrated Kiwix status endpoint reported zero installed ZIM archives. No archive was downloaded, moved, or modified. Once startup is repaired and the new build is deployed, the empty-library guidance and catalog proxy can be verified, but archive titles, article reading, search, and offline article content cannot be physically verified until a ZIM archive is already installed. This report does not claim those checks passed.

The earlier local release bundle included Kiwix routing commit `4dd5716` and Retro Gaming refinements commit `22a4b36`, but was not successfully deployed. The corrected release now includes those Retro Gaming refinements, the single-root route, regression tests and startup diagnostics; physical deployment and its exact release checksum will be recorded after isolated Moto verification. No LAN/authentication settings or user data have been changed.

## References

- [Project N.O.M.A.D. getting started guide](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/admin/docs/getting-started.md) describes opening Information Library from the Command Center and searching or browsing a collection.
- [Kiwix `kiwix-serve` documentation](https://github.com/kiwix/kiwix-tools/blob/main/docs/kiwix-serve.rst) documents `--urlRootLocation` for serving the catalog and content under a URL prefix.
