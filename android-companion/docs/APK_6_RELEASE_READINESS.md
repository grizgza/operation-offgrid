# Companion release readiness

**APK.6A — CONDITIONAL PASS. APK.6B preparation — GO with gates. Public distribution — NO-GO.**
Feature freeze remains in effect. APK.5 physical evidence is retained in
[the acceptance report](APK_5_ACCEPTANCE.md). No public APK, permanent signing
key, server update or production backup was created in this work.

## Workspace and update status

- The ordinary local OFFGRID route and API both returned HTTP 500 for Backup &
  Recovery. The Companion uses the same workspace route. Read-only inspection
  found the packaged backup workspace, worker, engine and service adapter
  absent from the active release. The server dynamically imports the workspace
  before completing authorization, so the missing module explains the
  failure. The available log did not contain a matching exception traceback;
  no claim is made about the precise original exception text. No retired
  storage path was established as the cause.
- The local correction fails closed with a generic 503 when authorization
  cannot load, and packaging now checks the required backup and update
  resources. The corrected compiled server passed isolated HTTP checks for
  workspace rendering, missing-resource 503 handling, synthetic archive verification,
  CSRF, cross-origin and unauthenticated access. The resource test also loads the real worker
  and rejects missing and linked resources. Production is unchanged.
- Update status returned HTTP 503 with the runtime-marker restriction.
  Browser update operations require an explicitly isolated target; production
  is not such a target. The Companion now reports that restriction without
  presenting an empty transaction list or a successful recovery check.
  Other errors remain unconfirmed. Production activation stays disabled.
- A server correction requires a separately reviewed, signed managed release
  with complete built resources. Build and verify the package, source
  compatibility, trust, storage and fresh paired recovery checkpoint in
  isolation first. Obtain separate approval for production preparation and
  activation. Preserve existing releases and checkpoints; do not roll back
  automatically. The retained production package is unchanged.

## Revised clean-install strategy

The owner selected the Moto G Power (2026) for the genuine clean-install
exercise. The emulator clean-install attempt remains incomplete. Preserve its
existing evidence and do not allocate another emulator image or overlay for
this purpose. Earlier physical and mocked tests do not establish a fresh
Companion-driven installation.

APK.6B may prepare the permanently signed Companion release candidate and
corrected OFFGRID installer before the physical clean-install test. Signing,
release publication and destructive device preparation each require their own
approval. No clean-install operation or device change is authorized now.
Public distribution remains NO-GO until the real physical wizard passes and
the owner authorizes publication.

The source correction at 2aa9654 checks that backup and update resources are
present and makes the workspace fail closed when required resources cannot
load. The isolated compiled-server checks and resource tests passed. The
published v1.0.0 installer and its pinned checksum remain unchanged. Its
missing resources are not repaired by changing the Companion alone.

The corrected distributable is still pending. Build from a committed source
revision with the verified Android dependency base and Node 24, run
verify-production-resources.mjs against the compiled output, validate the
Android archive and native ABI, then create and verify a separately identified
signed fresh-install bundle. The existing public installer builder and
installer pin the old revision; update their identity checks and manifests for
the new bundle without replacing the published v1.0.0 asset. Verify every
resource in the final bundle, its signature, checksum, installation and
authenticated backup workspace in isolation before updating the Companion
pin, download policy and wizard labels. Do not claim an unsigned build or
the old published installer is the corrected distributable.

The production signing vault is not mounted and worktree-local build inputs
are unavailable. The Mac has approximately 9.7 GiB free, below the 10 GiB
large-build approval threshold. No large build or signing was performed.
The verified base archives and dependencies exist in the main checkout;
reuse them through an explicitly validated build input location rather than
copying whole trees. Recheck storage and secure vault identity before signing.
Do not generate new keys or modify the production server. The pinned
Node 24 toolchain is available separately. Build inputs must be checksum
verified at their original location before use. The new installer needs a
distinct immutable identity and a pinned digest in the Companion; do not
silently change the existing release tag or asset.

