# Native Information Library routing

## Cause

The Termux native-service mapper sent the Information Library dashboard card to `/settings/kiwix`, which is the Kiwix lifecycle and diagnostics page. Native `kiwix-serve` itself was healthy on loopback, but the dashboard did not have a protected path to its catalog. Docker mode already opens the Kiwix web library directly, and the upstream getting-started guide describes the card as opening the collection browser, where people can search and browse offline content.

## Correction

Native dashboard cards now open `/information-library`. N.O.M.A.D. streams GET and HEAD requests through that authenticated, same-origin gateway to the loopback-only Kiwix process. Kiwix serves its existing catalog and reader under the `/information-library` URL prefix, so its own archive titles, descriptions, illustrations, search and reading interface remain in use. The proxy rejects paths outside that prefix, restricts request methods, fixes the upstream host and port to loopback, and streams responses without buffering archive content.

Kiwix lifecycle details, logs, storage reporting and archive import/removal remain in Settings → Kiwix. If Kiwix is unavailable or there are no installed ZIM archives, the dashboard link leads to Settings with a clear next step. Existing ZIM archives are not modified by this routing change.

## Verification

The focused route/proxy and Retro Gaming suites pass (20/20), and the production build and TypeScript compilation pass.

### Moto deployment diagnosis

Two update attempts failed their startup health check and rolled back automatically. The first partial overlay and a later checksummed, complete production build both failed; therefore, replacing only the partial overlay was not sufficient to correct the failure. The filtered startup excerpt from the latest attempt identifies the immediate failure in Adonis core logger initialization:

```text
await app.booted(async () => {
TypeError: Cannot read properties of undefined (reading 'booted')
```

The failure occurs before the application serves HTTP routes. It is not an error returned by the Kiwix proxy, route handler, or Kiwix process. Termux reports ARM64 Node v24.23.0 and `@adonisjs/core` 6.21.0; the running checkout's dependency directory resolves to a single Adonis core package path. The previously reported missing `@mdxeditor/editor` package is absent in Termux, but the application references it from browser editor code, not the server startup path. The filtered evidence does not establish why Adonis' app singleton is undefined, so the underlying startup defect remains unresolved and no speculative code change was made.

The automatic rollback restored the prior build. After rollback, the Moto's LAN `/api/health` endpoint returned HTTP 200 and the managed Node and loopback Kiwix processes were present. The new `/information-library` route is not installed; it returns 404 on the restored build. Kiwix was not restarted by the failed update because that step only runs after application health succeeds.

### Physical content limitation

Before this update, the integrated Kiwix status endpoint reported zero installed ZIM archives. No archive was downloaded, moved, or modified. Once startup is repaired and the new build is deployed, the empty-library guidance and catalog proxy can be verified, but archive titles, article reading, search, and offline article content cannot be physically verified until a ZIM archive is already installed. This report does not claim those checks passed.

The latest local release bundle included Kiwix routing commit `4dd5716` and Retro Gaming refinements commit `22a4b36` (release documentation revision `f7ee13a`), but that bundle was **not successfully deployed**. The device is still running its prior build. No LAN/authentication settings or user data were changed.

## References

- [Project N.O.M.A.D. getting started guide](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/admin/docs/getting-started.md) describes opening Information Library from the Command Center and searching or browsing a collection.
- [Kiwix `kiwix-serve` documentation](https://github.com/kiwix/kiwix-tools/blob/main/docs/kiwix-serve.rst) documents `--urlRootLocation` for serving the catalog and content under a URL prefix.
