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

## Physical clean-install preparation

**NO-GO for retirement pending content preservation.** Read-only inventory
confirmed the two application IDs for the debug Companion and Termux and no
Termux add-on packages. Android uninstall would remove application-private
state and may remove app-specific external files. The private inventory and
exact proposed removal scopes are retained in the encrypted archive vault.

The Termux runtime contains maps, model files and ZIMs, and removable
app-specific storage contains additional files. These may be unique content.
The existing encrypted application-state backup is not evidence that these
libraries are preserved. Companion app-specific storage could not be read
through the available non-root interfaces. No separate shared-storage deletion
is proposed. Protect all unclassified files and independently stored libraries.

The active managed runtime was identified through its current-release pointer.
The two candidate hashes still match. The historical encrypted backup checksum
also matches its recorded value. No application was uninstalled, no services
were stopped, and no permissions or production settings were changed.

Internal free space was approximately 28.18 GiB before and after inspection.
Android's cached app and data accounting indicates up to roughly 51.46 GiB
for both apps, subject to external-storage accounting and preservation needs.
This is not a guaranteed amount of reclaimable internal space. The removable
volume had approximately 50.76 GiB free and the encrypted archive had
approximately 244 GiB free.

### Approval gate

First approve and verify independent preservation of the protected content
and resolve inaccessible app-specific storage. Then request separate approval
for the exact app uninstall scope. Do not delete shared libraries or local
archives. After removal, verify protected content and the absence of the
previous runtime before installing the signed Companion and completing the
real Termux setup wizard. The signed local installer can be selected through
the system file picker; its authenticity checks remain mandatory.

## Physical acceptance after separate approval

- [ ] Independently preserve and verify protected content; approve the exact
  device-specific retirement manifest and protect all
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
by unrelated filesystem activity. The Moto reported approximately 28.18 GiB
available during read-only inspection. No Moto installation or cleanup ran.
The existing emulator was reused read-only for screenshots and stopped.

The installer requires Android ARM64 Termux, Node 24 / ABI 137 and at least
2 GiB free plus prerequisite space. Installation is not yet physically
accepted. Keep the prior APK.6A evidence and limitations in the history and
[APK.5 acceptance](APK_5_ACCEPTANCE.md).
