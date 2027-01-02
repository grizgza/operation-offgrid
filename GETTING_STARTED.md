# Getting started with Operation OFFGRID

The [latest OFFGRID release](https://github.com/grizgza/operation-offgrid/releases/latest)
contains Server 1.0.10 and the signed Companion 1.0.16 APK. The
[separate Companion release](https://github.com/grizgza/operation-offgrid/releases/tag/companion-v1.0.16)
is also available for Companion updates.

## Before you begin

Use an ARM64 Android phone or tablet, a modern browser and official Termux. The reference device was a Moto G Power (2026). Setup checks the device, Node 24 / ABI 137 and available storage. Allow at least 3 GiB for setup plus space for optional content. Initial downloads and package installation need internet access.

## 1. Download [offgrid-companion-v1.0.16.apk](https://github.com/grizgza/operation-offgrid/releases/download/v1.0.10/offgrid-companion-v1.0.16.apk) from the latest release. Compare its SHA-256 with the release checksum inventory. Follow Android's prompt to allow installation from your chosen source and turn that permission off afterward.
2. Open the Companion setup wizard. Install Termux using its trusted F-Droid link or the [official Termux instructions](https://github.com/termux/termux-app#installation). Keep Termux and its add-ons from the same source.
3. Open Termux once and return to the Companion. Follow the wizard's supported permission prompts. Review any package installation and storage requests before accepting.

## 2. Install OFFGRID

On a new installation, follow the wizard's device and storage checks. Download the pinned signed installer when offered, or choose the matching approved installer file from local storage. Keep the published checksum for independent verification. Setup verifies the signed bundle before installation. A fresh installer cannot upgrade an existing installation.

For an offline device, obtain the approved bundle and any required Termux packages in advance. Local installer selection still requires the exact version and signature accepted by the Companion. Stop if the wizard reports a mismatch or missing prerequisites.

## 3. Open the Command Center

Start OFFGRID from the Companion and open the Command Center. The local address normally begins with `http://127.0.0.1:`. Use the address shown for your installation.

For another device, review **Settings → Access** and enable LAN access only on a trusted network. Use authentication and the displayed LAN address or QR code. Plain HTTP does not encrypt traffic.

## 4. Configure storage and content

In **Settings → Storage**, authorize accessible folders and assign content categories. Android may require separate Termux file access. Companion folder authorization alone does not grant Termux filesystem access. Reconnect a missing card before using its files. Use Easy Setup or individual service settings to review and download optional content.

## 5. Update and protect your installation

Use the Companion's official release check for eligible managed updates. Check the source version and review the update before activating it. Preserve backups and avoid fresh installation over an existing runtime. See [User Guide](USER_GUIDE.md) for encrypted backups and recovery inspection. Unsupported legacy versions require separate compatibility review.

For help, see [Troubleshooting](TROUBLESHOOTING.md) and [FAQ](FAQ.md).

## Supported update paths

The 1.0.10 release provides separate signed managed updates for enrolled
Server 1.0.7, 1.0.8 and 1.0.9 at their qualified revisions. The Companion
selects the matching source package and the server verifies it before
activation. Older or unrecognized installations need a separately qualified
path. Companion 1.0.15 remains pinned to the 1.0.7 fresh installer; update to
1.0.16 for fresh 1.0.10 installation. Never use a fresh installer to upgrade
an existing installation.

## EmulatorJS setup

In **Settings → Retro Gaming**, check the archive extractor before installing
EmulatorJS. If prompted, review and approve the targeted Termux package plan.
Setup verifies the extractor before continuing. If the repository is offline
or the plan conflicts with installed packages, resolve the reported issue and
retry. Offline setup needs a working extractor or trusted packages obtained
in advance.
