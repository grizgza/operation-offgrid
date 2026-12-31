# APK.6 release readiness

**APK.6B — CONDITIONAL PASS. The corrected permission flow passed on the
physical Moto. Full clean-install acceptance remains open. Public distribution — NO-GO.**
Feature freeze remains in effect. The public v1.0.0 release is unchanged.

## Candidate identities

| Artifact | Identity |
| --- | --- |
| Server fresh installer | offgrid-v1.0.2-android-arm64.tar.gz |
| Server source | fe7e08ef1e2c8c5b08d4a044cee90c800938050e |
| Server size | 152,586,965 bytes |
| Server SHA-256 | e7659021787754090ffc8e3c060d4e53361012697d5076ea1abff13050e0671e |
| Server signing SPKI SHA-256 | 43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af |
| Companion source | 624e37cb4f5b61cbc2ea827a8377749090d21475 |
| Companion ID / version | com.glowview.offgrid / 1.0.1, code 10001 |
| Companion APK | operation-offgrid-companion-v1.0.1.apk |
| Companion size / SHA-256 | 23,906,231 bytes / `3816997c7a456c72054938fe79d359af272677a15658bcf401bfd71fa4a1ce81` |
| Companion certificate SHA-256 | a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90 |

The server source preserves the accepted v1.0.1 functionality, adds the
maintenance-resource packaging check and fail-closed workspace handling, and
includes the existing installer and update restrictions. The v1.0.2 tag was
absent from published tags and releases at preflight. No tag or release was
created. The signed fresh distribution binds the entire payload and installer
scripts in its Ed25519 manifest. It is not a managed upgrade envelope.
The Companion pins the archive size, digest, revision and publisher key and
verifies the signed inventory before transfer. The Termux installer verifies
the signature again. Production browser activation remains disabled.

The published download URL will work only after separate publication.
Prepublication testing uses the system file picker to select the actual signed
candidate locally. There is no private URL or verification bypass.

## Signing and verification

A dedicated RSA-3072 Android PKCS12 store was created in the encrypted
production vault. Its encrypted copy on the independent encrypted HDD vault
was reopened with the owner and its certificate fingerprint verified. The
APK signature and alignment passed; the certificate matches the backup.
No keystore, password or private key is in Git. Retain both vaults and the
owner's credential-manager entry for future updates. Future APKs must use
this same identity and a higher version code.

The Android release build and lint passed with 0 lint errors and 22 warnings. All 29 JVM tests passed across the full suite and the separately enabled
real-candidate test, including
the actual signed server candidate, untrusted keys and tampered content.
The clipboard command passed 6 disposable-home tests.
The probe and control fixture suites passed 7/7 each, and public installer
tests passed 5/5. The full server inventory verified 58,282 files and 59
symlinks, including required Backup & Recovery resources. Native execution
and a genuine fresh Termux installation remain unverified for this candidate.

The APK requests Internet, network state, notifications and Termux Run Command.
The launcher activity is exported, the command-result receiver is private,
and the AndroidX profile receiver requires the system DUMP permission.
The release is not debuggable. The archive scan found no private key or
keystore files. Retain upstream attribution and third-party notices.

## Branding

The supplied light and dark master PNGs are bundled unchanged. System follows
Android's effective appearance; explicit Light and Dark selections persist.
The existing compact launcher and notification icons remain unchanged.
Read-only emulator UI checks verified live system switching, explicit dark
selection and relaunch persistence. Screenshots show the actual signed APK
in an isolated emulator without a clean-install test.

[Launcher light](screenshots/apk-6b/launcher-light.png) ·
[Launcher dark](screenshots/apk-6b/launcher-dark.png) ·
[Setup light](screenshots/apk-6b/setup-light.png) ·
[Setup dark](screenshots/apk-6b/setup-dark.png) ·
[Compact setup](screenshots/apk-6b/setup-compact.png) ·
[Tablet setup](screenshots/apk-6b/setup-tablet.png)

## Physical clean-install acceptance