## Physical clean-install gate

After a separately approved device retirement and permanent Companion signing,
use the exact signed Companion and corrected verified installer. Start from
the genuine fresh Termux state. Do not inject files, preconfigure Termux or
skip wizard steps. Capture manual interactions, elapsed time, peak storage
and final footprint. Verify authenticity, transfer, dependency installation,
progress, interruption/resume, launcher and Command Center, Easy Setup,
offline operation, LAN/QR sharing, login, downloads, fullscreen, Backup &
Recovery, update restrictions, notifications, lifecycle, reboot recovery and
Companion relaunch. Record failed or unavailable checks explicitly.

### Future device retirement manifest — approval required

These are Android application identities and their proposed private-data
scopes, not an instruction to delete paths. Confirm installed packages,
canonical paths and actual content before asking for exact retirement
approval. Use Android's supported uninstall flow for approved applications.
Never remove shared content using a wildcard.

| Application | Proposed scope | Disposition |
| --- | --- | --- |
| Companion, com.glowview.offgrid | /data/user/0/com.glowview.offgrid | Uninstall only after approval; includes app data. |
| Termux, com.termux | /data/user/0/com.termux | Uninstall only after approval; includes files/home, files/usr, OFFGRID releases, configuration, logs, databases and local checkpoints. |
| Termux:API, if installed | /data/user/0/com.termux.api | Verify package and scope first. |
| Termux:Boot, if installed | /data/user/0/com.termux.boot | Verify package and scope first. |
| Termux:Widget, if installed | /data/user/0/com.termux.widget | Verify package and scope first. |
| Termux:Styling, if installed | /data/user/0/com.termux.styling | Verify package and scope first. |
| Termux:Tasker, if installed | /data/user/0/com.termux.tasker | Verify package and scope first. |
| Termux:Float, if installed | /data/user/0/com.termux.float | Verify package and scope first. |

Android may also remove app-specific external directories when uninstalling.
Review /storage/emulated/0/Android/data/com.termux and
/storage/emulated/0/Android/data/com.glowview.offgrid, plus each installed
add-on's corresponding directory, for unique content first. Check removable
storage equivalents separately. The exact residual shared-storage paths,
startup helpers, installation packages, local backup copies and Android
settings must be inventoried read-only and presented as a separate exact-path
manifest. Their locations and ownership are unresolved until verified.
Do not remove any path that cannot be classified safely.

Independently stored ROMs, saves, books, maps, ZIMs, AI models, music,
videos and educational content are excluded. If any are inside an uninstall
scope, stop and obtain an approved preservation plan first. Preserve Mac
repositories, encrypted vaults, signing material, independent backups and
external archives. No factory reset is proposed.

## Security and compatibility

The manifest requests Internet, network state, notification and Termux
RUN_COMMAND permissions. The application exports its launcher activity; the
result receiver is private and uses a one-use callback. The merged debug
manifest also exports the Compose preview activity. The AndroidX profile
installer receiver is exported with the system DUMP permission. Review the
merged release manifest and confirm debug tooling is absent before signing. Commands are fixed assets
with bounded arguments. Setup transfers a pinned installer through a
short-lived loopback socket with a random token, exact Host check, no Origin
and bounded headers. Download redirects require approved HTTPS hosts and
standard ports. No privileged JavaScript bridge is exposed.

The WebView permits the local OFFGRID origin, blocks other subresources,
disables file and content access, and hands user-initiated HTTPS links to
Android. File selection uses the system picker. Session cookies remain local;
OFFGRID continues to enforce its authentication, Host, Origin and CSRF
policies. Diagnostics use selected fields instead of raw logs. Notifications
are opt-in and avoid private contents. Application backup and device-transfer
rules exclude private preferences and files.

