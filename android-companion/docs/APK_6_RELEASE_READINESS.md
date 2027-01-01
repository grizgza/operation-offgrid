# APK.6 release readiness

## APK.6C.2 correction qualification

**CONDITIONAL PASS.** Signed replacement candidates passed isolated qualification. Physical deployment and publication remain gated. See [the acceptance report](../../docs/APK_6C_2_ACCEPTANCE.md).

## APK.6C.1 publication review

**NO-GO.** Frozen setup pins 1.0.5 and both signed 1.0.6 server archives include upstream private-key test fixtures. See the [publication readiness report](../../docs/APK_6C_1_PUBLICATION_READINESS.md). No release was published.

## APK.6B.CLOSEOUT.6B — Final candidate freeze

**PASS. GO for APK.6C readiness review. Public distribution requires separate owner approval.** [Final acceptance](APK_6B_CLOSEOUT_6B_ACCEPTANCE.md).

- [x] Freeze Companion 1.0.14 and server 1.0.6.
- [x] Verify managed update, health, SQLite and preserved configuration.
- [x] Verify physical encrypted backup creation, authentication and recovery planning.
- [x] Verify destination and history after restart.
- [ ] Obtain owner approval for public distribution.


## APK.6B.CLOSEOUT.6A

**CONDITIONAL PASS. Public distribution NO-GO.** [Physical acceptance](APK_6B_CLOSEOUT_6A_ACCEPTANCE.md).

- [x] Managed 1.0.5 to 1.0.6 update and integrity verification.
- [x] Physical backup destination discovery and authorization.
- [ ] Encrypted backup creation and recovery inspection.
- [ ] Destination persistence after restart.
- [ ] Public distribution approval.


## APK.6B.CLOSEOUT.6

**CONDITIONAL PASS for isolated qualification. Public distribution NO-GO.** See [closeout report](APK_6B_CLOSEOUT_6_ACCEPTANCE.md) for signed identities and the proposed deployment.

- [x] Correct shared storage discovery without changing private HOME.
- [x] Focused storage, encrypted backup and recovery planning tests.
- [x] Signed server 1.0.6 fresh and managed candidates verified.
- [x] Isolated managed 1.0.5 to 1.0.6 qualification.
- [ ] Owner approval and physical managed update.
- [ ] Physical backup destination and encrypted recovery inspection acceptance.
- [ ] Public distribution approval.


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

### APK.6B installation usability refinement

The physical walkthrough exposed unexplained app transitions, a separate C++
command and routine package-manager questions. Guided setup now explains
returning from Termux, Android settings and the file picker, rechecks on
return, and retains the current step. The accepted permission setup command
and Android permission gate remain in place.

The fixed Termux adapter checks Node 24 / ABI 137, Redis, Python, required
shell utilities and libc++. It skips compatible components, installs missing
packages after one confirmation. The old exit 26 combined a nonempty
`dpkg --audit` result with any installed package in the simulated plan.
The device's earlier message cannot distinguish those causes. The adapter now
reports audit state separately and permits upgrades in the requested packages'
declared dependency closure. It rejects removals, downgrades, unrelated changes
and changed plans. APT confirmation is automatic, and dpkg uses confold to
retain existing configuration. The Termux properties file is checked before and
after. Pending configuration offers a separate, confirmed `dpkg --configure -a`
step with confold. Broken dependencies and failed configuration stop setup.
The adapter verifies package state, required commands, Node ABI and libc++
before reporting success. Physical acceptance of this revision remains pending.

