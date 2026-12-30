# APK.4 — Network, Connectivity and Diagnostics

**CONDITIONAL PASS** for isolated development. Physical network acceptance requires separate approval. The feature branch remains separate from stable OFFGRID and the public installer.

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

## Physical acceptance plan

With separate authorization, verify the actual Moto's Wi-Fi, hotspot and USB addresses, saved versus active LAN state, peer access from a second device, QR scanning and native sharing. Check listener evidence where Android permits it, and verify unknown states when authentication or socket inspection is unavailable. Test offline local networking, VPN coexistence, reconnect and relaunch without altering production settings.

Carry forward fresh credential login in WebView, file downloads, fullscreen behavior, physical command timeout, independent listener inspection and genuine clean-install acceptance. A real clean installation remains mandatory before public APK distribution. Do not change production Termux permissions, activate an update or begin APK.5 without approval.
