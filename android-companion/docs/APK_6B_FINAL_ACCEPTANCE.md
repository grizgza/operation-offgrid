# APK.6B final acceptance

**Decision — CONDITIONAL PASS. Public distribution — NO-GO pending owner review of the limitations below.** Feature freeze remains in effect.

## Closeout

The corrected Companion at checkpoint `16728c0` was accepted for the previously recorded lifecycle cycles and reboot tests. The signed candidate was subsequently installed as an in-place update. No clean installation, rollback, restore over production or release publication was performed.

### Startup and reboot

The original first-attempt failure remains unconfirmed. A later physical failure returned `web_unhealthy` while a subsequent probe found the expected web and Redis processes healthy and the remaining services absent. The implemented recovery permits one completion attempt only with a matching verified installation, healthy identified web and Redis, and idle locks. Regression tests cover the conditional path. It could not safely be forced on the active installation without interfering with managed processes. Automatic recovery has not been physically observed. A manual completion of the previously observed partial state succeeded.

The signed candidate reported Stopped after reboot, with no local health response. Start reached Running with HTTP health OK and one Redis and two Node processes sampled. Signed Stop, Start and Restart passed with the expected health transitions and process counts. The launcher reported managed identity verified. Read-only SQLite integrity returned OK with 34 migration rows after reboot. The earlier five Start/Stop cycles, three restarts and offline tests are retained as prior evidence.

### Backup and recovery

The mounted microSD was initially inaccessible to Termux because its existing Android file permission was disabled. The owner enabled that permission. No destination was configured. A dedicated independent microSD directory was provisioned using the documented protected destination configuration. The workspace then offered it as writable.

A small encrypted backup was created in the workspace. Its on-device file size and SHA-256 matched the creation result. Authentication and inspection completed, paired configuration and SQLite integrity verified, and the operation history recorded creation, verification and compatibility planning. The compatibility plan reported no blockers. No restore was performed.

Coverage was correctly reported as partial. Redis requires a separately quiesced capture. External content is referenced or excluded and service binaries are not copied. The workspace reported 14 service coverage entries and 10 external references. Service status is the workspace's inventory, not independent proof of service absence.

An ordinary first-time user cannot configure a destination entirely in the current UI. The workspace selects existing authorized destinations, while initial provisioning requires administrator configuration outside the UI. This is the documented design boundary and a usability limitation. No new permission or destination-management feature was added during the freeze.

### Signed candidate

| Item | Identity |
| --- | --- |
| Companion | 1.0.11, version code 10012, `com.glowview.offgrid` |
| APK SHA-256 | `e4f65cb2d73a9f7bbb6593de05fea5b6a5de99dea866f05a430c2294878f5360` |
| Certificate SHA-256 | `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90` |
| Server | 1.0.3, unchanged |
| Server SHA-256 | `f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c` |

The APK signature and alignment passed. The certificate matches the permanent identity. Release assembly, 43 release unit tests and release lint passed with zero lint errors and 28 warnings. The server checksum is the previously accepted pinned identity; no server installer was rebuilt.

The signed APK installed over 1.0.10. Existing installation recognition, managed controls, post-reboot status, Open Termux, Command Center and QR accessibility were checked. Appearance and launch settings matched before and after reboot, and the saved LAN setting remained enabled. QR availability was checked through accessibility without recording pairing data. Other-device reachability was not retested.

The temporary diagnostic package was removed after verification. OFFGRID and Termux remained installed. No unrelated packages were removed.

## Release readiness checklist

- [x] Preserve accepted lifecycle fixes and previous evidence.
- [x] Signed in-place update and focused physical checks.
- [x] Backup destination selection, encrypted creation, file checksum, authentication, history and read-only recovery inspection.
- [x] Post-reboot identity, health and SQLite integrity.
- [x] Diagnostic application removed.
- [x] Release build, lint, unit tests, signature, certificate, version and checksum.
- [x] Retain signed server 1.0.3 and previous Companion artifacts.
- [ ] Automatic partial-start recovery physically observed. Unsafe to force on the active installation.
- [ ] First-time destination configuration entirely in the UI. Owner decision needed on the documented administrator-only setup.
- [ ] Public distribution approval. No assets were published.

Hotspot testing remains deferred. No clean-install acceptance was repeated. Diagnostic evidence and backup details remain local.

## Storage and cleanup

Sampled available space in KiB moved from 21,168,400 to 21,164,856 on the Mac
Data volume, 72,454,076 to 72,496,292 on Moto internal shared storage, and
53,665,408 to 53,664,896 on microSD. Filesystem activity was concurrent, so
the free-space differences cannot be attributed solely to this task. The
retained signed APK is 23,996,465 bytes and the encrypted test archive is
295,115 bytes. The dedicated destination remains configured for owner use.
The diagnostic application and temporary USB tunnels and scripts were
removed. The signing vault was detached after signing.

## Closeout 2 addendum

The first-time backup UI correction is committed. Server 1.0.4 packaging is verified, but the installed production runtime lacks a supported managed update path. Physical deployment and backup UI acceptance remain pending. See [Closeout 2](APK_6B_CLOSEOUT_2_ACCEPTANCE.md). Public distribution remains NO-GO.
