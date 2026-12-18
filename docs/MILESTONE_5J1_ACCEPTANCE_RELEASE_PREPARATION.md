# Milestone 5J.1 — Acceptance Release Preparation

## Additional requirement: automatic Plex availability status

The Command Center now starts a Plex reachability check from a React effect,
after rendering has begun. It uses the existing authenticated
`/api/custom-service-cards/:id/check-availability` endpoint, whose server-side
implementation checks the saved Plex address at `/identity`. The browser does
not supply a target address, Plex token or account credential. Existing private
LAN target validation, DNS pinning, redirect rejection and authentication
remain in force.

The browser request has a 3-second Axios timeout. The backend bounds the whole
operation to 3 seconds, including address resolution, and gives the remaining
budget to the identity request. Reachability is only an identity response; it
does not claim that media playback works.

Results are held in an in-memory, per-tab cache for 60 seconds. Concurrent
checks for the same server origin share one request. The configured address is
stored with each card result; when that address changes, the old result is
discarded and a new check starts. The card's **Check now** action forces a
request past a valid cached result. There is no polling timer or background
service. Returning to the Command Center after its component is mounted again
uses the cache until expiry, then checks the server again.

The Plex card shows neutral **Unknown** or **Checking**, green **Available**,
and muted red **Unavailable** states using OFFGRID semantic tokens. Its status
row reserves a fixed minimum height, so state changes do not change card
geometry. The normal **Open Plex** action remains available for every status.
Other custom-card availability behavior is unchanged.

### Focused verification

Command run with Node 24 from `admin/`:

```sh
node ace test --no-assets --files=tests/unit/service_card_order_and_plex.spec.ts --files=tests/unit/offgrid_dashboard.spec.ts
```

Result: **9 tests passed**. Coverage includes:

- Async check initiation after Command Center render and preservation of the
  Open action.
- Private LAN target allow/deny rules and `/identity` response classification
  for success, authentication-required, redirect and server-error outcomes.
- 60-second cache expiry, same-origin request deduplication, forced manual
  refresh and invalidation after an address change.
- Caching and retry after an unavailable/timed-out outcome.
- Client and server 3-second timeout configuration, neutral/error semantic
  status tokens, and a reserved status-row height.

`npm run typecheck` also passed. The test runner requires a local listener on
port 3333; the first sandboxed attempt was denied, and the same focused command
passed when run with the authorized local-network permission.

## Acceptance package and isolated Android verification

The Android ARM64 Termux package was built on the Moto from the portable
package at source revision `accdde5d9b1872f1750451f09076be4df1ae064e`.
Provenance reports Node `v24.23.0`, npm `12.2.3`, Node module ABI `137`, and
Termux ARM64/Bionic native builds. The archive is
`dist/android-arm64/offgrid-android-arm64-5j1-accdde5.tar.gz`, 150,400,032
bytes (143.4 MiB), SHA-256
`b1f3fb69eacedba000d6b9285bf35b26820d4866b74ca2de23c3f73609cbbf48`.
The archive validator verified 58,233 files, 58,232 embedded checksums and
554,388,089 payload bytes (528.4 MiB). The Termux package directory occupied
727,505 KiB (710.5 MiB) on device. Six Android ARM64/Bionic native artifacts
were recorded, including `better-sqlite3`; native SQLite integrity and
Android esbuild loading passed during packaging. Archive path/symlink checks
and the recorded archive checksum passed.

The package was installed only into the disposable runtime
`~/offgrid-5j1-acceptance-d79d1e3`, using app port 18087 and Redis port 16382.
No production runtime path or port was used. Database migrations completed in
495 ms and service seeding succeeded. Focused endpoint results were HTTP 200
for health, Command Center, native File Manager page and roots, Easy Setup,
login CSS/JavaScript, theme tokens, and both supplied logos. The Command
Center returned two seeded services; SQLite `integrity_check` returned `ok`.
The isolated supervisor reported Redis, web and worker as running. The installer
created a disposable administrator credential solely to render the protected
login page; it was not a production credential.

