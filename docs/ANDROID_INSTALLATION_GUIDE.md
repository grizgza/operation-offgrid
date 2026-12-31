# Android installation and operations

For a first installation, start with [Getting Started](../GETTING_STARTED.md).
This page covers technical requirements and release handling. The v1.0.2
fresh-install candidate is not yet published.

## Platform and package requirements

The prebuilt runtime targets Android ARM64 with official Termux, Node 24 and
native module ABI 137. The installer checks architecture, prerequisites,
archive integrity, available space and destination safety. A minimum of 2 GiB
free internal space was recommended for the previously validated core archive.
Optional engines and content require additional space. The live preflight is
authoritative for the selected package.

The recommended fresh destination is private Termux storage. The installer
asks before creating it and refuses existing destinations. Shared storage
discovery requires separate consent. Content assignments are configured in
Settings and do not move files.

The local launcher checks a matching SHA-256 sidecar and uses the installer
and safety library included in the archive. A checksum sidecar alone does not
prove publisher identity. Public distribution requires a verified release
manifest and trusted signing procedure before users execute the installer.

## Fresh packages and upgrades

The v1.0.2 fresh-install candidate includes the Backup & Recovery packaging
correction. It is separate from the published v1.0.0 assets. Publication and
physical clean-install acceptance require owner approval. The candidate
installer SHA-256 is
`e7659021787754090ffc8e3c060d4e53361012697d5076ea1abff13050e0671e`.
The Companion verifies the signed distribution manifest against its pinned
server publisher key before transferring the installer. See the
[Companion installation guide](../android-companion/docs/INSTALLATION.md).

For Termux access, use the Companion’s **Copy setup command**, open Termux,
paste and press Enter, then return to OFFGRID. Grant Android’s Run commands
in Termux environment permission and verify the connection in Guided setup.

The retained v1.0.0 fresh-install archive predates the current maintenance
changes. It is separate from the signed managed-upgrade
envelopes. See the [distribution readiness review](PUBLIC_DOCUMENTATION_DISTRIBUTION_READINESS.md)
for the required validation and publication gates.

Do not point the fresh installer at a live installation. Existing installations
need a source-bound, signed managed upgrade, verified recovery checkpoints,
compatible runtime and explicit maintenance authorization. See the
[operations guide](OFFGRID_FINAL_RELEASE_GUIDE.md) and
[recovery guide](OFFGRID_DISASTER_RECOVERY_GUIDE.md).

## Managing a fresh installation

Use the path selected during setup. For the default destination:

```sh
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh start
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh status
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh diagnostics
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh stop
```

A restart interrupts the core service. The separate `offgrid` command in
managed production installations is pinned to verified release identities;
it is not automatically installed by the fresh installer. Use the launcher
for the specific runtime until a verified fresh-install command is provided.

Open the address printed by setup on the Android device. LAN access is
configured separately in Settings → Access. Use the current Wi-Fi address
and a trusted network. See [Troubleshooting](../TROUBLESHOOTING.md).

## Optional services

Easy Setup selects capabilities and content. Install optional engines from
their Settings pages and review storage and download sizes. Local operation
requires the selected engines and content to be present. Detailed historical
verification is retained in the [installation acceptance report](MILESTONE_6A2_SIMPLIFIED_INSTALLATION.md)
and [footprint report](MILESTONE_6A4_FINAL_INSTALLATION_FOOTPRINT.md).
