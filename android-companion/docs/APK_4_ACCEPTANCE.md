# APK.4 — Network, Connectivity and Diagnostics

**CONDITIONAL PASS** for isolated development and authorized physical Wi-Fi acceptance. Hotspot acceptance remains deferred. The feature branch remains separate from stable OFFGRID and the public installer.

## Implementation

The native Connect screen observes Android network callbacks and displays available interfaces, local addresses, Android internet validation, the configured port and localhost health. Wi-Fi, Ethernet and recognized hotspot/USB interfaces can supply connection links. Cellular and VPN addresses are contextual only. Private IPv4 and IPv6 ULA literals are supported, and link-local addresses are not shared. Hotspot interface detection depends on what Android exposes.

Saved LAN settings and active LAN state come from the existing access page when it is accessible. Authentication or missing data can leave these unknown. The fixed read-only Termux probe reports socket evidence when `ss` is available; this is not proof of process ownership or peer reachability. A bounded request to the device's own address is separately labeled. Other-device reachability remains **Not verified**. No peer scanning, automatic LAN changes or privileged bridge is used.

The local QR encoder is ZXing Core 3.5.3 (Apache License 2.0). Copy and Android's share sheet use the selected numeric URL without credentials. The QR refreshes when its address or port changes. Network settings are opened only on user request.

Diagnostics reuse the server's authenticated service diagnostic and installed-service endpoints where available. The screen shows bounded status, uptime and categorized lifecycle events, storage and permission evidence. It does not display raw server logs. Offline readiness distinguishes installation and running state from unverified content availability. Missing information remains unknown. The previewed export uses an allowlist of structured fields; local addresses are opt-in and no automatic upload occurs.

## Verification

- Offline incremental `assembleDebug`, `testDebugUnitTest` and `lintDebug` passed. JVM tests 18/18. Lint reported 0 errors and 20 warnings.
- Disposable shell probe fixtures 13/13 passed, including configured-port listener selection.
- JVM tests cover address classification, unsafe URL rejection, IPv6 formatting, QR encode/decode, access parsing and report redaction.
- Android 16 ARM64 emulator with synthetic local HTTP responses showed localhost health, saved/active LAN, unknown socket evidence, a device-address response and unverified peer reachability independently. Disabling and restoring emulator Wi-Fi removed and restored the local connection choice. No physical Moto was accessed.
- Light and dark screens were inspected. The Share action opened Android's native chooser; the report preview was inspected with addresses excluded. Emulator screenshots were captured before a final offline-readiness wording refinement. No real peer connection or physical Termux integration was tested.

### Emulator screenshots

| View | Dark | Light |
| --- | --- | --- |
| Connect | [Dark](screenshots/apk4-connect.png) | [Light](screenshots/apk4-connect-light.png) |
| QR and sharing | [Dark](screenshots/apk4-qr-dark.png) | [Light](screenshots/apk4-qr-light.png) |
| Diagnostics | [Dark](screenshots/apk4-diagnostics-dark.png) | [Light](screenshots/apk4-diagnostics-light.png) |

## Artifact and storage

Local debug APK `artifacts/offgrid-companion-0.4.0-debug.apk` is 29,916,104 bytes. SHA-256 `5aa49bd201eb8969c7ebef02cf04d4b51a9f7960031ab95d4a85c38e8c1953d3`. APK signature verification passed with the development signer. The APK and SDK caches remain local and are excluded from Git. The adjacent checksum is tracked. This debug build is not a public release.

Mac free space was approximately 13.75 GiB before work and 12.28 GiB at the latest check. APFS availability fluctuated during work, briefly reaching about 9.94 GiB; only an incremental offline build was run at that point. The existing SDK, AVD and build tree were reused. The task-created emulator and fixture server were stopped and the emulator reverse rule removed. No physical Moto storage was measured or changed; its last supplied baseline was approximately 28.22 GiB. No retained artifacts were cleaned up.

## Physical Moto acceptance

The original v0.4.0 APK (`5aa49bd2…`) upgraded the existing Companion in place with a matching signer and retained Run Command permission. The physical device exposed a legacy environment-file layout that left the port unconfirmed. A focused correction reads the supported legacy environment, distinguishes the server-reported listener from independent socket evidence, and avoids labeling unknown service status as installed. Android backup and device-transfer exclusions were made explicit after lint review. The corrected debug APK was installed in place and checked on the Moto.