Mac Chrome headless 160 was connected to the physical device's isolated
loopback app through a temporary ADB forward. Screenshots were captured in
both themes at 360, 390, 768, 1024, 1440 and 1920 px. At each width, document
and body widths matched the viewport with no horizontal overflow. A 390×560
compact viewport also remained usable. The 12 screenshots are in
[`docs/screenshots/5j1-login/`](screenshots/5j1-login/). Local login styles,
script, tokens and logo endpoints each returned HTTP 200. This is a desktop
browser check of the Android build; physical Android Chrome interaction and
virtual-keyboard behavior remain pending.

The user-supplied logo rendering, login authentication behavior, and Plex
implementation are included in application source revision `accdde5`. The
login eyebrow removal is in revision `f5137e5`.

The isolated runtime has been stopped and removed after verification.

### Read-only production preflight

The production environment was verified from foreground Termux without
printing credentials. The web process and worker both run from
`~/nomad-src-ai-4e4-d29d3cb/admin`; the production data root is
`~/nomad-m2b`, and both process environments point to
`~/nomad-m2b/data/nomad.db` and the private `~/.nomad_env`. The environment
file is mode 600. The supplied production revision `d29d3cb` matches the
active source directory name. Termux does not have Git installed, so this
physical check could not independently run `git rev-parse`. The active
installation has no `current` or `releases` symlink layout; the prebuilt
installer remains fresh-runtime-only and must not be used to update it.

Production health returned HTTP 200, and the 46 MiB production database passed
SQLite `integrity_check` (`ok`, 29 tables). Authentication and LAN access are
both enabled; no password hash or session material was emitted. Node is
v24.23.0 on Android ARM64 with ABI 137. The expected web, worker and Redis
processes were present. The internal-shared, Android-shared and removable
`FF72-BBDE` storage assignments all reported present and read/write. At the
time of inspection, internal shared storage had 33 GiB free and the removable
volume had 53 GiB free. The backup tree contained retained Kolibri 5H.4H
trial/pre-upgrade snapshots and native AI recovery material; this was a
presence check, not a new checksum/restore exercise.

The physical offline test disabled Wi-Fi and mobile data while installing and
starting a second disposable runtime from the verified local archive. Health,
Command Center, File Manager, Easy Setup, login CSS, the theme logo and SQLite
integrity all passed without network access; the managed services stopped
cleanly and the disposable runtime was removed. Wi-Fi and mobile data were
restored to enabled, Wi-Fi reconnected, and production LAN health returned
HTTP 200. No production process, database, account, setting or content was
changed.

### Browser evidence and owner acceptance

The project owner manually accepted both the automatic Plex availability
checker and the modernized login page. Their acceptance closes those two
interface acceptance items; no additional Plex or login tests were performed
for this closeout. The focused Plex suite and responsive login screenshots
remain the recorded technical evidence. The reachable/unreachable live Plex
matrix and physical Android password-toggle/virtual-keyboard interactions were
not independently exercised, and are not represented as test passes.

## Login eyebrow correction and production deployment

The `DIGITAL BASECAMP` eyebrow immediately above **Welcome back** was removed;
the separate branding footer remains. Commit `f5137e5` was built on the Moto
with Node `v24.23.0` and the retained Android dependency tree. Vite required a
temporary 3 GiB Node heap limit during the build; the setting was scoped to the
build command and was not saved to the production environment. No dependency
installation or database migration was run.

The update switched the existing stable source alias to
`~/nomad-src-ai-f5137e5`. The previous source at
`~/nomad-src-ai-4e4-d29d3cb` remains intact. Production runtime data stayed at
`~/nomad-m2b`; the private environment file checksum remained unchanged. The
managed Redis, web and worker processes started successfully. The login route
over LAN returned HTTP 200 and included **Welcome back** without the eyebrow
element. LAN health returned `{"status":"ok"}`, and production SQLite
integrity returned `ok`. No content, accounts, credentials, preferences,
storage assignments, Kolibri state or other user data was changed.