RUN_COMMAND grants broad Termux execution capability to a permitted app when
Termux external access is enabled. This is a high-impact permission boundary,
not a per-command Android permission. The Companion limits its own callers
to predefined operations. Users must trust the installed APK and explicitly
enable Termux access. Android may suspend background work. No guaranteed boot
startup or continuous monitoring is provided.

Minimum SDK 29, target SDK 36. Fresh server installation requires ARM64
Termux and Node 24 / ABI 137. F-Droid Termux is the only accepted distribution.
Android 16 ARM64 was exercised in the emulator and prior Moto acceptance.
Other Android versions and devices remain unverified. The server is native
Termux software; the Android UI is not a standalone server.

## Signing and distribution

The current package identifier is `com.glowview.offgrid`, version 0.5.0,
version code 5. The development APK uses the Android debug signer. Its
certificate is not a release trust anchor. The local test certificate SHA-256
is `fa78abec16b8b7b3a9fbdb0d5f422ccc715b8b76297437e80eeb664429c2c923`.
The release build currently has no permanent signing configuration.

- [ ] Obtain approval for a dedicated Android release signing key and secure
  encrypted custody. Keep the private key out of Git, arguments, logs and
  plaintext temporary files. Never reuse the OFFGRID server update key.
- [ ] Create and independently verify an encrypted key backup and document
  recovery. Restrict access to the signing owner. Publish only the public
  certificate SHA-256 and artifact checksums after approval.
- [ ] Configure release signing through protected local inputs, disable test
  hooks, increment version code monotonically, and verify the signed APK with
  `apksigner verify --verbose --print-certs`. Verify future updates against
  the same certificate and a higher version code.
- [ ] A differently signed debug APK cannot normally be updated in place.
  Prefer a separately identified release app for side-by-side evaluation.
  Recreate nonsecret preferences manually, or design an explicitly approved
  transfer. Do not uninstall the current app or modify Termux data as part
  of this plan.
- [ ] Obtain approval before signing or publishing a release artifact.

## Dependencies and notices

The direct AndroidX/Compose, Kotlin and ZXing dependencies use Apache 2.0
licensing. Retain upstream Project N.O.M.A.D. attribution and the repository
license. Verify transitive dependency notices and licenses against the
release runtime dependency inventory before distribution. Debug-only UI
tooling is not intended for release. Versions are pinned through Gradle;
a complete release dependency vulnerability review remains a gate.

## Remaining acceptance

- [ ] Approve permanent Companion signing and secure custody, then prepare
  and verify the release candidate and corrected OFFGRID installer.
- [ ] Review and separately approve the device-specific retirement manifest.
- [ ] Execute the genuine physical clean install and checks listed above.
  Keep production update activation restricted.
- [ ] Resolve outstanding WebView downloads/fullscreen, command timeout and
  listener inspection where practical; record any limitations.
- [ ] Obtain separate publication approval after physical acceptance.
  Hotspot testing remains user-deferred.

## Evidence and storage

The isolated server build, TypeScript check, two resource tests and compiled
HTTP security test passed. Companion unit tests (25), debug build and lint
passed. The latest debug APK is 30,164,719 bytes, SHA-256
`98889535755a9997acd2abe60c95a85c4be7a7cb1595e4189df97ca2686ad932`.
It is a development artifact, not a signed release candidate.

For the revised strategy review the Mac reported approximately 9.7 GiB
available before documentation edits. No device operations, new builds,
signing, or emulator allocations were performed for that review.

Mac free space was approximately 12.02 GiB before the work, reached about
6.15 GiB during the test, and was approximately 7.70 GiB at closeout.
The task's temporary emulator overlay reached about 1.2 GiB. Build outputs,
the downloaded Termux APK and existing caches also consumed space. The
remaining global decrease cannot be attributed to this task from the
available measurements. The Moto remained approximately 28.20 GiB free;
production health returned HTTP 200. No production lifecycle changes were made.

A 31 MiB compiled server build was retained. Automatic review rejected its removal because ownership of the full build directory was uncertain. Task-created temporary helpers and downloads were removed.
