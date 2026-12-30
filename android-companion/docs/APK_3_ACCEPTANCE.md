# APK.3 — Guided first-time installation

**CONDITIONAL PASS — isolated implementation and emulator validation.** Physical
fresh-install acceptance remains a separate approval gate. Branch
`feature/android-companion`, Companion 0.3.0 (debug, version code 3). No
production device, installation, release assets or stable branch were changed.

## Installation design

The native Compose wizard detects the supported F-Droid Termux signer and
version, checks ARM64, Android 10+, storage and Termux prerequisites, and
refuses fresh installation when an existing or incomplete installation is
detected. Existing users remain in the launcher. The wizard guides Termux
initialization, its external-app setting and Android's Run Command permission;
it never changes them silently.

The wizard discovers the reviewed stable GitHub release and accepts only the
pinned v1.0.0 asset (150,337,468 bytes). It supports bounded streaming,
pause/resume and Android's document picker. A locally selected package must
match the same pinned SHA-256:
`b1781639924f0b13034edcdd1fd96a7307b3ef3062c56606c95e335a26da3670`.
The independent production Ed25519 public-key fingerprint is
`43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
The existing signed installer verifies the package manifest and signature.
Neither a GitHub checksum nor a successful HTTP response alone establishes
publisher authenticity.

A short-lived loopback-only, random-token transport provides the verified
archive to a fixed Termux command. No shared-storage permission is required.
The Termux adapter repeats conflict, runtime, port and space checks before
creating private staging. It invokes the existing installer and verifies the
managed launcher and HTTP health. Stage messages come from the installer.
A durable pending marker prevents automatic retries after interruption or an
uncertain outcome. Failed private staging is retained for inspection.
Successful setup removes only its own temporary Termux staging. The existing
Easy Setup page remains responsible for optional content and services.

Run Command grants broad execution as Termux to authorized apps. Enable
`allow-external-apps=true` only after reviewing the risk. Edit
`~/.termux/termux.properties` without replacing other settings, then run
`termux-reload-settings`. Grant the Companion's Run Command permission in
Android app settings. To revoke access, revoke that permission and disable
external apps in Termux. No arbitrary commands or WebView command bridge are
provided. F-Droid Termux 0.118.3 or newer is required for fresh setup.

## Requirements and offline use

Use ARM64 Android 10+, supported Termux, Node 24 (module ABI 137), Redis,
Python and the shell utilities checked by the wizard. At least 2 GiB must be
free when the installer is run, in addition to space for the 143.4 MiB
Companion download and any missing prerequisites. The gate accounts for
private transfer and extraction; optional libraries require extra space.
Check the official Termux repository's Node version before installing
packages. The wizard provides copyable commands. The emulator needed
`libc++` to resolve a missing C++ symbol in its Node installation.

A local verified archive and all compatible Termux prerequisites allow the
fresh installer to run without internet. Obtaining missing Termux packages
or downloading the release requires connectivity. This test does not establish
a fully offline installation of Termux and its packages from a blank device.

## Verification

An isolated Android 16 ARM64 emulator with real F-Droid Termux was used.
The public stable asset was downloaded with a pause/resume, verified and
selected through the local picker. With emulator Wi-Fi and mobile data off,
the signed installer ran in Termux, started OFFGRID, and returned healthy
HTTP. The Command Center opened in the Companion. A synthetic authenticated
login and WebView document selection were verified; an invalid synthetic
backup was rejected. Existing-install detection was checked with the final
Companion build. The isolated server was stopped through the managed launcher.

Fixture tests cover missing/unavailable Termux, permission and compatibility
gates, insufficient space, existing-install conflicts, invalid digests,
interrupted setup and startup failure. These are simulated failure cases;
no real production installation was interrupted. The existing installer
performs signature verification; no altered public package was executed.
The APK.2 physical lifecycle evidence remains valid. Fresh credential login
has emulator evidence; physical fresh login, WebView file downloads and
fullscreen content remain outstanding for a separately approved device test.

Build, unit tests, lint and Python fixture tests passed. See the local debug
APK checksum in `artifacts/offgrid-companion-0.3.0-debug.apk.sha256`.
The APK is 29,011,204 bytes and is excluded from Git. It is not a release
signed distribution.

## Wizard screenshots

Actual emulator screens, with no account or device data:

![Dark guided setup](screenshots/apk3-welcome-dark.png)

![Light guided setup](screenshots/apk3-welcome-light.png)

## Storage and limits

Mac free space was approximately 31 GiB before work and 14 GiB during
validation (rounded `df` readings). The isolated SDK and Gradle cache are
retained for reuse; the disposable emulator image was removed after evidence
was preserved. Emulator free space was approximately 4.96 GiB before
prerequisites and 2.19 GiB after installation. These figures are not Moto
measurements. The physical Moto was not accessed. Free space below 20 GiB is
a warning; avoid large builds below 10 GiB without approval. Other system
activity can affect the readings.

## Physical acceptance plan

Obtain explicit approval before using a secondary clean Android device or
an isolated physical environment. Verify storage first, install the debug APK
privately, and walk through Termux setup and permission consent. Confirm
the exact stable package, offline local installation with prerequisites,
managed health, Command Center login, file downloads and fullscreen.
Check both themes and interrupted transfer recovery. Never uninstall
production Termux or replace an existing OFFGRID installation. Restore any
temporary test permissions after verification and preserve evidence. No
publication or APK.4 work is authorized by this report.

## Managed installation compatibility follow-up

**CONDITIONAL PASS — local implementation and focused verification.** The
previous isolated fresh-install acceptance above remains valid. The current
production installation was not accessed or modified for this follow-up.

The Companion no longer duplicates the launcher's historical revision list
or assumes the production root in the pinned launcher adapter. It derives
the root from the recognized launcher, checks canonical release containment
and matching metadata, and requires the pinned supervisor fingerprint.
The launcher remains responsible for enforcing its own approved release
identities. An unknown launcher or supervisor remains unsupported; a future
launcher change requires review of its pin. Fresh setup remains pinned to the
verified v1.0.0 installer and refuses existing installations.

The shell fixture suite passed 12 tests, including arbitrary synthetic
revision metadata, unsafe root rejection, metadata mismatch and modified
supervisor rejection. The cached debug build, 13 Android unit tests and lint
passed. No new physical or emulator acceptance was performed for this
adapter-only change. The existing screenshots above show the unchanged wizard.

The updated local debug artifact is
`artifacts/offgrid-companion-0.3.0-managed-debug.apk` (29,011,040 bytes).
SHA-256: `da0647d46b2df2de956a75da6ebfcff823900c5a7578951794fb9dcbf41f593b`. It remains private and is not a release-signed APK.

Recommend a separately approved physical check of read-only detection on the
current managed installation before any lifecycle control test. Verify the
launcher and supervisor pins, actual revision, health and absence of fresh
setup on that device. Fresh credential login in WebView, file downloads,
fullscreen, physical command timeout and authoritative listener inspection
remain outstanding. Lifecycle actions and any changes to Termux permissions
or production settings require separate authorization.

Mac free space was approximately 14.0 GiB before and after the cached
build, below the 20 GiB warning threshold. No large build or device storage
operation was performed. A read-only ADB filesystem check after the build reported approximately
28.24 GiB available on the Moto, consistent with the supplied baseline.
No device files or settings were changed. No cleanup was performed.
