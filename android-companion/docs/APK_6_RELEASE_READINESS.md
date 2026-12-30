# Companion public release readiness

**NO-GO** for public distribution. APK.5 physical acceptance is conditional. No APK.6 implementation, release signing or publication is authorized by this checklist.

## Mandatory gates

- [ ] Complete a genuine clean installation on a disposable Android emulator or secondary device, including official Termux, prerequisite installation, verified OFFGRID installation, first startup and recovery from interruption. Preserve the production Moto.
- [ ] Resolve or explicitly disposition the current production Backup & Recovery HTTP 500 and update-status HTTP 503 responses. Verify the supported workspace with an authenticated disposable environment before claiming end-to-end compatibility. Production activation stays disabled.
- [ ] Establish a dedicated Companion release signing identity, approve secure key custody and recovery, and verify its public fingerprint. Do not reuse the OFFGRID server signing key or the debug key.
- [ ] Verify signed release artifacts, checksums, package identity and compatibility on supported Android versions. The debug signer cannot be replaced in place by an unrelated release signer. Document an owner-approved transition that preserves needed preferences.
- [ ] Review bundled dependency licenses and notices, including AndroidX, Kotlin and ZXing. Confirm required notices in the final distribution.
- [ ] Publish clear installation, permission, update and recovery instructions, including the Termux source and signature requirements. Obtain explicit approval before publishing an APK or changing release assets.

## Security and reliability

- [ ] Verify authenticated backup access and read-only recovery planning in an isolated runtime. Preserve CSRF, Host and Origin checks and existing authorization.
- [ ] Verify actual Android permission behavior and notification navigation on supported versions beyond the tested Moto where practical.
- [ ] Resolve any security defect found during release signing, package verification or clean-install testing before distribution.

## Platform and deferred checks

- [ ] Fresh credential login, WebView downloads and fullscreen behavior where safely testable.
- [ ] Physical command timeout using a disposable command fixture. Never hang a production command.
- [ ] Independent listener inspection where Android permits it.
- [ ] Hotspot testing remains user-deferred.
- [ ] Document Android background scheduling limits and the absence of guaranteed continuous monitoring or automatic reboot startup.

## Evidence

The [APK.5 report](APK_5_ACCEPTANCE.md) records the physical installation, notification checks, production health and remaining limitations. The existing emulator evidence is useful for UI checks. It does not establish a complete fresh installation.
