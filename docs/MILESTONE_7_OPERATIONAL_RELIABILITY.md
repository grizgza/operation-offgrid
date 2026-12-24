# Milestone 7 — Operational Reliability

**PARTIAL.** Isolated source implementation and focused local verification are complete for the runtime guard and Kolibri listener and crash recovery changes. No production release, service restart, device setting change or restoration was performed.

## Implemented

- Android production HTTP startup requires explicit absolute runtime, environment and database paths. The existing database must be nonempty, writable and canonically inside the selected runtime. Missing or escaped paths fail before the application can initialize directories. The existing Termux supervisor still selects the persistent environment.
- Kolibri gateway listeners reconcile private Wi-Fi and Ethernet addresses every ten seconds while the gateway is active. Loopback remains required. Removed addresses close, new addresses bind as paired origins, and transient bind failures are logged once and retried. Cellular, VPN, public and link-local addresses are excluded. The existing request authorization and origin policy remain in force.
- Unexpected Kolibri exits use a cancellable three-attempt backoff of 2, 5 and 15 seconds. A minute of healthy operation resets the budget. Manual stop, restart, removal, installation and shutdown cancel pending retries. Existing configured enablement is checked before automatic startup.

## Verification

Node 24 typecheck passed. Twenty-eight focused tests passed across runtime identity, listener and retry tests, existing Kolibri gateway policy tests and storage registry tests. The storage fixture also verified reconnection to the same volume without redirecting its assignment. The listener test used real ephemeral loopback sockets with simulated interface changes. Other tests used temporary synthetic files and injected retry timers. The tests did not access production databases or services.

The initial test launcher attempted to bind the development asset server inside the sandbox and returned EPERM. Running the isolated test entrypoint directly avoided the asset server. The final socket test ran with approved loopback permissions.

## Remaining acceptance

- Verify Android startup and managed service recovery after reboot and force termination on an authorized isolated device. No boot add-on or production launcher was installed.
- Verify actual Android Wi-Fi loss and return, LAN authorization, and Kolibri restart behavior. The current tests simulate interface changes.
- Verify removable-storage rediscovery on actual reconnect without changing assignments, and complete isolated low-storage failure checks.
- Review log and backup retention with exact-path inventories and approval gates. No production cleanup or retention changes were made.
- Complete 6D on a genuinely separate Termux environment and retain the independent encrypted backup copy. The Moto's owner-only Termux installation cannot safely host the disposable offline package installation. See the [6D report](MILESTONE_6D_COMPLETE_DISASTER_RECOVERY.md).

## Storage

Mac available space changed from 27,842,668 KiB to 27,750,940 KiB. Moto shared internal changed from 12,425,920 KiB to 12,425,800 KiB, and microSD stayed at 53,670,272 KiB. Moto internal space is below the 20 GiB warning threshold. No large builds, transfers or device writes were performed. Tests used small synthetic fixtures and removed their own temporary files. The Mac free-space delta includes unrelated filesystem activity and cannot be attributed to this task.
