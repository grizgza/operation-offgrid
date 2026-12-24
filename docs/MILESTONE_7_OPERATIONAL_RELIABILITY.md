# Milestone 7 — Operational Reliability

**PARTIAL.** Isolated source implementation and focused local verification are complete for the runtime guard and Kolibri listener and crash recovery changes. No production release, service restart, device setting change or restoration was performed.

## Implemented

- Android production HTTP startup requires explicit absolute runtime, environment and database paths. The existing database must be nonempty, writable and canonically inside the selected runtime. Missing or escaped paths fail before the application can initialize directories. The existing Termux supervisor still selects the persistent environment.
- Kolibri gateway listeners reconcile private Wi-Fi and Ethernet addresses every ten seconds while the gateway is active. Loopback remains required. Removed addresses close, new addresses bind as paired origins, and transient bind failures are logged once and retried. Cellular, VPN, public and link-local addresses are excluded. The existing request authorization and origin policy remain in force.
- Unexpected Kolibri exits use a cancellable three-attempt backoff of 2, 5 and 15 seconds. A minute of healthy operation resets the budget. Manual stop, restart, removal, installation and shutdown cancel pending retries. Existing configured enablement is checked before automatic startup.

## Verification

Node 24 typecheck passed. Twenty-eight focused tests passed across runtime identity, listener and retry tests, existing Kolibri gateway policy tests and storage registry tests. The storage fixture also verified reconnection to the same volume without redirecting its assignment. The listener test used real ephemeral loopback sockets with simulated interface changes. Other tests used temporary synthetic files and injected retry timers. The tests did not access production databases or services.

The initial test launcher attempted to bind the development asset server inside the sandbox and returned EPERM. Running the isolated test entrypoint directly avoided the asset server. The final socket test ran with approved loopback permissions.

## Consolidated physical acceptance checklist

Complete these together on an authorized isolated Android environment. No production restart, reboot, permission changes or cleanup was performed in this development pass.

- [ ] Confirm Termux:Boot is installed from a compatible source, opened once, and the owner-configured boot entry invokes the intended persistent runtime after an authorized reboot.
- [ ] Verify Android battery restrictions, background operation and recovery after force termination. Record device settings and any OS restrictions.
- [ ] Exercise core process failure, bounded recovery and intentional stop; verify Kolibri retry and private/LAN listener recovery after Wi-Fi loss and return.
- [ ] Disconnect and reconnect the same SD card safely. Confirm assigned paths become unavailable and recover without redirecting writes or changing assignments. Check an isolated low-storage case.
- [ ] Verify authenticated LAN and local access, inactivity expiry despite background requests, logout, revocation and persistence across a managed restart.
- [ ] Check service diagnostics, sanitized logs, storage warnings and application health on the Moto. Verify both themes and offline access.
- [ ] Review any remaining log/backup retention proposals separately with exact paths and owner approval. Complete the deferred 6D exercise only when genuinely isolated Android capacity is available.

## Storage

Mac available space changed from 27,842,668 KiB to 27,750,940 KiB. Moto shared internal changed from 12,425,920 KiB to 12,425,800 KiB, and microSD stayed at 53,670,272 KiB. Moto internal space is below the 20 GiB warning threshold. No large builds, transfers or device writes were performed. Tests used small synthetic fixtures and removed their own temporary files. The Mac free-space delta includes unrelated filesystem activity and cannot be attributed to this task.

## Native service logs and metrics

The Settings link previously opened port 9999. The legacy Docker compose configuration assigns that port to Dozzle, an optional Docker log viewer. Native Termux has no Dozzle listener. Settings now opens an in-app diagnostics page instead, using the existing authenticated router and no additional listener or polling.

The view reads bounded tails from known supervisor and native log paths, reduces structured logs to messages, omits credential-bearing lines and redacts long tokens and URL queries. Copy exports the same sanitized snapshot. Core PID records are checked against process start times; Kiwix also checks its executable. Linux process samples provide uptime, CPU and RSS where accessible. Unavailable metrics are labeled accordingly. Kolibri recovery events are retained in memory, while core restart events come from the supervisor log. Native AI and Copyparty errors are included where safely available. Refresh is manual after the initial load.