- Final APK: `artifacts/offgrid-companion-0.4.0-physical-debug.apk`, 29,918,055 bytes, SHA-256 `cdda6269ada84bc8796a1563de50361c7335a8fe65172e6efcabde4d4dbe7f3c`. Debug only.
- Wi-Fi address and port matched the device and the server-reported listener. The Mac independently reached TCP/HTTP over Wi-Fi, rendered the Command Center in Chrome and received HTTP 200 for Retro Games. The Companion WebView rendered the Command Center. Other-device reachability remains explicitly unverified in the app itself.
- Copy and the native share chooser were exercised without sending. QR enlargement worked. A local decoder read the captured physical QR and matched its advertised URL. A separate phone scan was not performed.
- Light and dark Connect and Diagnostics screens were inspected. System appearance and launch preferences were restored. Wi-Fi was briefly disabled and re-enabled. The connection choice disappeared while disconnected, localhost health remained available, and the same address returned after reconnection. A changed address, hotspot, USB tethering, VPN and a second mobile client were not tested. The owner elected to skip hotspot testing.
- The diagnostics screen reported the active revision, Android/architecture, Termux permission, storage and service states. Redis returned PONG; Kolibri and Copyparty were reported running. Independent socket inspection remained unknown under Android restrictions. Server-reported binding was wildcard.
- The report preview excluded addresses by default, and the Android chooser opened without sharing. No credentials or private paths were included in the exported field allowlist.
- Read-only checks confirmed production `6e9598a`, HTTP 200, SQLite integrity `ok`, 33 migration rows, zero pending transactions, 13 authorized roots, and the retained `14c660c` release. The application key matched three recorded checkpoint fingerprints; current configuration matched the examined active-checkpoint entries. Eight transaction checkpoint directories were present. This did not re-verify every checkpoint archive or user file.
- Authentication was disabled in the existing production settings, so fresh credential login was not exercised. WebView downloads, fullscreen playback and forced command timeouts were not exercised. No production authentication or service settings were changed.

### Sanitized physical screenshots

| Screen | Dark | Light |
| --- | --- | --- |
| Connect | [Dark](screenshots/apk4-moto-connect-dark.png) | [Light](screenshots/apk4-moto-connect-light.png) |
| Diagnostics | [Dark](screenshots/apk4-moto-diagnostics-dark.png) | [Light](screenshots/apk4-moto-diagnostics-light.png) |

Connect screenshots are cropped and the address is redacted. QR images are excluded because they encode the local address.

### Physical correction verification and lint

Offline debug build, 18/18 JVM tests and 14/14 disposable shell fixtures passed. Lint reported 0 errors and 19 warnings after adding explicit backup/transfer exclusions. The remaining warnings were classified as follows.

- Security and privacy — WebView JavaScript is required for the local UI. Navigation and subresources are restricted to the loopback origin, file/content access is disabled, and no JavaScript bridge is exposed. The Termux executable path warning concerns the fixed official Termux installation path.
- Compatibility and reliability — the synchronous preference commit clears the installation-pending flag; the existing behavior is retained. The storage check uses immediately available bytes conservatively. Five version-update notices are deferred to dependency maintenance.
- Performance and cosmetic — nine KTX suggestions and one obsolete resource qualifier do not block acceptance. No accessibility warnings were reported.

Mac available space was approximately 12.78 GiB before and 11.10 GiB at the final check, below the 20 GiB warning threshold. APFS free space fluctuated during incremental builds and browser testing; the full difference cannot be attributed to this task. Moto free space was approximately 28.22 GiB before and after. Only the Companion update and temporary helpers affected device storage. The temporary helper files and USB forward were removed. No production restart or update occurred.

**GO for separately authorized isolated APK.5 development.** Physical hotspot and the outstanding checks below remain conditional. Public APK distribution remains NO-GO until genuine clean-install acceptance.

## Physical acceptance plan

With separate authorization, verify the actual Moto's Wi-Fi, hotspot and USB addresses, saved versus active LAN state, peer access from a second device, QR scanning and native sharing. Check listener evidence where Android permits it, and verify unknown states when authentication or socket inspection is unavailable. Test offline local networking, VPN coexistence, reconnect and relaunch without altering production settings.

Carry forward fresh credential login in WebView, file downloads, fullscreen behavior, physical command timeout, independent listener inspection and genuine clean-install acceptance. A real clean installation remains mandatory before public APK distribution. Do not change production Termux permissions, activate an update or begin APK.5 without approval.
