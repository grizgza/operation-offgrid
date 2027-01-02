# Troubleshooting OFFGRID

## Setup cannot find or verify the installer

Use the Companion wizard and the exact approved signed installer for its pinned version. GitHub source archives and managed updates cannot be used for fresh setup. If a download is unavailable, check connectivity and the release page. Stop on a checksum or signature error.

## Not enough storage or incompatible tools

Review the wizard's storage and architecture checks. The Android bundle requires ARM64 and Node 24 / ABI 137 in Termux. Optional content needs additional space. Do not delete app data or recovery copies to force setup.

## OFFGRID does not open

Open Termux once, return to the Companion and refresh status. If stopped, use Start OFFGRID. Open the local address shown by the Companion. Preserve diagnostic evidence if status remains unknown. Do not reinstall over an existing installation.

## A microSD folder is missing

Reconnect the original card, check Android and Termux permissions separately, and review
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

## Stop reports an unverified state

Select **Refresh status** in the Companion and check the displayed state before
issuing another command. If it shows Stopped, use Start when needed. If the
state remains uncertain, preserve sanitized diagnostics and seek support.
An intermittent verification message has been observed even after shutdown.
Its cause remains unconfirmed.

## Retro Games setup requires a 7z extractor

Retro Games requires the optional EmulatorJS runtime and Termux libarchive
(bsdtar) for its verified installation. Follow the supported setup instructions
and review any package installation prompts. Existing ROMs stay in their
assigned storage locations.
