# OFFGRID Companion installation guide

## Required component compatibility

Choose **Install Required Components** when setup asks for additional files.
If an installed component needs a compatible C++ runtime, choose **Update
Required Components**. The Companion checks the proposed Termux package
changes, keeps existing configuration files and verifies that Node actually
starts before continuing. It does not replace a working Node installation.
An internet connection may be needed for these downloads.

If an update cannot be performed safely, open **Show component details**
and use **Check Required Components** to retry after reviewing the message.
Unsupported versions, unexpected package removals and failed verification
stop setup. Do not downgrade packages or remove an existing installation to
force setup to continue.

When the verified installer is ready, select **Install & Start OFFGRID**.
After startup is verified, choose **Open Command Center**.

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
- If Termux is missing, use **Download & Install Termux** in the wizard.
  The reviewed F-Droid release is 0.118.3. The official website remains
  available as a fallback. Open Termux once to initialize it.
  The Companion currently trusts the F-Droid signing certificate only. Do not
  uninstall or replace an existing Termux installation to satisfy this check.
- Internet access is needed to download missing prerequisites and the installer.
  A verified local installer can be selected instead. Once installed, the
  local Command Center can operate offline.

## Set up

1. Open the Companion and choose **Guided setup**. An existing OFFGRID
   installation should use the launcher. Do not force a fresh installation over
   an existing runtime.
2. Follow the device and storage checks. Android ARM64 and at least 2 GiB
   free internal storage are required, plus space for any missing Termux
   components. Optional libraries need additional space.
3. If asked, choose **Download & Install Termux**. The Companion checks the
   APK's pinned size, SHA-256, package and signing certificate. Choose
   **Install verified Termux** when ready. If Android asks, allow OFFGRID to
   install unknown apps and return to the Companion. Android asks for final
   installation approval. Open Termux, wait for initialization and return
   using recent apps. The guide checks the connection on return.
   Android may show “Unsafe app blocked.” Expand the warning and select
   **Install anyway** only for the verified official APK if Android offers
   that option. Wording varies. Never continue after verification fails.
   If no override is offered, use the official F-Droid client or contact
   the device administrator. Do not disable Play Protect globally.
4. Choose **Copy setup command**, then **Open Termux**. Paste the command and
   press Enter. Wait for the success message, then return to OFFGRID using
   recent apps. Grant **Run commands in Termux environment** when prompted.
   If needed, open OFFGRID app settings → Permissions → Additional permissions.
   The guide verifies the connection automatically; use **Verify connection**
   to retry. This permission lets trusted apps execute commands as Termux.
5. OFFGRID checks the installed components. If anything required is missing,
   review the summary and choose **Install Required Components** once. Internet
   access may be needed. Keep the Companion open while it downloads, installs
   and checks the components. Compatible components are skipped. No routine
   terminal answers are needed.
6. Choose **Select local installer** for an approved signed v1.0.2 copy, or
   download the official installer when available. Android's file picker
   returns to OFFGRID automatically. A missing reviewed GitHub release or
   network failure does not prevent selecting a verified local copy.
   The guide checks the pinned size, SHA-256 and signed manifest.
7. Review and choose **Install and start**. Keep the Companion open until
   health verification finishes. Open the Command Center, then use Easy Setup
   for optional services and content.

## If setup stops

Use **Check Required Components** to refresh the actual device state. If the
repository is unavailable, check the connection and retry. If another package
operation is active, wait for it to finish. The guide refuses to replace an
incompatible Node installation, upgrade installed packages or overwrite an
existing OFFGRID installation. Review such a conflict before making changes in
Termux. Do not blindly answer package-manager prompts.

If preparation failed before the managed installer started, the guide can be
retried after checking the connection and file. If installation may have
started, check the launcher and Termux before taking further action. Setup
will not automatically overwrite or retry a partial installation. Use the
supported recovery instructions for the identified installation.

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

The v1.0.2 server installer and Companion 1.0.5 are unpublished candidates.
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

## Technical details for support

The required C++ component is Termux's `libc++` package, which provides
`libc++_shared.so`. The signed Android SQLite native module references this
runtime. It is a shared library, not a compiler. The adapter skips it when the
package and library are present. Termux normally provides it as an essential
package. The installer also loads SQLite and runs the Android esbuild binary
before completing. The Node runtime must report Android ARM64, Node 24 and
module ABI 137.

The fixed Termux adapter uses APT's download-only and no-download installation
steps, checks the proposed plan for removals, downgrades and unrelated changes,
and preserves existing package configuration with `--force-confold`. It does
not run a full package upgrade. An interrupted package operation or an
unverifiable existing package requires review. No arbitrary commands are
accepted. See the [Termux RUN_COMMAND documentation](https://github.com/termux/termux-app/wiki/RUN_COMMAND-Intent)
for the permission boundary and [Termux libc++ package](https://github.com/termux/termux-packages/tree/master/packages/libc%2B%2B)
for the runtime definition.

The Termux download is pinned to the reviewed F-Droid 0.118.3 build. The
informational F-Droid API can identify the suggested release, but cannot
authorize new versions or download locations. The APK must match the pinned
SHA-256 and F-Droid signing certificate even when metadata is unavailable.
Paused downloads can resume. Cancelled Android installations can be retried
without downloading the verified APK again.

### Sharing a LAN connection

On a trusted Wi-Fi network, enable LAN access in OFFGRID Settings → Access
and apply the restart when prompted. The connection section on that page and
Companion → Connect show a QR code and address when a LAN listener is active.
Use Copy Address or Share Address, or scan the QR on another device connected
to the same network. Sign in normally if prompted. A local listener check does
not guarantee that the other device can reach the server. If access fails,
check the network and the saved LAN setting. Local-only access does not
provide a shareable LAN address.
