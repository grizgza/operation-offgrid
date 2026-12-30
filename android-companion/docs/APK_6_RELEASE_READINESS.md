# Companion release readiness

**APK.6A — CONDITIONAL PASS. APK.6B — NO-GO for a release candidate.**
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

## Clean-install evidence

The existing ARM64 Android 16 emulator ran with a read-only base and a
temporary overlay. The genuine F-Droid Termux 0.118.3 APK matched the
Companion's pinned certificate. Fresh emulator app data, a fresh Companion
launch, device/storage checks, supported Termux detection and permission
grant were exercised. Termux prerequisites were installed from its official
repository after a stalled mirror and a configuration prompt. The Node
executable initially reported a missing C++ symbol; the documented libc++
repair was started. This does not establish a working Node runtime.

The test stopped before downloading or installing OFFGRID when Mac available
space fell beyond the approved 4 GiB global allowance. The emulator was
stopped and its temporary overlay removed automatically. The cause of the
entire global decrease was not established. Do not treat the earlier
physical installer test or mocked setup as a complete Companion clean install.

The official v1.0.0 installer is pinned by size and SHA-256 in the Companion.
Its independently established production-signing fingerprint and prior
signed-manifest and physical installation evidence are recorded in
[the public distribution record](../../docs/OFFGRID_PUBLIC_V1_0_0_DISTRIBUTION.md).
A checksum obtained only from the download location would be insufficient.
The published bytes were not downloaded again in this attempt.

- [ ] Resume a genuine isolated clean install within a newly confirmed storage
  budget. Verify package download, hash, transfer, prerequisites, actual
  install, launcher detection, startup, Command Center, Easy Setup, relaunch,
  restart and offline operation. Preserve the production Moto.
- [ ] Verify the corrected server through a separately signed managed
  correction after approval. Test authenticated backup and read-only
  recovery planning on the corrected isolated release.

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

- [ ] Fresh credential login, WebView file downloads and fullscreen behavior
  in an isolated authenticated runtime.
- [ ] Physical timeout handling with a disposable command fixture and
  independent listener inspection where Android permits it.
- [ ] Permission and notification behavior across supported Android versions.
  Hotspot testing remains user-deferred.
- [ ] Signed release install/update verification and publication authorization.

## Evidence and storage

The isolated server build, TypeScript check, two resource tests and compiled
HTTP security test passed. Companion unit tests (25), debug build and lint
passed. The latest debug APK is 30,164,719 bytes, SHA-256
`98889535755a9997acd2abe60c95a85c4be7a7cb1595e4189df97ca2686ad932`.
It is a development artifact, not a signed release candidate.

Mac free space was approximately 12.02 GiB before the work, reached about
6.15 GiB during the test, and was approximately 7.70 GiB at closeout.
The task's temporary emulator overlay reached about 1.2 GiB. Build outputs,
the downloaded Termux APK and existing caches also consumed space. The
remaining global decrease cannot be attributed to this task from the
available measurements. The Moto remained approximately 28.20 GiB free;
production health returned HTTP 200. No production lifecycle changes were made.

A 31 MiB compiled server build was retained. Automatic review rejected its removal because ownership of the full build directory was uncertain. Task-created temporary helpers and downloads were removed.
