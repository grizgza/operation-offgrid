# APK.5 — Maintenance and recovery acceptance

**CONDITIONAL PASS** for isolated development. Physical acceptance and public distribution remain gated. The normal debug build is version 0.5.0, version code 5. No production device, service, backup or release was changed.

## Implementation

The launcher opens a native Maintenance Center in System, Light and Dark themes. It shows installed identity when the existing fixed probe can verify it, update transaction status, backup observations, recovery guidance, internal free space, notification preferences and a bounded local activity history. It uses the existing diagnostics and managed lifecycle rather than introducing another supervisor.

The official GitHub release catalog is queried only when requested. Drafts and prereleases are excluded. A server listing must have a newer stable version and a managed filename with a matching source revision prefix. A fresh installer is never offered as an update. This is a discovery hint, not cryptographic authorization or a compatibility decision. Exact source, platform, storage, signature and checkpoint checks belong to the existing OFFGRID updater. The catalog does not authorize activation. The current official server release listing does not supply a matching managed update for the installed production revision. No Companion release is assumed to exist.

The update and backup buttons open fixed loopback OFFGRID workspaces in the existing restricted WebView. Package selection, signature verification, preflight, preparation and any supported confirmation remain subject to the server's authorization and runtime restrictions. Production browser activation remains disabled. The Companion cannot activate updates, restore data, roll back, install APKs or run arbitrary commands. A published Companion listing, if present, opens its official release page for Android's normal installation flow. A release listing alone does not verify an APK signer; no native APK installation or signing trust is asserted.

Read-only status uses the existing loopback session when available, without following redirects. Authentication can still be required. Only allowlisted status fields and counts are retained. Backup creation, import, authentication and read-only planning use the existing Backup & Recovery workspace. Its passphrase handling and destination authorization remain server-controlled. State backups do not include external libraries, models, ROMs or maps. Checkpoint presence is not an integrity check. Inspect it in the server workspace.

## Notifications and background behavior

Notification categories start disabled. Android 13 and later permission is requested only when opting in. Events use local channels and secret lock-screen visibility. History retains at most 100 enum events and timestamps without command output, paths, credentials or passphrases. Repeated observed transaction and storage conditions are deduplicated. Server availability alerts require a previously verified running state. A user-requested stop is not an unexpected failure.

Checks occur on app use or manual refresh. There is no background polling, persistent foreground service, automatic reboot startup or guaranteed background delivery. Android can suspend the app or suppress notifications. Existing Termux execution owns the server. Battery guidance opens settings only on request and changes no system policy.

Storage is measured with Android StatFs. Advisory bands use binary GiB with thresholds of 25, 20, 10 and 5. Actual package eligibility remains the server's responsibility. No automatic cleanup is performed.

## Verification

- Offline Gradle debug assembly and unit tests passed, 23 of 23 tests including five new maintenance policy tests.
- Android lint passed with zero errors and 26 warnings.
- Existing synthetic managed-upgrade tests passed 14 of 14 and production trust adapter tests passed 9 of 9. These exercise isolated preparation and activation, invalid signatures, untrusted keys, tampering, wrong targets and unsafe stages. They do not establish real production or Android server activation.
- API 36 emulator displayed the Maintenance Center in light and dark themes using a loopback synthetic HTTP fixture. The fixture returned a prepared transaction and completed backup observation. No real backup, download or activation ran in the emulator. Screenshots predate the final notification-policy-only code adjustment.
- Permission decisions and deduplication were tested as pure policies. Android permission dialog grant and denial, real authenticated backup operations, download interruption and real Termux update behavior remain physical or integration checks.

![Dark Maintenance Center](screenshots/apk5-dark.png)
![Light Maintenance Center](screenshots/apk5-light.png)
![Backup status in light mode](screenshots/apk5-backup.png)

## Artifact and storage

The local normal debug APK is `artifacts/offgrid-companion-0.5.0-debug.apk`, 30,156,203 bytes. Its SHA-256 is recorded in the adjacent checksum file. The APK is excluded from Git and has not been published. The Mac development volume had approximately 11.13 GiB available at entry and 10.71 GiB at close, measured with df. The isolated read-only emulator temporarily reduced available space to approximately 10.23 GiB. The task-created emulator was stopped and its ADB forwarding removed. Build caches and the local debug artifact remain for reuse. No Moto storage measurement or physical device operation was performed.