The deployment itself did not include interactive Plex browser checks or
physical Android login/password-toggle/keyboard visual checks. The project
owner subsequently accepted the Plex checker and modernized login page. These
are recorded as user-accepted, not as device/browser tests that were run by
this deployment.

## Final 5J.1 acceptance review

### Automatic Plex checker and login page

The project owner manually accepted both. The matrix records them as
**user-accepted**. The existing 9/9 Plex suite, 4/4 login asset tests, Node 24
typecheck, production build, responsive desktop screenshots, and deployed LAN
login/health responses are supporting verification. User acceptance does not
change the distinction between those results and the live/device interactions
that were not separately tested.

### Easy Setup

Easy Setup's implementation is included in the deployed `f5137e5` source.
Its prior focused profile/catalog suite passed 4/4, and its Node 24 typecheck
and production build passed. The 5J.1 Android isolated runtime returned HTTP
200 for the Easy Setup page. No physical production provisioning run or
content/service install was performed, and no separate user acceptance is
recorded. Classify Easy Setup as **implemented and deployed; functional
production acceptance remains open**.

### Updated application branding

The supplied light/dark full logos and compass icons are byte-identical to
their source assets, are used by shared branding and browser metadata, and
were included in `f5137e5`. Existing RB.2/RB.5 token, asset and theme tests
passed; headless Mac Chrome reviewed both login themes at six widths, and the
Moto deployment returned the current login page over LAN. This confirms the
updated branding assets are deployed. It does not claim a new visual review of
every service interface in 5J.1.

### Reported theme test failures

The available repository reports do not identify two failed theme test names,
assertions, command output or a failing commit. The recorded RB.2 theme suite
passed 3/3, the RB.5 theme/identity suite passed 4/4, and 5J.1 login theme
asset tests passed 4/4. The login rendered in both themes at 360, 390, 768,
1024, 1440 and 1920 pixels without horizontal overflow. Therefore the two
reported failures are classified as **unverified reports, not confirmed
current defects**. This closeout does not guess at their cause or claim to
have reproduced them.

### Android production distribution

The Android ARM64 package remains a verified **isolated-install prototype**,
not the production update mechanism. The retained archive was built from
`accdde5`, is 143.4 MiB compressed, and has SHA-256
`b1f3fb69eacedba000d6b9285bf35b26820d4866b74ca2de23c3f73609cbbf48`. It
passed its archive validator and isolated online/offline installation checks.
The current Moto production installation is still source-based at
`f5137e5`. The prebuilt installer intentionally refuses to overwrite or
upgrade that installation; staged prebuilt upgrades and rollback are not
implemented. The archive predates `f5137e5` and does not include the final
login eyebrow removal.

### Deployment and recovery readiness

The source-based deployment completed without installing dependencies or
running migrations. Production uses `~/nomad-m2b` and the mode-600
`~/.nomad_env`; the environment file hash was unchanged. Health, managed
Redis/web/worker state and SQLite integrity passed after deployment. The
previous source `~/nomad-src-ai-4e4-d29d3cb` is retained beside the active
`~/nomad-src-ai-f5137e5`; no content, accounts, preferences, storage
assignments or service data were changed.

This provides a retained application recovery source and unchanged database
configuration for a source-level recovery. A rollback/recovery switch was not
rehearsed for this deployment, and the package installer does not provide
production rollback. Treat recovery artifacts as **retained, not restore-test
verified**. No automatic rollback was performed.

### Milestone status

5J.1 is **complete for the release-preparation and deployment scope**, with
Plex and login manually accepted by the owner. Easy Setup production
provisioning and the broader service/browser checks in the consolidated
matrix remain open and should carry into 5J.2. The two untraceable theme
failure reports are not a confirmed blocker; any later report should include
the exact test name and output to classify it.
