# OFFGRID Android ARM64 Installation Guide

## v1.0.0 production identity

The deployed application is `3a9bd83`. Its authorized managed upgrade from
`39032f8` used the signed envelope and tooling identified in the
[release provenance](releases/offgrid-v1.0.0-provenance.json). The fresh
installer below is for a new runtime only. The separate `a48a287` fresh
archive is not the signed managed-upgrade envelope. Preserve the production
runtime and use the managed driver only under a separately authorized
maintenance window with fresh paired checkpoints. Do not overwrite an
existing installation with the fresh installer.

This guide installs an existing OFFGRID Android ARM64 package as a new,
isolated Termux runtime. It does not replace an existing installation or
include optional service engines and user content.

The current locally validated package was built from source revision
`85f4c82d27f029b8990f8556a549f9def9fd72f2` for Termux ARM64 / Node 24 ABI 137.
It is 150,437,578 bytes (143.5 MiB) compressed; its SHA-256 is
`c986c740156ae0000ac7a0a34443862c3de0bfe2703704baf1a781633b104eaa`. The
archive was validated but this exact artifact was not installed. The retained
local artifact is
`dist/android-arm64/6a4a/offgrid-android-arm64-6a4a-85f4c82.tar.gz` and is not
a Git-hosted release. Obtain the archive, its matching adjacent
checksum sidecar, and installer launcher from the same trusted release source;
never pair files from different revisions.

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

Allow at least **2 GiB free on internal storage** before installation. For
the current 143.5 MiB archive, the installer's calculated temporary-space
preflight is about 1,563 MiB; the 2 GiB recommendation allows additional room
for filesystem variation. The check runs again against live available space.
This space excludes optional service engines and downloaded content. A map,
ZIM, GGUF model, education channel, language pack, ROM library or other user
collection needs its own selected download space plus any extraction overhead.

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

An earlier isolated installation was verified on a Moto G Power (2026), Android
16, Termux ARM64 and Node 24.23.0/ABI 137. The 6A.4 isolated `75aac4c` runtime
also started and restarted successfully offline. Full installation with
radios disabled and without a reachable prerequisite package repository was
not tested. See the [6A.2 report](MILESTONE_6A2_SIMPLIFIED_INSTALLATION.md)
and [6A.4 report](MILESTONE_6A4_FINAL_INSTALLATION_FOOTPRINT.md) for measured
package and verification details. The latest `85f4c82` archive was built and
its checksums/native dependencies were validated, but was not installed; its
offline start is therefore unverified.

## Optional services and content

The core package does not include optional service engines, language packs,
maps, ROMs, AI models or ZIM archives. Easy Setup lets you review and select
service capabilities and content, checks catalog/storage information, and
submits selected content downloads after explicit confirmation. Selecting a
service does not install its engine. Use that service's Settings page to
install or update the engine, then check its actual installed/running status.

Easy Setup's Core, Essential, Digital Basecamp, Expedition and Custom profiles
select capabilities and guidance; they do not create different application
packages or automatically install optional engines/content. Nothing is
selected for download solely because a profile was chosen. Review each
catalog item, destination and size before confirmation. The known five-ZIM
Essential sample was 20.6 MiB on disk, estimated as 22.0 MiB by catalog; it
was an explicit selection, not a profile default. Catalog totals can omit
items with unknown size and do not include all engine/extraction overhead.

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

The 6A.4 archive includes the `IconCpu` source correction, but production
remains on `a35452f`; the correction is not deployed until a separately
approved production release.

## Common installation errors

| Message or condition | Action |
|---|---|
| Node/platform/ABI is incompatible | Stop. Use official ARM64 Termux with Node 24 / ABI 137. The installer will not replace another Node runtime. |
| Archive checksum does not match | Do not install. Re-copy the archive and the matching `.sha256` sidecar from the same release. |
| Destination already exists | Choose a new empty path under Termux HOME. This fresh installer refuses to overwrite any existing runtime. |
| Insufficient storage | Keep at least 2 GiB free for the core install, then rerun the live preflight. Leave more room for selected optional engines/content; preserve recovery data. |
| Termux cannot read Downloads | Run `termux-setup-storage` in Termux and accept the Android storage prompt, then retry. |
| A required package is missing | Review the exact package list. If approved, install only those prerequisites via Termux `pkg`; a package repository connection may be required. |
| Health check fails | Preserve the printed runtime and its private install log; do not point the installer at production or delete the failed directory. Diagnose that isolated target first. |

This procedure creates a fresh isolated runtime. It is not a supported upgrade
or migration method for the existing production installation. Existing-release
upgrade and recovery remain deferred to Milestone 6B.

## Existing production installation on the Moto

The managed v1.0.0 installation uses `~/nomad-m2b/current` for the active
release and `~/nomad-m2b` for persistent state. Its environment file is
`~/.nomad_env`. The supervisor is inside the active release at
`current/supervisor/termux_core.sh`. The runtime root is not a source checkout,
so `~/nomad-m2b/install/termux_core.sh` is not the launcher.

The production-pinned [Termux command](../install/offgrid) is installed as
`$PREFIX/bin/offgrid` on this Moto. Use it from Termux.

```sh
offgrid start
offgrid status
offgrid stop
offgrid restart
```

Start and status were verified on the physical device. Stop and restart use
the same managed supervisor and were not exercised against the healthy
production service during this repair. Restart briefly interrupts the core
service. The wrapper checks the expected release and supervisor fingerprint
and refuses an unrecognized release. After an approved upgrade, update its
revision and supervisor pin only after verifying the new release.

The direct managed start command, if the wrapper is unavailable, is

```sh
NOMAD_ENV_FILE="$HOME/.nomad_env" bash "$HOME/nomad-m2b/current/supervisor/termux_core.sh" start
```

Android Chrome can open `http://127.0.0.1:8080/` on the Moto. The current
Wi-Fi URL is `http://192.168.1.66:8080/` while the phone retains that address
and LAN access is enabled. A Mac connected by USB can use
`http://127.0.0.1:18080/` with the existing ADB forward
`adb forward tcp:18080 tcp:8080`.

### Startup and LAN maintenance check

The existing production release `3a9bd83` was started through its verified
supervisor. Redis, web, worker and watchdog reported running, with one web,
worker and watchdog process each. SQLite integrity was `ok` and the
migration ledger contained 33 rows. The application key and access settings
were preserved. Kolibri and File Sharing reported running. Internal shared
storage and the microSD were available.

LAN was already enabled and the web listener bound `0.0.0.0:8080`. Both
localhost and the Moto's own Wi-Fi address returned HTTP 200. A Wi-Fi
reconnect preserved the address but did not restore Mac-to-Moto connectivity.
The Mac and Moto could reach the gateway, while peer neighbor resolution
failed in both directions. The exact network policy causing this could not be
verified. Check that both devices are on a network permitting peer traffic,
including guest/client isolation and any VPN policy. No router settings were
changed. USB remains the fallback.

The signed v1.0.1 candidate `14c660c` was subsequently activated through the
managed upgrade. The launcher now accepts the verified `3a9bd83` and
`14c660c` release identities with the pinned supervisor fingerprint.
See [the performance and deployment report](OFFGRID_V1_0_1_RETRO_LIBRARY_PERFORMANCE.md)
for the transaction results. Use `offgrid status` to check the managed runtime.

The Wi-Fi address can change with the network. During the v1.0.1 verification,
`http://172.20.10.10:8080/` worked from the Mac on the iPhone hotspot.
Android localhost remains `http://127.0.0.1:8080/` and USB forwarding remains
available at `http://127.0.0.1:18080/` on the Mac.
