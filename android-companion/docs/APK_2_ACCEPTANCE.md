# APK.2 — Native launcher and server management

**CONDITIONAL PASS · GO for separately authorized physical acceptance.**
Implementation and isolated emulator checks are complete. No physical
lifecycle testing or permanent Termux permission changes were performed.

## Artifact and verification

- Version 0.2.0, application ID `com.glowview.offgrid`, minimum API 29,
  target API 36. The locally retained, unpublished debug APK is
  `artifacts/offgrid-companion-0.2.0-debug.apk` (28,740,096 bytes,
  approximately 27.41 MiB). SHA-256
  `df528f1e7aa918973cd614bb589c5153c79907699ba8957f5421b6bf33bfa8d2`.
- Offline Gradle debug build and Android lint passed. Lint reported 0 errors
  and 13 warnings. Eight JVM tests, four probe fixture tests and four
  lifecycle adapter fixture tests passed. The APK signature verified and
  the retained build has `ALLOW_TEST_TERMUX=false`.
- The ARM64 API 36 emulator used a dedicated ADB server and a separate
  test-only Termux service package. The fixture never executes shell commands
  or touches production files. Its debug-only build is not distributed.
- Exercised simulated start, running-state duplicate-start prevention,
  confirmed stop and restart, failed start, missing and delayed callbacks,
  nonzero exit, permission revocation and regrant, manual refresh, app
  backgrounding during startup, automatic start and navigation, relaunch
  preferences, light/dark appearance, and local WebView navigation.
  The fixture WebView remained accessible without command permission and
  while emulator Wi-Fi and mobile data were disabled. Both radios were
  restored. An emulator fixture foreground-service timeout interrupted one
  test interaction; the test-only service configuration was corrected.
- The actual Termux lifecycle adapter was tested against disposable local
  shell fixtures, not on the Moto. Actual OFFGRID login, file downloads,
  fullscreen media and physical lifecycle operations still need device
  acceptance. The isolated emulator was stopped.

## Screenshots

Screenshots use synthetic emulator state.

[Light stopped](screenshots/apk2-light-stopped.png) ·
[Light running](screenshots/apk2-light-running.png) ·
[Dark running](screenshots/apk2-dark-running.png) ·
[Stop confirmation](screenshots/apk2-stop-confirm.png) ·
[Termux setup](screenshots/apk2-setup-dark.png) ·
[Permission setup](screenshots/apk2-setup-permission.png) ·
[Timeout](screenshots/apk2-timeout.png)

## Safety and limitations

The app uses the official Termux RUN_COMMAND interface and pins the
F-Droid Termux signer. Android permission and Termux's
`allow-external-apps=true` grant broad command execution as Termux.
The guided setup explains both and revocation. The app does not edit private
Termux configuration or silently grant permission. A refused command may
also indicate the Termux property is disabled.

The fixed adapter accepts only start, stop and restart. It verifies the
pinned launcher and supervisor, canonical managed root, selected release
metadata and reviewed revision before invoking the existing launcher.
A nonblocking adapter lock spans the operation; the existing supervisor
remains responsible for processes. Unknown states, unsupported releases and
unverified control bindings disable mutations. The probe checks PID start
times and the web process working directory against the selected release.
This does not independently authenticate executable contents. HTTP health
is checked separately; neither local health nor a wildcard listener proves
external LAN reachability. After a timeout the outcome is unknown and no
lifecycle request is automatically retried.

The WebView restricts requests to the exact loopback origin, keeps first-party
cookies, blocks mixed content and file/content URL access, and has no
JavaScript bridge. User-initiated HTTPS links open externally. File selection
uses Android's picker and local downloads use a user-selected destination.
Interrupted WebView connections offer explicit reconnection. No reboot
startup or production permission changes are included.

## Storage

Mac free space was approximately 13 GiB before, 12 GiB during testing and
11 GiB at the final check, as reported by `df -h`. This is a rounded
volume reading, not a precise attribution. The existing 5.7 GiB toolchain
was reused. The retained APK and screenshots add roughly 28 MiB and
under 2 MiB respectively; Gradle and emulator state also consume space.
Task-created temporary screenshots and logs were removed after preserving
the selected screenshots and test summaries in the report.
No physical Moto storage was queried or changed. Mac storage is below the
20 GiB warning threshold. No production or recovery artifacts were removed.

## Physical acceptance plan

Obtain exclusive Moto access and separate authorization before installing
the debug APK or changing Termux permissions. Check available storage and
preserve the original permission and property values. First verify local
viewing and read-only identity. With explicit service-interruption approval,
test start, duplicate start prevention, stop confirmation and restart,
including readiness and failure recovery. Verify launch preferences,
background/foreground behavior, local login and session persistence,
file selection, downloads and fullscreen where practical. Restore the
original Termux property and Android permission state, then verify production
health and release identity without changing LAN settings. Record storage,
screenshots and any limitations. Do not activate v1.0.1 or begin APK.3.