Companion 1.0.3 (version code 10004) is signed with the existing Companion
certificate `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
The signed APK SHA-256 is
`240872c4bdd4952b79c53986b8253444d6620316a99a503fc8b62ca09df91c84`.
The offline release build, release lint and 34 Android unit tests passed.
Six Python fixture tests passed, including dependency upgrades, rejection of
removals, downgrades, unrelated or changed plans, and guided configuration
repair. The APK was installed in place on the Moto. The user-operated
component installation check remains pending. No Moto reset was performed.
Package locks, network failures, insufficient space and interrupted operations
are reported without automatic repair or retries.

The signed SQLite Android module's ELF dependency list includes
`libc++_shared.so`. Termux's essential `libc++` package supplies that
library. No C++ compiler is needed. The adapter checks both package status and
the library; the signed server installer also loads SQLite and checks esbuild.
An incompatible or damaged existing runtime requires review. The current
repository may not offer Node 24; setup stops rather than replacing another
Node version. The exact installed libc++ package state on the Moto requires
the read-only **Diagnostics → Check runtime components** check.

The Companion verifies the original signed server inventory and invokes its
managed installer with the supported noninteractive confirmation option.
It does not pipe answers into a terminal. Before the managed installer starts,
a failed transfer or verification removes only the private staging directory
created by that attempt. Once installation starts, uncertain outcomes retain
evidence and block automatic retry.

Focused verification includes 32 passing Android unit tests, four Python
fixture test methods covering missing and present libraries, incompatible Node,
package locks, network failures, insufficient space, upgrades, removals,
unfinished package state and existing installations. Release lint reports
zero errors and 24 warnings. Offline release assembly passed. The light and
dark screenshots below show the wizard in the reused isolated emulator.
These screenshots do not establish a clean physical installation.

[Light wizard](screenshots/apk6b-wizard-light.png) ·
[Dark wizard](screenshots/apk6b-wizard-dark.png)

Physical status remains conditional until the corrected signed build is used
through the genuine installation path. No Termux uninstall, reset, dependency
injection or production server lifecycle action was performed for this
refinement. The existing server installer and signing identity are unchanged.

### Final candidate and device evidence

- Companion 1.0.2, version code 10002, APK v3 signature verified.
- Size 23,926,777 bytes, SHA-256
  `24f24141cae6dfb2f8b427e62c66b363407825a0736cb5b16053c14b90bc12e1`.
- Certificate SHA-256
  `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
- Final local artifact: `dist/apk6b/usability-final/operation-offgrid-companion-v1.0.2.apk`.
  This supersedes the earlier internal usability-fix build with the same
  version number. The final build includes the fresh-install conflict guard
  and pre-install retry handling. The original v1.0.1 remains preserved.
- The server installer remains v1.0.2, SHA-256
  `e7659021787754090ffc8e3c060d4e53361012697d5076ea1abff13050e0671e`.
- The signed Companion was installed in place on the Moto. Termux 0.118.3
  and Android Run Command permission were present. A read-only local health
  request returned HTTP 200. This does not establish the exact running server
  revision or prove the final adapter installed missing packages on the Moto.
- Available internal storage was approximately 68.64 GiB before and 68.63 GiB
  after the in-place Companion updates. Removable storage remained about
  51.18 GiB. These are filesystem readings and include unrelated activity.
  Mac availability was approximately 12 GiB before and after the build.
- No physical reset or dependency injection was performed. A genuine fresh
  Termux installation using this exact final APK is still required to verify
  the missing-package download and noninteractive installation path end to end.
  The current installation must be protected; a reset requires separate approval.
- Acceptance is **CONDITIONAL PASS** for implementation and focused fixtures.
  **GO** for continued physical acceptance, **NO-GO** for public distribution
  until the exact final candidate completes genuine fresh-install acceptance.

### APK.6B.FINAL physical attempt — blocked

The owner reported that **Install Required Components** returned to the
previous step without a message. The device displayed **Could not connect to
Termux** after the attempt. Android still reported Run Command permission
granted and Termux 0.118.3 installed. No Companion crash was observed in
the limited Android exit diagnostics. The visible failure is recorded in
[the screenshot](screenshots/apk6b-final-connection-failure.png).

The UI tears down the permission guide during component installation, then
recreates it while the component verification commands are still running.
Its automatic connection probe can collide with those commands and report
a false connection failure. The subsequent automatic recheck also clears
the component result message. This makes a real package failure impossible
to distinguish from the UI race. The original package-manager exit cause
was not captured and remains unverified. No manual package commands or
permission changes were used to complete installation.

### Corrective build verification

