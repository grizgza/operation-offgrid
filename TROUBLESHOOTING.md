# Troubleshooting OFFGRID

## Setup cannot find the files

Put the approved archive and its matching `.sha256` file beside the installer
in Downloads. In Termux, run `termux-setup-storage` and allow the Android
permission. Check the exact filenames in [Getting Started](GETTING_STARTED.md).
A GitHub “Source code” archive is not an Android installation package.

## Not enough storage

Check Android's storage screen and the installer's estimate. The core needs
at least 2 GiB free for the documented installer, and optional downloads need
additional space. Do not delete app data or recovery copies to force an
installation. Stop and review storage before continuing.

## Setup reports an incompatible device or tool

The prebuilt package requires 64-bit ARM Android and a compatible Termux
Node 24 runtime. Use the official Termux distribution. The installer can offer
to install missing tools after you review the list. It will not replace an
incompatible installed tool. Check the release's requirements before changing
Termux packages.

## Checksum does not match

Stop. Download the archive and matching checksum again from the same approved
release. Do not bypass the check or use files from different releases.

## OFFGRID does not open

1. Open Termux and run the start command for your installed location from
   [Getting Started](GETTING_STARTED.md).
2. Open the exact local address printed by setup. On the same device this
   normally begins with `http://127.0.0.1:`.
3. Run the guide's status command. Review the installation's private
   `logs/install.log` if setup failed. Do not post passwords or keys.
4. Android may stop background apps. Reopen Termux and check status. If
   problems persist, preserve the runtime and its logs before asking for help.

## A microSD folder is missing

Reconnect the original card, check Android and Termux permissions, and review
**Settings → Storage**. Keep the saved assignment until the original volume
is available. OFFGRID does not automatically move files to another volume.

## A workspace is unavailable

Open its Settings page to check the service and its required content.
**Easy Setup** selections alone do not install every optional engine.
Check **Service Logs & Metrics** for status and recent errors. Downloads may
require internet access and enough space to unpack the service.

## Another device cannot connect

Check **Settings → Access** and use the phone's current Wi-Fi address from a
device on the same trusted network. Some guest networks block communication
between devices. Try the local address on the phone first. Do not disable
authentication or expose private service ports to work around a network issue.

## Getting help safely

Record the visible error and whether local access works. Remove passwords,
session cookies, private keys, backup contents and personal file paths before
sharing logs. See [Security](SECURITY.md) for reporting security issues.
