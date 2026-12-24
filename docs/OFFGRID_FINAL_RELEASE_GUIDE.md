# OFFGRID release and operations guide

## Installation

Use 64-bit Android with the supported Termux environment and Node 24 / ABI 137.
The [Android installation guide](ANDROID_INSTALLATION_GUIDE.md) describes the
prebuilt installer and prerequisites. The separate final package is identified
in the [Milestone 8 report](MILESTONE_8_FINAL_RELEASE.md). Obtain the archive and
its checksum from the same trusted distribution channel. Verify SHA-256 before
using the matching installer. Install only into a new, dedicated runtime when
evaluating a fresh installation. Optional service engines and personal content
are provisioned separately. Never point a fresh installer at an existing
production runtime.

## Daily use

Open Command Center to reach the installed workspaces. Settings manages storage
authorizations, access policy, sessions, service diagnostics and backup planning.
Enable LAN access only on a trusted network and protect it with authentication.
A passwordless LAN must be explicitly confirmed. Use Service Logs & Metrics for
native service status and sanitized diagnostics. Use Backup & Recovery to create
and verify encrypted application-state archives. Keep external libraries and
models independently backed up; a storage assignment is a reference, not a copy.

## Upgrade and recovery

Production still targets the separately validated `39032f8` package. Follow the
[production migration runbook](OFFGRID_PRODUCTION_MIGRATION_PLAN.md) and
[disaster recovery guide](OFFGRID_DISASTER_RECOVERY_GUIDE.md). Verify the
independent encrypted backup, exact source identity, signed target binding,
production key custody, available space and owner approval before any managed
migration. The browser cannot activate a production update. Never use the
isolated test signer or overwrite a live database with a fresh installation.
A failed migration requires an explicitly authorized paired recovery using
the documented checkpoint; do not attempt an in-place database downgrade.

## Troubleshooting

- If health fails, inspect managed service status and sanitized logs. Check the
  persistent runtime root and environment file before starting anything.
- If a library is unavailable, confirm its existing authorized storage volume is
  mounted. Avoid changing or recreating the library assignment.
- If LAN access fails, check Wi-Fi, configured LAN policy and the managed
  listener status. Do not expose native backend ports directly.
- If an update cannot be verified, check the configured production signer,
  private staging permissions and package checksum. Missing trust fails closed.
- If recovery is needed, preserve the failed state and paired checkpoint.
  Obtain approval before restoring. Never paste passphrases or session cookies
  into logs or support reports.
