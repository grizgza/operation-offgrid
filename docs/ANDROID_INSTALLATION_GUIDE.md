# OFFGRID Android ARM64 Installation Guide

This guide installs an existing OFFGRID Android ARM64 package as a new,
isolated Termux runtime. It does not replace an existing installation or
include optional service engines and user content.

## Files and prerequisites

Obtain these three matching files and put them in Termux's `Downloads` folder:

1. The Android ARM64 `.tar.gz` archive.
2. Its adjacent `.tar.gz.sha256` checksum file.
3. The standalone `install_offgrid_termux.sh` launcher.

Use the official Termux application on a 64-bit ARM Android device. The
validated runtime requires Termux Node 24 with native-module ABI 137, Redis,
Python, `curl`, `tar`, `sha256sum`, `flock`, and Termux core utilities. The
launcher checks for missing package commands and offers to install only the
missing Termux packages after confirmation. It does not run a system upgrade,
replace an existing Node/Python/Redis installation, compile the application,
or download npm dependencies. If Node is present but incompatible, setup stops
and explains the expected version.

If Termux has not been granted access to shared storage, run
`termux-setup-storage` in Termux and accept the Android permission prompt. This
is needed to read files from Downloads. It does not make the recommended
private OFFGRID runtime inherit shared-storage or microSD roots.

## Install

Run this one command in Termux, replacing the example archive name with the
actual local filename:

```sh
bash ~/storage/downloads/install_offgrid_termux.sh \
  ~/storage/downloads/offgrid-android-arm64.tar.gz
```

The launcher verifies ARM64 and Termux, checks the local SHA-256 sidecar,
reports available storage and ports, prompts for a new destination, and asks
before changing anything. Private isolated storage is the default. Choosing
shared storage requires a separate explicit authorization because shared
Termux files and configured microSD roots may become discoverable. Existing
content assignments are never copied automatically. Existing destinations,
production roots, source checkouts and symlink targets are refused.

When all prerequisites are present, the installation itself works from the
local archive without reaching GitHub, npm or another application download
source. If a prerequisite is absent, the launcher explains that Termux's
package repository is needed and waits for explicit confirmation before
installing the identified packages. A complete offline prerequisite bundle is
not part of this release.

The installer checks the archive layout and links before safe extraction,
validates embedded checksums and native Android modules, writes a private
runtime configuration, runs database migrations and seeders, starts the
managed services, and checks local HTTP health. Success output gives the
selected local URL. Secrets are not printed. Installation details are kept in
the selected runtime's `logs/install.log`.

## Manage this runtime

Use the exact path printed by the installer; this prevents commands from
selecting another OFFGRID installation:

```sh
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh start
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh status
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh diagnostics
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh restart
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh stop
```

Replace `~/offgrid-prebuilt` with the destination you selected. The actual
application URL and port are printed during installation. These commands use
the existing managed supervisor, and their actions are limited to that
runtime. Service engines and their content are provisioned separately.

## Storage modes

- **Private isolated HOME (recommended default):** application-private paths
  live under the selected runtime and an empty private HOME. Shared Downloads,
  production OFFGRID data and removable storage are not automatically
  discovered. Add only authorized content locations later in Settings.
- **Shared Termux HOME:** requires explicit consent at setup. Locations
  configured for Termux may be discoverable, but existing OFFGRID assignments
  are not copied or authorized by the installer.
- Android shared storage and microSD remain distinct from application-private
  data. A saved but unavailable content folder remains unavailable; it is not
  redirected to a different volume.

The isolated installation has been verified on a Moto G Power (2026), Android
16, Termux ARM64 and Node 24.23.0/ABI 137. Offline application startup was not
physically tested because disabling network radios would interrupt the active
production LAN. See the [6A.2 report](MILESTONE_6A2_SIMPLIFIED_INSTALLATION.md)
for measured package and verification details.

## Optional services and content

The core package does not include optional service engines, language packs,
maps, ROMs, AI models or ZIM archives. Easy Setup lets you review and select
service capabilities and content, checks catalog/storage information, and
submits selected content downloads after explicit confirmation. Selecting a
service does not install its engine. Use that service's Settings page to
install or update the engine, then check its actual installed/running status.

Download content only to a configured, available destination with enough free
space. Preserve saved assignments when a volume is unavailable; do not
substitute a different location without reviewing the assignment. Large map
regions, ROMs and AI models are separate optional downloads. See the
[6A.3 report](MILESTONE_6A3_OPTIONAL_SERVICE_PROVISIONING.md) and
[6A.3A follow-up](MILESTONE_6A3A_PROVISIONING_REMEDIATION.md) for physical
results and limits. The isolated Android Chrome CyberChef 11.7.0 workspace now
initializes and passed focused Base64, SHA-256 and JSON operations. Its earlier
loading screen was not reproducible and has no confirmed root cause. Fresh
provisioning of several optional engines and true-offline operation remain
unverified; the Easy Setup `IconCpu` correction is awaiting production
deployment.
