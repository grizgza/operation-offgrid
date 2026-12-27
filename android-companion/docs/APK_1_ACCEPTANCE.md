# APK.1 Companion foundation acceptance

**CONDITIONAL GO** for APK.2 design and isolated development. The native
shell and integration protocol work locally. Physical Moto acceptance remains
pending owner approval. No APK was installed on the Moto and its Termux
configuration and production services were untouched.

## Build and artifact

- Application ID `com.glowview.offgrid`, version 0.1.0, minimum API 29,
  target and compile API 36.
- JDK 17.0.21.1, Gradle 8.13, Android Gradle Plugin 8.13.2, Kotlin
  2.2.21, Compose BOM 2025.10.01, Build Tools 35.0.0.
- Local debug APK: `artifacts/offgrid-companion-0.1.0-debug.apk`, 28,564,945
  bytes. SHA-256 `fb05d788fbc55ba9eaa331af9b1a94c7f37c77c3ae1974564c83624327a50b51`.
  Debug APK and toolchains are excluded from Git and public distribution.
- `assembleDebug`, four JVM unit tests, four disposable shell-probe tests
  and Android lint passed. Lint reports 0 errors and 11 warnings, including
  intentional JavaScript use for the local WebView and dependency updates.

## Emulator results

An isolated ARM64 AOSP API 36 emulator was used with a separate ADB server
restricted to a nonexistent USB serial. All device commands targeted the
emulator explicitly. The emulator is stopped.

- Native launcher, system light/dark appearance, disabled mutation controls,
  settings and diagnostics are implemented. The screenshots show the launcher
  with no supported server integration available.
- The Android permission dialog and a synthetic Termux service exercised
  permission handling, explicit intent dispatch and the result callback.
  The fixture never executes shell commands.
- The official F-Droid Termux 0.118.3 APK was installed only on the emulator.
  After explicitly enabling external command access there, the real fixed
  probe returned successfully. No OFFGRID installation existed in that
  emulator, so the result correctly reported an unrecognized or missing
  launcher. External command access was disabled again before shutdown.
- The WebView rendered a loopback-only synthetic login and authenticated
  page. Sign-in, sign-out and back navigation worked. With emulator Wi-Fi
  and mobile data disabled, the synthetic sign-in and sign-out still worked.
  The emulator's original network settings were restored. Actual OFFGRID
  rendering and physical authentication remain to be verified.
- The initial emulator test exposed a background-start restriction. The
  integration now starts Termux's foreground-capable RunCommandService,
  which calls `startForeground` in its creation path.

### Launcher screenshots

[Light](screenshots/launcher-light.png) · [Dark](screenshots/launcher-dark.png)

## Integration and security

The [Termux RUN_COMMAND documentation](https://github.com/termux/termux-app/wiki/RUN_COMMAND-Intent)
requires the user-granted permission and `allow-external-apps=true`.
That setting grants broad command access in Termux. APK.1 never enables it
or accepts shell commands from a web page, intent or user input.

The app explicitly targets `com.termux`, checks the service and permission
owner, and pins the F-Droid certificate SHA-256
`228fb2cfe90831c1499ec3ccaf61e96e8e1ce70766b9474672ce427334d41c42`
from the official [F-Droid APK](https://f-droid.org/repo/com.termux_1002.apk).
GitHub's shared test signing key and other distribution signers are rejected.
The official Termux documentation describes the shared-key risk. Pin
changes require review.

The fixed background probe verifies known launcher hashes and the canonical
managed release pointer before reading metadata. It checks recorded PID and
start-time pairs without running the launcher, which would open a write lock.
These records do not independently authenticate process executable identity.
Socket inspection may be unavailable on Android and does not establish LAN
reachability. Unknown states remain unknown.

A one-shot explicit PendingIntent returns results to a non-exported receiver
with an in-memory random correlation token and timeout. No command output,
credentials or session cookies are logged. The WebView allows the exact
loopback origin, disables file and content access and mixed content, and has
no native JavaScript bridge. First-party sessions remain under OFFGRID's
control.

## Storage

The Mac reported about 17 GiB available before work and 11.57 GiB at
closeout. Available APFS space fluctuated during builds. The project-local
SDK uses 3.65 GiB, Gradle cache 1.16 GiB, emulator AVD 0.82 GiB and app
build 0.07 GiB allocated. These reusable development tools remain in the
ignored `.android-toolchain/` directory. Temporary SDK and Termux downloads
were removed. No production or user files were removed.

The last pre-suspension Moto reading was approximately 2.9 GiB free, below
the 20 GiB warning threshold. No physical ADB, Termux or configuration
operations were performed after the owner suspended them. A fresh final
Moto measurement is deferred until the owner clears that restriction.

## Remaining physical gate

1. Wait for explicit approval to install on the Moto and to change any
   Termux external-app setting or permission.
2. Identify the installed Termux distribution and signer. If it is not
   supported, report the limitation without replacing Termux.
3. With approval, install the local debug APK, grant the permission through
   Android, and run the fixed read-only check. Verify actual release identity,
   health and available listener evidence.
4. Verify the actual OFFGRID Command Center, sign-in, session handling, back
   navigation, offline use and error recovery. Confirm no service mutation.
5. Restore any approved temporary test settings and record storage and
   remaining acceptance results.

No production service restart, migration, rollback or public APK release is
authorized by APK.1.
