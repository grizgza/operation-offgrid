# Content Explorer HTTP 500 correction

## Cause

The accepted Moto revision was `17c5ef1` (documentation at `b90057f`).
Mac Chrome over LAN reproduced three internal-error notifications. The Network
panel showed repeated GETs to `/api/zim/list-remote`, with the React Query
retry policy generating four attempts. The other initial requests
(`/api/downloads/jobs/zim`, `/api/system/services`,
`/api/system/internet-status`, `/api/easy-setup/curated-categories` and
`/api/zim/wikipedia`) succeeded. The failed response was an HTTP 500 HTML
error page. The common client error handler also displayed a global
notification for each failed attempt.

Fresh, bounded startup/application and worker log excerpts around reproduction
identified `Invalid response format from remote library` in
`ZimService.listRemote`. The configured browser-facing
`browse.library.kiwix.org` endpoint returned HTTP 200 HTML containing an
access-confirmation page. The machine-facing
`opds.library.kiwix.org/catalog/v2/entries` endpoint returned the expected
Atom feed from the device. The failure occurred before any download dispatch.
No worker failure was implicated by this reproduction.

## Correction

- Use Kiwix's OPDS catalog host for remote discovery. Validate the feed and
  result count, handle single-link entries, bound response size and set a
  request timeout. An unavailable or malformed catalog produces a structured
  503 response with a useful message.
- Disable automatic retries for the remote catalog on the Explorer page.
  Display an inline message and explicit retry when online. Expected
  connectivity errors no longer trigger the global internal-error handler.
- Read validated cached collection manifests for Wikipedia and curated
  categories. Fetch when no cache exists or when the user explicitly refreshes.
  A failed refresh preserves cached data and reports unavailable collections.
- Report available and total space using the filesystem containing the ZIM
  directory. Check known download sizes, including Wikipedia, before dispatch.
  Return distinct errors for invalid selections, insufficient space, storage
  access and download service failures.
- Use the existing native Kiwix refresh mechanism for the native Wikipedia
  removal path. Docker behavior remains available in Docker installations.
  The existing download queue and worker remain in use.

## Verification

Implementation commits `c9133a1` and `e48f159`. The final deployed revision
is `e48f15912d81c678224562b594c8a52cda133995`. The preceding working
`c9133a1` release and database backup were retained for rollback. The
checksum-verified Termux build reused existing dependencies. Deployment
reported health OK and `SQLITE_INTEGRITY=ok`.

- Typecheck and production build passed. Three focused tests passed, covering
  OPDS feed/error handling and compiled startup, health, Kiwix settings and
  SQLite integrity.
- Mac Chrome over LAN loaded Explorer on the final revision with no failed
  requests or runtime exceptions. The remote catalog returned 60 entries;
  six curated categories and six Wikipedia choices were available. Quick
  Reference was marked installed. A Medicine tier dialog showed resources and
  size estimates. Selecting a Wikipedia option and a tier updated the UI
  and enabled submission. Force Refresh Collections returned success with no
  unavailable manifests. ZIM capacity was reported from the actual filesystem.
- Content Manager loaded the installed Wikipedia file. Information Library
  loaded its existing Kiwix frame.
- With Wi-Fi disabled and the mobile-data disable command issued, Android
  reported no active default network. Chrome showed the offline warning,
  cached Wikipedia and categories remained visible, and the remote catalog
  returned 503 `internet_unavailable`. The local Kiwix catalog identified
  Best of Wikipedia and its archive link returned HTTP 200 over localhost.
  Wi-Fi and mobile data were restored to their original enabled settings;
  airplane mode remained off. Android's global mobile-data setting stayed
  enabled during the disable command, so the observed absence of an active
  network is the evidence for isolation.

## Limits and cleanup

No large content was downloaded and no real Wikipedia selection was changed
during verification. Tier selection was inspected without confirming a
download. The original download worker was not exercised with a full transfer
because the reproduced failure was in catalog parsing before dispatch.
No Kiwix installation, storage assignment, LAN/authentication configuration
or existing archive was changed. Task-only deployment and diagnostic files
and temporary ADB forwarding were removed. Unrelated service suites were
skipped.