Read-only Termux probes now serialize through a bounded command gate.
Mutating commands still fail immediately when another command is active.
The component verification screen stays active until both verification
replies arrive, and the result remains visible after an automatic recheck.
This addresses the observed false disconnection and lost-message path;
it does not establish the original APT failure cause.

The corrected release build passed 34 Android unit tests and release lint
with zero errors. The original signed candidate and failure screenshot
remain preserved. A replacement signed candidate and a genuine on-device
retry are required before accepting the installation workflow. Public
distribution remains **NO-GO**.

### Physical dependency failure diagnosis

The installed 1.0.3 APK matched its signed candidate SHA-256 and certificate.
The visible wizard reported that the package plan could not be verified.
Termux permission was granted and the connection probe succeeded. Read-only
physical diagnostics found a clean dpkg audit, no active component operation,
and sufficient storage. The requested packages were missing. APT simulation
completed successfully for `nodejs-lts redis python`. It required updates to
`openssl` and `ncurses` alongside new dependencies.

The original bracket-expression parser did not match those upgrade records on
Termux. Its exit 26 occurred before the download or installation step. The
older fixtures ran on the Mac and did not reproduce the Android regex behavior.
The physical diagnostic ran the following read-only command:

```sh
apt-get -o DPkg::Lock::Timeout=0 -o Acquire::Retries=1 -s --no-remove --no-install-recommends install nodejs-lts redis python
```

The simulation returned 0. Sanitized relevant records included

```text
Inst openssl [1:3.4.1] (1:4.1.1 ...)
Inst ncurses [6.5.20240831-2] (6.6.20260307+really6.5.20250830-1 ...)
```

The corrected delimiter-based parser and version checks returned 0 against the
actual simulated plan on the device. The installer still rejects removals,
downgrades, unrelated changes and changed plans. The actual download and
installation commands were not reached in the failed attempt. No package
changes were made by the diagnostics. The new wizard shows checking and
preparation stages and places failure details beside the component controls.
Physical installation acceptance remains pending.

Companion 1.0.4 (10005) was signed with the existing certificate
`a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
Its SHA-256 is
`e2ae40c154c89c8c1e193fb43f05c107a198f35bb1d1b1c49b1421943f65983f`.
The in-place installed APK matched this checksum. At the subsequent check,
Android's package manager no longer listed Termux, including with the
uninstalled-package query. The wizard displayed the Termux installation step.
The reason for the package's disappearance is not established. No Termux
uninstall or reset was performed by this verification. A genuine wizard-driven
dependency installation still requires Termux to be installed through the
normal guided flow. Public distribution remains NO-GO.

### Guided Termux download — Companion 1.0.5

The wizard now offers a direct, resumable official F-Droid APK download.
An existing supported Termux installation skips this flow. Other existing
Termux packages are protected from replacement. Android's native package
installer and unknown-app permission remain user-controlled. A sideloading
warning is explained separately from an authenticity failure.

The reviewed fallback is Termux 0.118.3, version code 1002, ARM64 compatible,
minimum Android API 24. Its size is 113,880,067 bytes and SHA-256 is
`e6265a57eb5ca363808488e3b01955958bed93bc0c8a0d281849b363b11027ec`.
The APK signature verified with F-Droid's Termux certificate
`228fb2cfe90831c1499ec3ccaf61e96e8e1ce70766b9474672ce427334d41c42`.

During review, the F-Droid `entry.jar` entry was verified with Java
`JarFile` against the published repository certificate
`43238d512c1e5eb2d6569f4a3afbf5523418b82e0a3ed1552770abb9a9c9ccab`.
The index-v2 SHA-256 and size matched the signed entry, and the Termux
version and APK hash matched the downloaded APK. The APK was also checked
with `apksigner` and `aapt`. The runtime does not download the large index.
The informational API only reports whether the reviewed version is suggested;
the fixed SHA-256 and APK signer remain mandatory even if metadata is absent.
Beta and future versions cannot replace the pin automatically.

Sources: [F-Droid APIs](https://f-droid.org/en/docs/All_our_APIs/),
[Termux](https://f-droid.org/packages/com.termux/), and
[F-Droid signing keys](https://f-droid.org/en/docs/Release_Channels_and_Signing_Keys/).

The offline build and release lint passed with 39 Android unit tests and
zero lint errors. Focused tests cover version selection, URL restrictions,
identity and signer rejection, storage limits, resumed transfer, truncation,
oversize and cancellation. The previous dependency parser remains unchanged.
The official APK was downloaded and verified on the Mac. Light and dark
screenshots show the real guide composable in an isolated debug preview:

[Light guide](screenshots/termux-guide-light.png) ·
[Dark guide](screenshots/termux-guide-dark.png)

Full native installer approval, unknown-app settings, cancellation and
return-to-Companion behavior still require physical acceptance. No Moto
reset or installation was performed for this refinement. Public distribution
remains **NO-GO**.

Companion 1.0.5 (10006) was signed with the existing certificate
`a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
Signed APK SHA-256
`9311e0e5cbb4946df035b30c603b0e109f4e4034852fd29682d68a49a2f80cf9`.

