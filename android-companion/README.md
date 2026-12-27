# Operation OFFGRID Companion

The companion is a native Android launcher for the existing Termux-hosted
OFFGRID server. It does not install or replace the server. APK.1 provides a
read-only integration check and an embedded local Command Center. Start, Stop
and Restart remain disabled pending safe management validation.

## Build

Use JDK 17, Android SDK Platform 36 and Build Tools 35.0.0. Install the SDK
with the official Android SDK tools or Android Studio. Set `JAVA_HOME` and
`ANDROID_HOME` to your installations. The Gradle wrapper pins Gradle 8.13
and verifies its distribution checksum.

```sh
cd android-companion
./gradlew :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
python3 fixtures/test_probe.py
```

The APK is `app/build/outputs/apk/debug/app-debug.apk`. The acceptance build
is retained locally in `artifacts/offgrid-companion-0.1.0-debug.apk` with
its checksum. APKs and SDK caches are intentionally excluded from Git.
The debug signature is for development only. No release signing key is
created or distributed by this project.

## Use

Install the debug APK only on an authorized test device. The app expects
OFFGRID at `http://127.0.0.1:8080/`. Start the server through its existing
supported Termux launcher. Refresh status, then open Command Center when
local health succeeds. OFFGRID handles its own login and sessions.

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
pairs. It does not execute the launcher: its status command opens a lock
file for writing. A listener bind is reported only when socket inspection is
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

The synthetic HTTP fixture is `python3 fixtures/http_server.py`, bound to
host loopback only. For an emulator, forward its loopback port 8080 to host
18081 using an explicitly selected emulator serial. Rebuild without
`-PtermuxFixture=true` before retaining the normal debug APK.

See [APK.1 acceptance](docs/APK_1_ACCEPTANCE.md) for results and the
[development roadmap](docs/ROADMAP.md).