Focused verification passed the diagnostic formatting, process-stat and recovery-event tests, TypeScript typecheck, and a synthetic local Chrome layout check at 360–1920px in both themes, including selection and refresh with external hostname resolution disabled. No production deployment or service restart was performed. Physical Termux metrics and authenticated LAN behavior remain for device acceptance.

Storage for this refinement changed from 27,548,944 to 27,491,928 KiB available on the Mac and from 12,425,264 to 12,425,196 KiB on Moto shared storage. Moto remains below the 20 GiB warning threshold. The local Chrome check removed its disposable profile. No device files were created or removed by the read-only storage checks. The Mac delta includes unrelated filesystem activity and is not attributable solely to this change.

## Operational readiness and session policy

The native supervisor now starts a bounded core watchdog with the managed services. It retries missing managed processes up to three times, resets after a stable minute, and stops with the supervisor. It never kills an untracked process or automatically restarts a merely unresponsive process. A failed recovery is logged in `watchdog.log`; inspect the logs and use the supported managed start command. Kolibri retains its existing bounded retry and listener reconciliation.

The optional `install/termux_boot.sh` helper requires the explicit persistent environment and an existing database under its runtime. The Android package includes the helper. An owner-installed Termux:Boot entry may invoke it with the absolute environment-file path. No boot entry, Android battery exemption or wake lock is installed automatically. Termux:Boot availability and Android battery restrictions require device verification. A force-stopped app may require the owner to open it again.

Settings → Access provides an inactivity timeout and an absolute duration, defaulting to 30 minutes and 12 hours. Limits are 1–1,440 minutes and 1–24 hours, with idle time no longer than the absolute duration. A private SQLite registry stores token hashes and revocation state across restarts. Sign-in creates a new registry entry; logout and owner-directed revocation invalidate it server-side. Changing the policy cannot revive expired sessions. Existing pre-policy sessions require one sign-in. File-backed session cookies remain HttpOnly and CSRF protection remains enabled.

Only trusted browser input sends a throttled activity request. Ordinary API requests and background polling never extend the deadline. The Kolibri application frame forwards trusted interaction through its existing origin-checked bridge. Nested educational content and passive playback do not extend the session. Long-lived OFFGRID event streams close at expiry or revocation.

Settings → Service Logs & Metrics reports native diagnostics and read-only storage discovery. Storage inspection skips assignment migrations and never redirects a missing volume. The readiness display distinguishes a boot entry from verified Android execution and leaves battery optimization unverified until checked on-device.

Focused local verification covered session expiry, policy changes, revocation, persistence, CSRF and real isolated HTTP sign-in/restart, read-only storage inspection, recovery events and boot guard fixtures. Typecheck and shell syntax checks passed. The earlier 28-test evidence remains valid. Native Android boot, watchdog and removable-media behavior are pending the checklist above. Mailing-list subscription UI, endpoint and implementation were removed; upstream attribution and licensing remain.

## Current storage

Mac available space changed from 27,471,240 to 27,293,740 KiB. Moto shared internal changed from 12,425,264 to 12,425,736 KiB. Moto remains below the 20 GiB warning threshold. No large build, device write or production operation was performed. Only disposable local test fixtures were removed. The Mac delta includes unrelated filesystem activity and is not attributable solely to this work.

### Optional Android boot setup

After device acceptance and owner approval, install a compatible Termux:Boot companion, open it once, and create an executable entry named `~/.termux/boot/offgrid`. Use the actual installed helper and persistent environment paths. For example, an entry can contain

```bash
#!/data/data/com.termux/files/usr/bin/bash
exec bash /absolute/path/to/supervisor/termux_boot.sh /absolute/path/to/config/runtime.env
```

For a source installation, use its `install/termux_boot.sh` and actual environment file. Verify the paths before enabling the entry. In Android settings, review the Termux and Termux:Boot battery/background restrictions. The app does not change them or acquire a wake lock automatically. A wake lock consumes power and should be enabled only with owner approval. Boot, background survival and force-stop behavior depend on the Android version and vendor settings.