### Runtime compatibility and wizard wording

Physical diagnosis on the Moto found Node 24.24.0 could not link because
the installed libc++ 27c lacked a required C++ symbol. A simulation proposed
only libc++ 30. The owner authorized that targeted update. Node subsequently
reported Android ARM64, ABI 137, and Companion 1.0.5 reported all components
compatible. This was a manual correction and does not prove automatic repair.

The Companion now distinguishes successful execution with unsupported
platform, architecture, major version or ABI from a linker failure. Automatic
repair is limited to a C++ linker error for the expected Node package and
binary, with an available newer runtime package. The existing APT simulation,
dependency-closure validation, no-removal and no-downgrade checks, download
revalidation, noninteractive configuration preservation and post-install
execution checks remain in force. The libc++ version is not pinned. Other
execution failures and unsafe plans stop setup. No server installer change
was needed.

The wizard uses the updated installation and progress wording. These
screenshots are debug previews of the real installation description:
[Light](screenshots/install-ready-light.png) ·
[Dark](screenshots/install-ready-dark.png).

Ten shell fixture tests and 40 Android unit tests passed. Release build and
lint passed with zero lint errors. Fixtures cover the 27c-to-30 linker failure,
unsafe plans, failed post-update execution, unsupported Node identities,
existing dependencies and the earlier openssl/ncurses plan entries.
The signed 1.0.6 Companion (10007) was installed in place on the Moto and
recognized the already-corrected environment without a package update.
The subsequent 1.0.7 candidate additionally handles a missing shared-library
file when a newer validated runtime package is available. It was installed
in place and also reported all required components compatible. Neither
physical check exercised the automatic repair.
Automatic repair on an actual broken fresh Termux installation remains
unverified. No downgrade or reset was performed.

The APK v3 certificate matches the existing Companion fingerprint
`a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
Final candidate 1.0.7 (10008) SHA-256
`1a7951fd3159e1a425e3b90ce4874d0bda5e993c66b3d8bfeba9ee2f6d492308`.
Mac free space was approximately 9.13 GiB before and 9.06 GiB after this
work. Moto free space after verification was 69.77 GiB. No server installer
or production service was changed.

Acceptance is **CONDITIONAL PASS**. Public distribution remains **NO-GO**
pending genuine fresh-install physical acceptance.

### Final clean-install candidate and LAN sharing

The final wizard uses a full-width, vertically centered checkbox row with a
48 dp minimum touch target. The light and dark previews use the same
production composable. See [Light](screenshots/install-consent-light.png) and
[Dark](screenshots/install-consent-dark.png).

Settings → Access now provides an offline QR code, address copying and sharing
when the saved LAN setting and the actual listener are active. The Companion
Connect screen checks the device's own LAN address before offering sharing.
Neither check establishes reachability from a different device. Scan from a
second device on the same trusted Wi-Fi network to verify that separately.

The new server candidate is 1.0.3, source `5fe86739853ca0a05781116825dccee11c7712ed`.
Its signed installer is 152,591,755 bytes, SHA-256
`f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c`.
The production signing fingerprint remains
`43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
The signed distribution and complete payload inventory passed verification.
Server typecheck and two focused LAN tests passed, as did the Android release
build, lint, unit tests and ten package-management fixture tests.