The owner explicitly authorized loss of OFFGRID and Termux application data,
including content within those environments. No additional backup or
preservation was requested. General shared storage and unrelated apps were
not removed. Prior private inventory evidence remains in the encrypted vault.

- [x] Verify both candidate SHA-256 hashes, APK v3 signature and certificate,
  and the server Ed25519 signature and complete payload inventory.
- [x] Uninstall the existing Companion and Termux through Android. Both
  uninstalls succeeded. Neither package nor their app-specific external
  directories remained in the accessible inventory. Port 8080 refused
  connections and no associated processes were observed.
- [x] Install and launch the permanently signed Companion. The physical
  device displayed the dark branded first-time setup screen with Termux
  absent. Android backup is disabled in the Companion manifest.
- [x] Place the exact signed server installer in ordinary Downloads for
  the supported file picker. Its on-device SHA-256 matched.
- [x] Install genuine F-Droid Termux 0.118.3 and grant the Companion
  Run Command permission through the guided workflow. The physical Moto
  reached installer selection, which is gated on the successful read-only
  Termux connection and prerequisite probe. The dark theme was visible.
- [ ] Select the local signed installer and complete the real server install
  without injecting dependencies or restoring prior state.
- [ ] Verify genuine installation progress, startup, Command Center,
  Easy Setup, Backup & Recovery and update restrictions.
- [ ] Verify light and dark branding, offline operation, LAN and QR sharing,
  authentication, downloads, fullscreen, lifecycle controls, notifications,
  reboot recovery and Companion relaunch. Hotspot testing remains deferred.
- [ ] Record manual steps, installation duration, peak storage and final
  footprint. No full installation duration or final footprint is available.

The corrected signed Companion was installed as an in-place update on the
Moto while Termux was absent. A genuine fresh Termux installation and
permission grant were observed. The wizard reached installer selection after
its connection and prerequisite gates. Permission-denial and retry paths were
covered by local tests and remain unverified on the physical device. The
earlier storage monitor was stopped.
Do not repeat cleanup or reinstall the Companion. No public assets were
published and no previous state was restored.

### Guided permission correction

The wizard now copies a self-contained local command that creates or updates
Termux properties, preserves other settings, reloads them and reports success.
It provides Open Termux, Android Run Command permission guidance and settings,
manual verification and automatic verification on return. A fixed read-only
command must succeed before installation can continue. A reported
`allow-external-apps` denial is distinguished from missing Android permission
and other connection failures.

The [Termux RUN_COMMAND guide](https://github.com/termux/termux-app/wiki/RUN_COMMAND-Intent)
requires both user-granted Android permission and external-app access.
The [Termux properties template](https://github.com/termux/termux-tools/blob/master/termux.properties)
documents `termux-reload-settings`. Neither security control can be granted
silently by the Companion. No remote script is used.

### Physical storage observations

Internal availability increased from 28.18 GiB before uninstall to 71.03 GiB
after uninstall, a measured 42.85 GiB difference. After the signed APK and
installer transfer it was approximately 70.87 GiB. Removable availability
changed from 50.75 to 51.18 GiB after uninstall. These are filesystem readings
and include unrelated filesystem activity. The APK install command took
598 ms and the installer transfer took 4.29 seconds. No full wizard timing
or installation peak has been measured.

## Storage and limitations

The Mac reported approximately 9.8 GiB free before the approved temporary
2.5 GiB allowance. The two server builds observed net peaks of 1,043 and
959 MiB respectively; retained local candidate artifacts and build outputs
remain on disk. A later check reported approximately 14 GiB free, affected
by unrelated filesystem activity. The physical cleanup and partial installation measurements are recorded above.
After the permission test, the Moto reported approximately 69.71 GiB free
internal and 51.18 GiB on removable storage.
The existing emulator was reused read-only for screenshots and stopped.

The installer requires Android ARM64 Termux, Node 24 / ABI 137 and at least
2 GiB free plus prerequisite space. Installation is not yet physically
accepted. Keep the prior APK.6A evidence and limitations in the history and
[APK.5 acceptance](APK_5_ACCEPTANCE.md).
