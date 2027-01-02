# Getting started with Operation OFFGRID

This guide describes the Android workflow. The published release is Server 1.0.7. Companion 1.0.16 and Server 1.0.9 are candidates pending publication approval. See the [release page](https://github.com/grizgza/operation-offgrid/releases) for available approved downloads.

## Before you begin

Use an ARM64 Android phone or tablet, a modern browser and official Termux. The reference device was a Moto G Power (2026). Setup checks the device, Node 24 / ABI 137 and available storage. Allow at least 3 GiB for setup plus space for optional content. Initial downloads and package installation need internet access.

## 1. Install the Companion and Termux

1. Once an approved release is available, download its signed Companion APK from the release page. Compare its SHA-256 with the published value. Follow Android's prompt to allow installation from your chosen source and turn that permission off afterward.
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

Companion 1.0.15 accepts the exact signed 1.0.7 fresh installer. The 1.0.7 managed update accepts enrolled 1.0.6 revision `5085b6178b0b`. Earlier versions require separately qualified intermediate updates.

For the proposed 1.0.9 release, Companion 1.0.16 verifies signed compatibility
metadata for fresh installation. Companion 1.0.15 remains pinned to fresh
1.0.7. Enrolled 1.0.7 and 1.0.8 installations each require their own signed
1.0.9 managed update. Never use fresh setup over an existing installation.

## EmulatorJS setup

In **Settings → Retro Gaming**, check the archive extractor before installing
EmulatorJS. If prompted, review and approve the targeted Termux package plan.
Setup verifies the extractor before continuing. If the repository is offline
or the plan conflicts with installed packages, resolve the reported issue and
retry. Offline setup needs a working extractor or trusted packages obtained
in advance.