The pre-cleanup physical baseline was Companion 1.0.7, OFFGRID 1.0.2,
Termux 0.118.3, Node 24.24.0 / ABI 137 and libc++ 30. HTTP health and SQLite
integrity passed. This baseline followed a manually authorized C++ correction
and does not establish automatic repair on a fresh device.

Companion 1.0.8 (10009) was signed with the existing certificate
`a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
APK SHA-256 `fa51f6b0bd8dd4c9f0b4d87155cf285c3d159d38d3be0dcdca88557e425417ad`,
23,996,465 bytes. Forty Android unit tests passed. The authorized physical
clean-install retest is underway; public distribution remains NO-GO.

The first physical attempt with 1.0.8 failed before installation. The
Termux adapter still enforced the 1.0.2 size, digest and revision, despite
the updated app policy. Its transfer limit rejected the 1.0.3 archive.
Version 1.0.9 (10010) corrects all adapter bindings and displays preflight
errors. A focused binding regression test compares the adapter with the
app policy. The signed 1.0.9 APK is 23,996,465 bytes, SHA-256
`09062c207c64b9266e8819eba6d72ff5248838a0ab4aba482bc5866045e0b169`;
its certificate matches the permanent Companion identity above.
Build, lint and focused tests passed. The owner confirmed the Command
Center opened on the corrected candidate. Remaining physical checks
are pending.

The owner reported that the QR codes work. After enabling LAN access and
restarting OFFGRID, Companion 1.0.9 showed Unknown. The signed 1.0.3 launcher
has SHA-256 `20345e47b0df9a84e0cd9ab124bbabbc599e8cb5ba8407c30961169d687ce339`.
The probe and lifecycle adapter did not yet recognize this exact launcher.
Companion 1.0.10 (10011) adds that pinned identity to both adapters while
retaining the supervisor and canonical-path checks. The server package was
unchanged. The owner confirmed Running after the corrected APK was installed.
USB health returned HTTP 200 with `{"status":"ok"}`.

Signed 1.0.10 APK SHA-256
`bff9f3efb968eae2be80bb47d2ba89c5ecc4ac728ce8cbcf7b5660dd588b21ee`
uses the same permanent certificate. Release build, lint, 40 Android tests,
and focused binding tests passed. The launcher pin was checked against the
signed archive itself. The application was updated in place after the first
install attempt; neither Termux nor OFFGRID was reset again.

Storage observations in KiB: internal 72,182,212 before removal,
73,797,348 after removal, and 72,181,264 after installation. The microSD
remained at 53,665,408 available. These are sampled readings, not a measured
peak. Mac available space was 9,094,420 KiB before the build and 8,265,476
KiB at the latest check. The independent physical restart, reboot/recovery,
offline, Backup & Recovery and update-discovery checks remain pending owner
confirmation. Full physical acceptance remains conditional and public
distribution is NO-GO until those checks are recorded.

## APK.6B closeout

**CONDITIONAL PASS. Public distribution — NO-GO.** The signed Companion 1.0.11
(10012) passed in-place physical verification. Server 1.0.3 remains unchanged.
See [the final acceptance report](APK_6B_FINAL_ACCEPTANCE.md) for identities,
backup results and limitations. The workspace requires administrator provisioning
of the first backup destination. Automatic partial-start recovery is regression
tested but has not been physically observed. Hotspot testing remains deferred.
No release assets have been published.

## APK.6B.CLOSEOUT.2

**CONDITIONAL PASS for package verification. Public distribution NO-GO.** Server 1.0.4 fresh package and a signed, unqualified managed envelope were verified. The current installation is outside the supported production updater's pinned identity. No activation occurred. See [closeout acceptance](APK_6B_CLOSEOUT_2_ACCEPTANCE.md) for checksums, deployment gates and outstanding physical backup UI verification. Companion 1.0.11 remains unchanged.

## APK.6B.CLOSEOUT.3

**FAIL for production update readiness. Public distribution NO-GO.** The production enrollment and launcher compatibility design requires owner review before implementation. See [migration design](APK_6B_CLOSEOUT_3_MIGRATION_DESIGN.md). No new artifacts or device activation were performed.

## APK.6B.CLOSEOUT.4

**CONDITIONAL PASS for isolated qualification. Public distribution NO-GO.** Unified enrollment and signed server update qualification are recorded in [Closeout 4](APK_6B_CLOSEOUT_4_ACCEPTANCE.md). Signed Companion 1.0.12 (10013) verified with the permanent certificate. Physical deployment requires owner approval. No active Moto changes or public release publication occurred.

## APK.6B.CLOSEOUT.5

**FAIL for physical deployment acceptance. Public distribution NO-GO.** The in-place Companion update succeeded, but enrollment eligibility could not verify the original distribution. Server activation was stopped. See [Closeout 5](APK_6B_CLOSEOUT_5_ACCEPTANCE.md).

## APK.6B.CLOSEOUT.5B

**CONDITIONAL PASS for isolated qualification. Public distribution NO-GO.** Companion 1.0.13 adds authenticated local legacy installer import and sanitized enrollment diagnostics. Server 1.0.5 artifacts remain unchanged. Physical deployment requires owner approval. See [Closeout 5B](APK_6B_CLOSEOUT_5B_ACCEPTANCE.md).

## APK.6B.CLOSEOUT.5C

**FAIL for physical acceptance. Public distribution NO-GO.** Companion 1.0.13 installed and selected the original installer, but the eligibility command gate timed out. OFFGRID remains 1.0.3 with no managed enrollment. See [Closeout 5C](APK_6B_CLOSEOUT_5C_ACCEPTANCE.md). Activation and backup acceptance remain pending.

## APK.6B.CLOSEOUT.5D

**CONDITIONAL PASS for isolated qualification. Public distribution NO-GO.** Companion 1.0.14 corrects the command gate and adds journal-based maintenance reconciliation. Server 1.0.5 artifacts remain unchanged. Physical deployment requires owner approval. See [Closeout 5D](APK_6B_CLOSEOUT_5D_ACCEPTANCE.md).

## APK.6B.CLOSEOUT.5E

**CONDITIONAL PASS for physical deployment. Public distribution NO-GO.** Companion 1.0.14 and server 1.0.5 were installed and verified. Backup destination discovery remains blocked for the private-HOME installation. See [Closeout 5E](APK_6B_CLOSEOUT_5E_ACCEPTANCE.md). Owner review is required before changing runtime configuration or correcting discovery.

## APK.6C.3

**FAIL for complete physical acceptance. Public distribution NO-GO.** Companion
1.0.15 and server 1.0.7 activated successfully, but Stop reported an unverified
requested state. The device was left stopped after a status refresh. Further
physical testing is paused for owner review. See [APK.6C.3](../../docs/APK_6C_3_ACCEPTANCE.md).

## APK.6C.3.R1

**CONDITIONAL PASS for focused lifecycle and backup testing. Public distribution NO-GO.**
Five Start/Stop cycles and three Restarts passed. The original failure remains
intermittent with its exact reconciliation predicate unrecorded. The server
is running and healthy. See [the focused report](../../docs/APK_6C_3_R1_ACCEPTANCE.md)
for backup evidence and outstanding fresh-installer and SSH2 checks.

## APK.6C.3.R2

**NO-GO pending separate-device picker evidence or owner acceptance of the
substitute, and explicit publication approval.** Native ARM64 SSH2 checks passed.
The owner accepts the unresolved intermittent Stop verification limitation.
See the [final closeout](../../docs/APK_6C_3_R2_CLOSEOUT.md) for the release plan.

## APK.6C.4 — Published

**PASS.** The owner accepted the substitute fresh-picker evidence and Stop
limitation. Both stable releases were published and public downloads verified.
See [publication closeout](../../docs/APK_6C_4_PUBLICATION_CLOSEOUT.md).
