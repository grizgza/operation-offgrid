# APK.2 — Native launcher and server management

**CONDITIONAL PASS · GO for separately authorized APK.3.**

The physical Moto accepted the managed lifecycle and local WebView flows.
The limitations below remain open. APK.3 has not started.

## Artifact and prior verification

- Version 0.2.0, application ID `com.glowview.offgrid`, minimum API 29,
  target API 36. The retained unpublished debug APK is
  `artifacts/offgrid-companion-0.2.0-debug.apk`.
- APK SHA-256 `df528f1e7aa918973cd614bb589c5153c79907699ba8957f5421b6bf33bfa8d2`.
  The installed base APK measured 28,740,096 bytes (27.41 MiB). Total
  Android app-data and compilation footprint was not separately measured.
- Reused offline Gradle build and lint evidence, eight JVM tests, four probe
  fixture tests and four lifecycle adapter fixture tests. Lint reported zero
  errors and 13 warnings. The retained APK signature verified and
  `ALLOW_TEST_TERMUX=false`.
- The isolated API 36 emulator and shell fixtures covered simulated failures,
  missing or delayed callbacks, nonzero exit, permission changes, timeout,
  backgrounding and navigation. No test-only Termux service is distributed.

## Physical Moto acceptance

| Check | Result |
| --- | --- |
| Installation and launcher | Installed the existing APK over the Companion. Native launcher, branding, running status and controls rendered. |
| Appearance | System and explicit light and dark launcher appearances observed. Restored System. |
| Termux setup | Enabled `allow-external-apps=true` and granted `com.termux.permission.RUN_COMMAND` to the Companion only, as approved. Both remain enabled. |
| Managed lifecycle | Running state detected, Start disabled while running, Stop confirmation canceled once, Restart completed, Stop completed, stopped state detected, and Start restored service. Controls followed transition states. |
| Startup preferences | Automatic start and Command Center navigation worked after relaunch. Backgrounding during start did not interrupt startup. Manual Stop did not trigger an unwanted restart. Restored original launch preferences. |
| WebView | Command Center rendered and local navigation and native Back worked. Closing or force-stopping the Companion left OFFGRID healthy. |
| Offline | Temporarily disabled Wi-Fi and mobile data, opened a local feature page, and restored both radios to their original enabled state. |
| Permission failure | Revoked the Companion permission and observed the setup-required state; local viewing remained available. Regranted the approved permission. |

### Observed timings

Times are wall-clock UI confirmation to HTTP observation over USB, sampled
at approximately 250 ms. These are single observations, not performance
benchmarks. Restart reached healthy HTTP in 31.60 s, with HTTP unavailable
for approximately 18.55 s. Stop reached the first unavailable response in
12.30 s. Start reached the first healthy response in 8.63 s; the launcher
finished its own state verification afterward.

### Integrity and limitations

The active installed revision remained
`6e9598abd22ae98ac1abacb841fa558ff673015c` before and after testing.
This is the identity observed on the device, rather than an assumption based
on the pending release label. No candidate activation was performed.

Before and after, the pinned launcher/core checks passed, SQLite reported
`ok` with 33 migration rows and 29 tables, the expected core processes
were present with one web process, and eight checkpoint manifests verified.
HTTP health was 200 after testing. APP_KEY was present and the persistent
key source, environment and storage-assignment configuration matched retained
checkpoint evidence. The aggregate configuration fingerprint changed during
WebView use; session files are mutable. A per-file pre-test snapshot was not
retained, so complete byte-for-byte configuration equality is unverified.
No content or service configuration was edited.

The existing authenticated/passwordless local session rendered the page.
A fresh credential login was not exercised. File picker, download and
fullscreen interactions were not physically verified. Forced command failures,
timeouts and unknown-listener cases remain covered by isolated fixtures;
no production process was deliberately hung or corrupted. LAN reachability
was not established by local or USB health checks.

## Permission and security

The official Termux RUN_COMMAND interface requires both the Android
permission and `allow-external-apps=true`. This permits broad execution as
Termux, so grant it only to trusted applications. The Companion uses fixed
management operations, verifies its launcher and release bindings, and does
not accept arbitrary user commands. The guided setup explains the settings
and revocation. Permission denial blocks management, not local viewing.
No automatic retry follows an uncertain lifecycle timeout.

## Screenshots

Physical screenshots are cropped to omit device status and navigation bars.

[Dark running](screenshots/apk2-moto-dark-running.png) ·
[Light running](screenshots/apk2-moto-light-running.png) ·
[Stopped](screenshots/apk2-moto-stopped.png) ·
[Command Center](screenshots/apk2-moto-command.png) ·
[Termux setup](screenshots/apk2-moto-setup.png)

## Storage

Before: Mac approximately 11 GiB free (`df -h`, rounded), Moto
6,964,276 KiB (6.64 GiB) free. After: Mac approximately 11 GiB,
Moto 7,011,444 KiB (6.69 GiB) free. Both are below the 20 GiB warning
threshold. The Moto difference includes ordinary system activity and is
not a measure of APK allocation. Only task-created diagnostic files were
removed; production and recovery artifacts were retained.
