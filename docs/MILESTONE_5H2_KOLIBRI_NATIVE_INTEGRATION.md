# Milestone 5H.2 — Native Kolibri integration

## Result

Implemented the optional Kolibri 0.19.5 service and deployed application revision
`df88053aca53f1619bf235e9e4d9911f929ee066` to the Moto G Power. The
checksum-verified deployment passed the application health check and SQLite
integrity check (`ok`). The Education Platform card participates in the shared
card ordering registry. Easy Setup was unchanged.

## Installation and lifecycle

Settings → Apps exposes installation, version, progress, cancellation, health,
start, stop, restart, verified reinstall and confirmed runtime removal. Native
ARM64 Termux is required. The installer creates a private virtual environment,
uses the SHA-256-pinned Kolibri requirements lock and verifies the bundled
OFFGRID theme wheel. Installation requires access to the package source.
The runtime estimate is 400 MiB, excluding educational content. Installation and
startup are opt-in. The native service adapter manages the process and health
checks with OFFGRID startup, restart and shutdown. Removal retains accounts,
progress and content. Compatible reinstall preserves the data directory.

Kolibri application state and databases stay in private internal storage.
Before first start, the user can select private internal content storage or an
available removable Termux app-specific volume from the storage registry.
The latter uses an OFFGRID-Education directory on that volume. An unavailable
or read-only assignment prevents startup with an error; content is never
redirected. The location is locked after initialization to avoid splitting
content. Education storage is not automatically authorized in File Manager or
Copyparty.

## Origins and security

The OFFGRID application, Kolibri application and interactive educational ZIP
content use separate browser origins. The Kolibri and ZIP gateways use ports
39251 and 39252. Backends bind to 127.0.0.2 on ports 39253 and 39252.
Gateway listeners bind to loopback and, when enabled, the device's local IPv4
interfaces. LAN changes reconcile listeners. No device address is hardcoded.

The application gateway checks the OFFGRID session when authentication is
required. Kolibri keeps its own administrator and learner login and CSRF
checks. Only selected Kolibri cookies reach its backend; OFFGRID credentials
are never forwarded. Cookie responses are restricted to the expected names
and path. Duplicate session cookies are rejected. A legacy duplicate CSRF
cookie is handled using browser ordering while preserving upstream validation.
ZIP requests forward no cookies. Host, origin, method, path and browser
request context are checked. Cross-origin privileged API reads are blocked.
Response framing is scoped to the intended parent and application origins;
nested ZIP frames may use their own origin. OFFGRID's global frame policy is
unchanged. Separate ports alone do not isolate cookies, so gateway filtering
and request validation are essential. LAN HTTP does not encrypt traffic;
use a trusted network.

## Interface and verification

The Command Center card opens the shared Education Platform section with
availability, settings guidance and an embedded Kolibri workspace. Fullscreen
changes the workspace layout without replacing the iframe. The initial theme
bridge synchronizes light and dark preferences. Detailed theme refinement is
deferred to 5H.4.

Focused verification included six automated tests, TypeScript typecheck and
production build. The Moto installed and ran Kolibri 0.19.5 natively. Start,
stop, restart, version and health reporting and removable-volume assignment
persistence were checked. The configured microSD volume was available with
approximately 56.6 GB free at the final check. The deployed application
returned HTTP 200 for health and SQLite integrity returned `ok`.

Android Chrome and Mac Chrome over LAN loaded the production embedded
workspace. Both retained the same iframe through fullscreen entry and exit,
with no horizontal document overflow at the tested viewport sizes. Browser
checks confirmed the child could not read the OFFGRID parent document,
storage or authenticated API response. Direct unauthorized gateway access
was rejected. A disposable isolated instance using the same installed runtime
and gateway was used for administrator setup, learner sign-in, denied learner
access to administration, restart persistence, authenticated LAN access,
CSRF and cross-origin rejection, logout invalidation, video playback and
range responses, and nested interactive HTML5 content isolation. Passwordless
LAN access was checked against the production configuration. The isolated
accounts and test content were removed afterward. Production Kolibri accounts
and lessons were left for the user to configure.

## Limitations and next work

The initial content location selector supports initialization only. The full
content picker and management workflow remain for 5H.3. Detailed visual
integration remains for 5H.4. Theme coverage varies across educational renderers,
which retain their own styling. Installation requires package access and
sufficient free internal space. Listener changes follow the device's IPv4
interfaces; verify access after changing networks. Physical production
learner content was not created or downloaded as part of deployment.
Educational resource licenses and attribution must be checked individually.
Kolibri is MIT licensed; retain upstream and dependency notices when
redistributing.

See the [isolated-origin assessment](MILESTONE_5H1B_KOLIBRI_ISOLATED_EMBEDDING.md)
for the preceding compatibility and security findings.
