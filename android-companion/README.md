# Operation OFFGRID Companion

The Companion is a native Android launcher and guided first-time installer
for the Termux-hosted OFFGRID server. Existing installations are never replaced.
It provides managed Start/Stop/Restart controls and an embedded local Command
Center. The v1.0.0 Companion candidate uses the separately signed v1.0.2 fresh installer. Physical
fresh-install acceptance requires separate authorization.

See the [installation and maintenance guide](docs/INSTALLATION.md) for setup, permissions, verification and recovery.

## Build

Use JDK 17, Android SDK Platform 36 and Build Tools 35.0.0. Install the SDK
with the official Android SDK tools or Android Studio. Set `JAVA_HOME` and
`ANDROID_HOME` to your installations. The Gradle wrapper pins Gradle 8.13
and verifies its distribution checksum.

```sh
cd android-companion
./gradlew :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
python3 fixtures/test_probe.py
python3 fixtures/test_control.py
```

The APK is `app/build/outputs/apk/debug/app-debug.apk`. The acceptance build
is retained locally in `artifacts/offgrid-companion-0.4.0-physical-debug.apk` with
its checksum. APKs and SDK caches are intentionally excluded from Git.
The debug signature is for development only. The permanent release key is
kept outside the repository in encrypted custody. See the release checklist.

## First-time setup

Open Guided setup on an ARM64 Android 10+ device. Install the supported
F-Droid Termux build if needed, open it once, and follow the permission and
prerequisite checks. Review the broad Run Command permission before granting
it. The wizard requires Node 24 / ABI 137, Redis, Python and standard Termux
tools. Keep at least 2 GiB free after downloading the 145.5 MiB installer,
plus space for missing prerequisites. Optional content requires more space.

Choose the official v1.0.2 download after publication or select a local copy of the same pinned
archive. Setup verifies the checksum and signed inventory before transfer.
An interrupted installation requires inspection in Termux; it is never
automatically retried. Offline installation requires the local package and all
compatible prerequisites in advance. Existing installations use the launcher.

## Use

Install the debug APK only on an authorized test device. The app expects
OFFGRID at `http://127.0.0.1:8080/`. Refresh status to inspect the existing
installation. Start is available only for a verified stopped managed runtime;
Stop and Restart require confirmation. The launcher waits for local HTTP health
and checks managed process evidence after the command completes. A timeout
leaves the outcome unknown. Refresh before retrying.

Settings includes System, Light and Dark appearance and persistent launch
preferences. Automatic startup is off by default and runs only when the
Companion opens. Automatic navigation opens the Command Center when healthy.
“Show launcher first” keeps the launcher visible unless an automatic start
has completed and automatic navigation is enabled. “Stay on launcher” cancels
automatic navigation while work is in progress; it cannot cancel a command
already sent to Termux. There is no boot receiver.

The optional **Request permission** action asks Android for Termux's
Run Command permission. This permission allows an app to run commands as
Termux and access its files. Grant it only to an app you trust. Termux also
requires `allow-external-apps=true` in its own
`~/.termux/termux.properties`. The companion never changes that file or
grants permissions. Review the [upstream integration guide](https://github.com/termux/termux-app/wiki/RUN_COMMAND-Intent)
before changing it. Android may require granting the permission in the
companion's app settings under Additional permissions.

APK.1 trusts the F-Droid Termux signing certificate only. The upstream GitHub
build uses a shared test signing key, so it is not accepted as a verified
identity. Other distributions need a separately reviewed signer policy.
Do not uninstall or replace an existing Termux installation to work around
this limitation. A missing or unrecognized launcher is reported without
guessing a runtime path.

## Boundaries

The fixed probe verifies the installed launcher hash, resolves its managed
release pointer, reads version metadata and checks recorded PID/start-time
pairs and the web process working directory. It does not execute the launcher:
its status command opens a lock file for writing. Native controls additionally
require the pinned production launcher, supervisor and a reviewed release.
A fixed adapter calls the existing managed launcher under a nonblocking lock;
it never accepts a command, path or release from web content or user input. A listener bind is reported only when socket inspection is
available. A wildcard bind does not establish reachability from another device.
The HTTP health check, Termux permission, managed process evidence and LAN
reachability are separate signals.

The WebView permits only the exact loopback origin. It uses normal first-party
cookies and JavaScript for the existing interface, blocks file/content access
and mixed content, and has no JavaScript bridge. User-initiated HTTPS links
open outside the WebView. It does not accept commands, paths or server URLs
from web content or incoming intents.

## Isolated emulator fixture

The fixture is opt-in and has no shell executor. It simulates the Termux
result protocol under the debug signing identity. The default build rejects
that identity. Never distribute a fixture-enabled build.

```sh
./gradlew -PtermuxFixture=true :fixtures:termux:assembleDebug :app:assembleDebug
```

The fixture has a separate package identity and simulates the managed service
and local HTTP endpoint inside the emulator. It never executes shell commands.
The test-only build targets the fixture package, while the normal build
targets official Termux. Rebuild without `-PtermuxFixture=true` before
retaining the normal debug APK. Select an isolated emulator explicitly for
all ADB operations.

See [APK.3 acceptance](docs/APK_3_ACCEPTANCE.md), [APK.2 acceptance](docs/APK_2_ACCEPTANCE.md), [APK.1 acceptance](docs/APK_1_ACCEPTANCE.md) and the
[development roadmap](docs/ROADMAP.md).

## Connectivity and diagnostics

Use **Connect another device** to inspect local addresses, saved LAN settings,
and available listener evidence. A connection link and QR code appear only
when the server reports active LAN access. The code is generated locally;
Copy and Share contain only the connection URL. A successful local check
does not establish reachability from another device. Enable LAN access only
through OFFGRID's own authenticated settings.

**Diagnostics** shows available system and service evidence. The report
preview excludes addresses by default and never includes raw logs or
credentials. Review it before sharing. Offline content availability is not
inferred from an installed service. See the [APK.4 acceptance report](docs/APK_4_ACCEPTANCE.md).

## Maintenance Center

Open **Maintenance** from the launcher for local update discovery, observed
transaction and backup status, storage guidance, local activity history and
opt-in notifications. Update and backup actions open the existing authenticated
OFFGRID workspaces. Production activation, restoration and rollback remain
subject to server restrictions. Notifications are best effort while the app
is in use; the Companion does not run a background watchdog.

See [APK.5 acceptance](docs/APK_5_ACCEPTANCE.md) for security boundaries,
screenshots and outstanding physical checks.
