# OFFGRID v1.0.0 — user and operations guide

## Release

Production runs `3a9bd83`. The managed upgrade used tooling `c24d996`
and the signed envelope pinned in the [release provenance](releases/offgrid-v1.0.0-provenance.json).
The [consolidated closeout](OFFGRID_RELEASE_CLOSEOUT.md) records acceptance
and remaining device checks.

## Install and upgrade

Use the [Android installation guide](ANDROID_INSTALLATION_GUIDE.md) for a
new, private Termux runtime. Node 24 / ABI 137 and Android ARM64 are required.
Keep optional services and personal content separate. A fresh installer
must never overwrite an existing runtime.

For an existing installation, use the exact signed source-to-target
package and verified managed driver. Verify the trusted public key, live
runtime identity, space, backup protection and external assignments first.
Obtain owner authorization for the maintenance window and fresh paired
checkpoints. Browser production activation remains disabled. Never install
an unsigned package or an isolated test signing key as production trust.

## Daily use

Command Center opens installed workspaces. Settings provides access policy,
storage assignments, Backup & Recovery, and Service Logs & Metrics. Use
manual refresh for diagnostics. CPU or memory metrics may be unavailable
under Android process restrictions. Passwordless LAN access exposes the
configured interface to trusted network peers. Enable authentication only
under the owner's approved access procedure.

Backup & Recovery creates encrypted application-state archives. Keep the
passphrase privately and protect external content separately. Browser
restoration is disabled. Use the [backup CLI guide](OFFGRID_BACKUP_CLI_GUIDE.md)
for read-only planning and the [recovery guide](OFFGRID_DISASTER_RECOVERY_GUIDE.md)
for separately authorized recovery.

## Troubleshooting

- Check HTTP health and managed service diagnostics before taking action.
- If storage is unavailable, check the original volume and assignment.
  Do not redirect writes to another location.
- If LAN access fails, check Wi-Fi and the configured access policy.
  Keep private backend listeners private.
- If a package or checkpoint fails verification, stop and preserve it.
  Request authorization before any restoration or rollback.
- Do not include passwords, session cookies, private keys or decrypted
  backup contents in logs or support reports.
