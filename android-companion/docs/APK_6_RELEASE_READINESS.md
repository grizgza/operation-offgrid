# APK.6 release readiness

**APK.6B candidate preparation — CONDITIONAL PASS. Moto cleanup and physical
acceptance — NO-GO until separately approved. Public distribution — NO-GO.**
Feature freeze remains in effect. The existing production installation and
public v1.0.0 assets remain unchanged.

## Candidate identities

| Artifact | Identity |
| --- | --- |
| Server fresh installer | offgrid-v1.0.2-android-arm64.tar.gz |
| Server source | fe7e08ef1e2c8c5b08d4a044cee90c800938050e |
| Server size | 152,586,965 bytes |
| Server SHA-256 | e7659021787754090ffc8e3c060d4e53361012697d5076ea1abff13050e0671e |
| Server signing SPKI SHA-256 | 43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af |
| Companion source | c77ad7fe52e264405d9aeebe3c51f0d942329b8b |
| Companion ID / version | com.glowview.offgrid / 1.0.0, code 10000 |
| Companion APK | operation-offgrid-companion-v1.0.0.apk |
| Companion size / SHA-256 | 23,889,699 bytes / 8b1884256c98804e8d812ef14881ca8e5f83a67fc276c1627318bc3a9cacc360 |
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

The Android release build and lint passed. All 27 JVM tests passed, including
the actual signed server candidate, untrusted keys and tampered content.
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

## Future device retirement

Only the following installed application IDs were detected. Removal requires
separate owner approval and preservation review. Android uninstall can also
remove app-specific external data.

| Application / scope | Size evidence | Consequence |
| --- | --- | --- |
| com.glowview.offgrid, /data/user/0/com.glowview.offgrid | Android cached app 27.9 MiB, data 3.6 MiB, cache 3.3 MiB | Removes Companion preferences and app data; necessary for genuine clean app install. |
| com.termux, /data/user/0/com.termux | Android cached app 140.5 MiB, data 51.26 GiB, cache 5.4 MiB | Removes Termux HOME and PREFIX, including managed and legacy runtimes, Redis, Kolibri, Copyparty, Kiwix, AI state, databases, configuration, logs and checkpoints within the sandbox. Necessary for a genuine fresh Termux install. |

These are Android-reported cached sizes, not per-file allocated-block
measurements. No Termux add-on packages were detected. Review the
app-specific external directories under Android/data for both IDs on
internal and removable storage before approval. Their contents may be
removed by Android during uninstall. The private Termux tree cannot be
enumerated by non-root ADB. A read-only Termux inventory is needed to
confirm individual runtime paths, nested content, local checkpoints and
additional shared-storage residuals before approving a complete manifest.

A private read-only device inventory is stored in the encrypted archive vault.
It records OFFGRID-named shared entries for review only. No shared or
removable path is approved for deletion. Preserve the independent backup
copies, all HDD archives, signing vaults, source repositories and content
libraries. In particular, protect ROMs and saves, books, maps, ZIMs, AI and
translation models, music, videos, educational content and personal files.
If any reside inside an uninstall scope, stop and arrange separately approved
preservation. Remove no Android settings or startup helpers until their
ownership and exact paths are verified. Review Termux permissions,
notification access and battery settings during the approved fresh setup.
No factory reset is proposed.

## Physical acceptance after separate approval

- [ ] Approve the exact device-specific retirement manifest and protect all
  independent content. Uninstall only approved apps and their verified scopes.
- [ ] Install the exact signed APK and launch the wizard with Termux and
  OFFGRID genuinely absent. Install supported F-Droid Termux and configure
  permissions through the documented user interaction.
- [ ] Check compatibility and free space, authenticate the actual local
  installer, transfer it, install real prerequisites and run the real installer.
  Do not inject files, preconfigure Termux or bypass the wizard.
- [ ] Verify startup, Command Center, Easy Setup, Backup & Recovery, update
  restrictions, offline use, LAN and QR sharing, login, downloads, fullscreen,
  lifecycle controls, notifications, reboot recovery and Companion relaunch.
- [ ] Record elapsed time, peak storage, final footprint and manual steps.
  Hotspot acceptance remains deferred. Obtain separate publication approval.

## Storage and limitations

The Mac reported approximately 9.8 GiB free before the approved temporary
2.5 GiB allowance. The two server builds observed net peaks of 1,043 and
959 MiB respectively; retained local candidate artifacts and build outputs
remain on disk. A later check reported approximately 14 GiB free, affected
by unrelated filesystem activity. The Moto reported approximately 28.19 GiB
available during read-only inspection. No Moto installation or cleanup ran.
The existing emulator was reused read-only for screenshots and stopped.

The installer requires Android ARM64 Termux, Node 24 / ABI 137 and at least
2 GiB free plus prerequisite space. Installation is not yet physically
accepted. Keep the prior APK.6A evidence and limitations in the history and
[APK.5 acceptance](APK_5_ACCEPTANCE.md).
