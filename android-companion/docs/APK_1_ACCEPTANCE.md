# APK.1 Companion foundation acceptance

**CONDITIONAL PASS · GO for APK.2 isolated development.** The native shell,
local WebView and official Termux read-only command round trip passed on the
physical Moto. The limitations and restored permissions are recorded below.
APK.2 requires separate authorization.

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
  rendering was verified in the subsequent Moto test. Physical sign-in remains untested.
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
with an in-memory random correlation token and timeout. The companion does not log command output,
credentials or session cookies. The WebView allows the exact
loopback origin, disables file and content access and mixed content, and has
no native JavaScript bridge. First-party sessions remain under OFFGRID's
control.

## Physical Moto acceptance

- Installed the existing debug APK on the Moto G Power (Android API 36,
  ARM64). Its installed base APK is 28,564,945 bytes (27.24 MiB). App data
  and ART allocation are additional and were not separately measured.
- Native launcher and branding rendered on the 1080 × 2388 display.
  Light, Dark and System selections worked. System was restored.
  Cold launch succeeded; the transient system splash was not captured
  reliably. The app icon is configured as an adaptive compass icon.
- The app detected the installed F-Droid Termux 0.118.3 service and its
  pinned signing certificate. Run Command permission was initially absent.
- The local health indicator showed available and the actual Command Center
  rendered in the WebView. Android Back returned to the native launcher.
  The fresh WebView displayed the Command Center without a login prompt;
  no credentials or authentication settings were changed. Interactive
  sign-in and a radio-disabled physical offline test were not performed.
- Closing only the companion left OFFGRID healthy (`/api/health` returned
  `{"status":"ok"}` over a temporary USB forward, subsequently removed).
  No production service start, stop or restart was issued.
- Read-only inspection of the existing Termux release pointer identified
  `6e9598a`, with release designation
  `1.0.1-layout` and applicationVersion `0.0.0` in release.json. The
  launcher SHA-256 matched the companion's pinned launcher. This identifies
  the installed pointer, not independently the running process executable.
  The native app verified the pointer metadata during the later Run Command test.
- The only matching external-app property line was commented out. No
  active `allow-external-apps=true` setting was observed. Both privileged
  changes were later approved for the temporary test below.
  The original permission-not-granted state was displayed correctly in
  Diagnostics. No production application configuration or credentials were changed in the initial check.

### Physical screenshots

Cropped to exclude the status and navigation bars.

[Dark launcher](screenshots/moto-launcher-dark.png) ·
[Light launcher](screenshots/moto-launcher-light.png) ·
[Command Center](screenshots/moto-command-center.png) ·
[Diagnostics](screenshots/moto-diagnostics.png)

## Storage

Before physical testing the Mac reported 13.14 GiB available and the Moto
reported 6.65 GiB. After testing they reported 13.02 GiB and 6.62 GiB,
respectively. Both are below the 20 GiB warning threshold; Moto is also
below the 10 GiB threshold for large operations. Only the existing small
debug APK was installed. No production artifacts were removed. Available
space includes unrelated filesystem activity and is not an exact app-size
measurement. The reusable local SDK, Gradle cache and AVD remain as
described in the earlier emulator acceptance evidence.

## Final physical Termux integration acceptance

- Exclusive device access was confirmed with the storage-cleanup thread.
  The existing F-Droid Termux installation was retained. Its signer matched
  the companion pin.
- With Run Command temporarily granted and external apps still disabled, the
  fixed probe was rejected. The companion displayed a refusal and Termux
  reported the external-app policy error. With the property temporarily
  enabled, the official foreground-capable RUN_COMMAND service returned
  stdout, exit code 0 and the parsed result to the companion.
- The probe recognized the managed launcher and release pointer at
  `6e9598a`. Release metadata reported applicationVersion `0.0.0` and
  designation `1.0.1-layout`. This metadata is not a verified semantic
  application version. Managed PID/start-time records reported running;
  independent HTTP health returned `{"status":"ok"}`. Listener inspection
  remained unknown on Android. PID records and the release pointer do not
  independently authenticate the executable.
- Moving the companion to the background and back retained the displayed
  result and granted permission. The Command Center still rendered. No
  command was initiated from the background.
- After testing, the original Termux properties file was restored from a
  private copy with a byte-integrity check. The temporary Run Command grant
  was revoked and the companion showed permission required again. The
  temporary helper and its watchdog were removed. The release pointer was
  unchanged and HTTP health remained OK. No production service was restarted.

### Output and timeout limitations

The successful stdout contained only the fixed structured probe fields.
The companion requires a successful exit code and parses the bounded
stdout format. It does not display raw stderr; the refusal used a generic
message. A forced nonzero shell exit and a timed-out real command were not
induced on production. The 20-second UI timeout and late-result rejection
were reviewed in source. Cancelling the pending callback does not terminate
a command already running in Termux. Add isolated fault-injection coverage
before expanding service controls.

### Permission and setup assessment

The companion declares `com.termux.permission.RUN_COMMAND`. Termux also
requires `allow-external-apps=true` in its properties file. The pinned
Termux 0.118.3 service reads that property for each request, so this check
needed no Termux restart or settings reload. See the
[Termux integration guide](https://github.com/termux/termux-app/wiki/RUN_COMMAND-Intent)
and [version-pinned policy check](https://github.com/termux/termux-app/blob/v0.118.3/app/src/main/java/com/termux/app/utils/PluginUtils.java#L278-L291).

The Android grant can persist across app launches until revoked. The
companion can explain setup and open its app permissions page. The owner
must grant the permission and explicitly edit the Termux property; the
companion does not silently edit it. Android 16 restricts background
foreground-service starts. The companion dispatches from a visible user
action and reports a bounded timeout; background execution is not
guaranteed.

For APK.2, keep command access optional and off by default. Grant it only
for explicit owner-approved operations. Termux's permission allows
arbitrary commands to be requested by an authorized app, beyond this
companion's fixed probe. Prefer a narrowly scoped, authenticated service
interface for future controls if available. Keep the WebView isolated from
native command dispatch and require separate approval for mutations.
The official guide warns about the broad access granted to trusted clients.

## Storage after final integration test

Mac available was approximately 12.81 GiB before and 12.83 GiB after.
Moto internal available was approximately 6.62 GiB before and 6.61 GiB
after. Filesystem readings include unrelated activity. No large builds or
downloads were needed. The small temporary configuration helper and
private backup were removed after restoration. Earlier physical APK
installation and emulator storage measurements are recorded above.

## Remaining limitations

Physical interactive login, radio-disabled offline behavior, transient
splash capture and forced timeout handling remain unverified. No settings
were changed to test them. Service controls remain disabled. The physical
probe's listener result was unknown.
