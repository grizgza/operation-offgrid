# OFFGRID Companion installation guide

The Companion is an Android launcher for an OFFGRID server running inside Termux.
It can guide a first installation, open the local Command Center, and manage the
server through the supported Termux integration. It does not replace Termux.
The Companion is not publicly distributed yet. Use only an approved signed
release when one becomes available.

## Before you begin

- Use an ARM64 Android device running Android 10 or newer. Android 16 has been
  tested. Other versions and non-ARM64 devices have not received complete
  physical acceptance.
- Allow at least 2 GiB of free internal storage after downloading the installer,
  plus space for Termux prerequisites. Optional services and libraries need
  additional space.
- Install the F-Droid Termux distribution from its official page:
  https://f-droid.org/packages/com.termux/ . Open Termux once to initialize it.
  The Companion currently trusts the F-Droid signing certificate only. Do not
  uninstall or replace an existing Termux installation to satisfy this check.
- Internet access is needed to download missing prerequisites and the installer.
  A verified local installer can be selected instead. Once installed, the
  local Command Center can operate offline.

## Set up

1. Open the Companion and choose **Guided setup**. An existing OFFGRID
   installation should use the launcher. Do not force a fresh installation over
   an existing runtime.
2. Follow the device and storage checks. In Termux, review the prerequisites
   shown in the guide. Fresh setup requires Node 24 with ABI 137, Redis,
   Python, curl, tar and standard shell tools. Package repositories change.
   Check the offered Node version before installing or changing packages on
   an existing Termux installation.
3. In Guided setup, install and open the official F-Droid Termux app if
   prompted. Choose **Copy setup command**, then **Open Termux**. Paste the
   command and press Enter. Wait for the success message and return to
   OFFGRID. The command enables external access while preserving other
   Termux settings and reloads the settings locally.
4. Grant **Run commands in Termux environment** to the Companion when
   prompted. If needed, open OFFGRID app settings → Permissions →
   Additional permissions. Tap **Verify connection**. OFFGRID also checks
   when you return. If verification fails, follow the displayed guidance
   and retry. This permission lets trusted apps run commands as Termux.
   Revoke it and disable external access when no longer needed.
5. Choose **Select local installer** for an approved local v1.0.2 copy.
   Once published, the official download may also be available. The Companion checks
   the pinned size, SHA-256 and signed manifest before transferring it. The installer also
   verifies its signed distribution manifest. A checksum downloaded beside
   an untrusted file alone does not establish authenticity.
6. Review the destination and consent to install and start. Keep the Companion
   open until completion. If interrupted, inspect Termux and the launcher
   before retrying. Setup does not automatically repeat an uncertain operation.
7. Open the Command Center. Existing Easy Setup can provision optional services
   and content. Configure storage and authentication in OFFGRID as needed.

## Daily use and maintenance

Use the launcher to check status and open the local server. Start, Stop and
Restart use the managed Termux launcher. Refresh status after a timeout before
trying again. LAN access must be enabled in OFFGRID and the devices must be on
a network that permits peer connections. The network screen can share the
configured address by QR code. Do not share a QR code with an untrusted network.
The Companion does not guarantee automatic startup after reboot or continuous
background monitoring.

Server updates use OFFGRID's managed signed-update and recovery procedures.
The Companion does not activate production updates. Follow the OFFGRID backup
and recovery guide before an upgrade. Encrypted application-state backups
exclude external libraries such as ROMs, maps, models and educational
content. Protect those separately. Restoration is a deliberate managed
procedure, and requires the appropriate archive passphrase and compatible
runtime. Preserve checkpoints if an operation fails.

## Troubleshooting and verification

If Termux is not detected, check its source and version. If commands are denied,
check both Android's Run Command permission and Termux's external-app setting.
If the server is unavailable, inspect the launcher status and OFFGRID service
logs. Do not repeatedly start an operation with an unknown outcome. Android
may restrict background work; reopen the Companion to refresh status.

For a published Companion APK, verify the SHA-256 and the independently
published signing-certificate fingerprint before installation. Android SDK
users can run `apksigner verify --verbose --print-certs FILE.apk`. A debug APK
has a different signer and cannot normally be upgraded in place to the
permanent release signer. Do not uninstall a working installation without
first reviewing its preferences and recovery instructions.

Operation OFFGRID derives from Project N.O.M.A.D. by Crosstalk Solutions LLC.
See the repository LICENSE and upstream attribution for licensing details.

## Release candidate verification

The v1.0.2 server installer and Companion v1.0.1 are unpublished candidates.
Use the local file picker for authorized candidate testing. The download action
only recognizes the pinned official stable asset after publication. Do not use
a debug APK to validate release signing.

The Companion release certificate SHA-256 is
`a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`.
Use `apksigner verify --verbose --print-certs FILE.apk` and compare the
certificate with the independently published fingerprint. Compare the
installer SHA-256 with the release record. A checksum alone is not publisher
authentication. The Companion also verifies the pinned server signing key
and signed file inventory. Never share a signing keystore or passphrase.

The existing v1.0.0 server distribution remains available separately. Do not
use the fresh installer to overwrite an existing installation. Use the
supported managed upgrade and recovery procedure for existing servers.
