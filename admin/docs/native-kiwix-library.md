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

The production integration test now boots the compiled HTTP app and checks both root spellings, GET/HEAD, canonical redirect, query preservation, no redirect loop, nested proxy behavior, and Kiwix Settings availability. A focused isolated startup test also verifies app health, worker readiness, fixture catalog/article proxy responses, and SQLite integrity. The test passed on macOS and on the Moto's Termux Node runtime using an isolated build, database, Redis instance, ports, and disposable HTTP fixtures.

`install/termux_core.sh` now records the web log byte offset for each start/restart and prints only a short, redacted excerpt from that attempt when startup fails. It preserves historical logs and the existing updater rollback behavior. The isolated test and shell syntax check pass.

The previous automatic rollback restored the prior build. The Moto's LAN `/api/health` endpoint returned HTTP 200 afterward; the managed Node and loopback Kiwix processes remained present. Before the corrected deployment, `/information-library` was absent from that restored build. The actual configured Kiwix library contains zero ZIM archives, so archive listing, article reading and search cannot be physically tested unless an archive is present. No ZIM was downloaded or modified.

### Corrected Moto deployment

The replacement build failure was the duplicate normalized route described above, not the Kiwix proxy, a missing module, or Android build compatibility. The corrected release passed the isolated Termux production startup and proxy test before deployment.

The first live update retry encountered a separate lifecycle issue: the managed Node server closed its listener after `SIGTERM` but remained alive past the core stop timeout. The deployment was not changed until the exact managed PID, start-time stamp, command line, and failed health probe were checked; that one stopped server process was then cleared and the existing core manager stopped the remaining services. A following deployment validation attempt rolled back because the script expected `ss`, which is not installed in Termux. The check was changed to use the managed Kiwix process arguments and a localhost catalog probe, without installing any package. Neither issue was an application build or Kiwix route failure.

Release `efa49fb` was then successfully deployed. Its verified archive SHA-256 is `cd65d9fde5e17579e85189d7f5485beb2212a0cbbaaae32f4dbcfeb520313eb2`. The deployed release includes Information Library fix `4dd5716`, Retro Gaming refinements `22a4b36`, and route/test/lifecycle changes `3135664` and `efa49fb`.

Physical verification after deployment:

- The managed core reports Redis, web, and download worker running; the health endpoint returned HTTP 200. Process checks found one web process, one worker, and one Redis process.
- SQLite `integrity_check` returned `ok`.
- From Mac Chrome over LAN, the user-facing Information Library card opened the expected empty-library guidance in Settings, not a diagnostic error page. The page showed Kiwix running and explicitly stated that no ZIM archives are installed. Read-only LAN probes returned 200 for health, the proxied catalog, Kiwix diagnostics, Retro Gaming, and its library stylesheet. `/information-library?probe=lan` redirected to the canonical slash URL while preserving the query string.
- The canonical Information Library route correctly redirected to Settings guidance because the installed archive count is zero. `/api/kiwix` reports Kiwix `running` and zero ZIM archives.
- Kiwix's managed process records `--address=127.0.0.1` and the configured port. Its catalog answered on localhost; a direct request to the phone's LAN address on the Kiwix port was unreachable. LAN access therefore goes through N.O.M.A.D.'s same-origin gateway.
- Settings diagnostics remain available. The native catalog proxy and local HTTP checks require no external service, but no real archive exists to test title listings, article reading/search, or offline article content. Those checks remain pending until a ZIM is installed.
- The deployed Retro Gaming library page and stylesheet returned HTTP 200. This confirms the included refinement assets are available; no new gameplay acceptance was performed for this Kiwix deployment.

No ZIMs, ROMs, artwork, storage assignments, credentials, or access settings were changed. The deployment marker on the Moto identifies `commit=efa49fb` and includes `4dd5716,22a4b36,3135664,efa49fb`.

## References

- [Project N.O.M.A.D. getting started guide](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/admin/docs/getting-started.md) describes opening Information Library from the Command Center and searching or browsing a collection.
- [Kiwix `kiwix-serve` documentation](https://github.com/kiwix/kiwix-tools/blob/main/docs/kiwix-serve.rst) documents `--urlRootLocation` for serving the catalog and content under a URL prefix.