## Physical acceptance plan

With separate approval, verify the actual authenticated update and backup workspaces without activating production updates or creating a production backup. Exercise notification grant and denial, user-initiated lifecycle alerts, and storage guidance. Test preparation, interruption, signature rejection and explicit confirmation only in an isolated disposable server environment. Confirm relaunch behavior and Android background limitations. Do not activate the retained v1.0.1 package or roll back OFFGRID or Kolibri.

Carry forward genuine clean installation as a mandatory public-distribution gate, physical fresh credential login, WebView downloads, fullscreen behavior, command timeout injection and independent listener inspection. Hotspot testing remains deferred at the owner's request. A public Companion signing identity, release process and compatibility verification are required before distribution. No APK.6 work is authorized by this result.

## Physical Moto acceptance

**CONDITIONAL PASS** for the non-disruptive Companion checks. **NO-GO for public distribution or APK.6 release work** until the mandatory gates in the [release checklist](APK_6_RELEASE_READINESS.md) are resolved.

The original `ee11f196…` debug APK installed in place with the same debug signer as the installed 0.4.0 build. Physical testing found that the server reports placeholder version metadata and the maintenance screen displayed it as a real version. The focused correction treats that value as unavailable and prevents compatibility claims based on it. Workspace titles now identify their destination. A user-initiated local test notification supports safe delivery testing. The corrected APK was installed in place without clearing data.

- Production revision `6e9598a` remained active. HTTP health passed before and after, SQLite integrity was OK, and the migration ledger had 33 rows. The managed control lock was idle. The inspected transaction directory contained no top-level transaction records. This does not independently verify every recovery journal.
- Web, worker, Redis, Kolibri and Copyparty reported running. The retained `14c660c` release was present. Configuration and storage configuration fingerprints remained unchanged. The effective APP_KEY could not be independently verified from the inspected configuration sources. No key value was exposed.
- The app identified the release revision and Companion 0.5.0. The production version field was `0.0.0`, so the corrected UI reports version unavailable. The official catalog check completed with no compatible managed update offered. Fresh installers were excluded. No official Companion release was offered.
- The update workspace opened read-only. Its status endpoint returned HTTP 503. Backup & Recovery navigation reached the existing workspace, which returned HTTP 500, and its status endpoint also returned HTTP 500. History, destinations and checkpoint integrity could not be established through those endpoints. No backup, update preparation or restoration was attempted. The UI shows unknown status.
- Android notification denial and grant were tested. The local test notification registered the server channel, delivered once after two quick requests, opened Maintenance when tapped, and could be dismissed. Delivery and dismissal were also checked while the app was backgrounded. The original disabled categories and System appearance were restored and notification permission was revoked. Android retains the newly registered notification channel.
- Maintenance history survived Companion relaunch. Screen sleep/wake and normal unlock preserved HTTP health. No continuous background monitoring or reboot startup was demonstrated. Existing Termux supervision remained in charge.
- Fresh credential login, WebView downloads, fullscreen content, physical command timeout injection and independent listener inspection remain unverified. The listener was unknown under Android restrictions. Hotspot testing remains deferred by the owner.

### Physical screenshots

| Dark | Light |
| --- | --- |
| [Maintenance dark](screenshots/apk5-moto-dark.png) | [Maintenance light](screenshots/apk5-moto-light.png) |

### Final artifact and storage

The corrected local debug APK is `artifacts/offgrid-companion-0.5.0-physical-debug.apk`, 30,161,739 bytes. SHA-256 `295ebd85136d3bd5f0a9c16a66c38397dee273abcbf490e97d4b48918247ebde`. The original artifact remains retained. The installed app data directory measured 8,572 KiB. Offline build and 23 unit tests passed. Lint reported zero errors and 26 warnings.

Mac available space was approximately 12.14 GiB before and 11.99 GiB at close. Moto available space was approximately 28.22 GiB before and 28.21 GiB at close. These are filesystem readings and include unrelated allocation changes. The temporary Termux helper files and USB forward were removed. Production was not restarted or updated.
