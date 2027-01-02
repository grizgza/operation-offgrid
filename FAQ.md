# Frequently asked questions

## Does OFFGRID work without internet?

Yes, installed local tools work offline when their required engines and content
are on the device. Initial setup, new downloads, updates and optional remote
providers may need a connection.

## What devices are supported?

The prebuilt installer targets 64-bit ARM Android with official Termux and
compatible packages. The reference device was a Moto G Power (2026).
See [Getting Started](GETTING_STARTED.md) for storage and setup requirements.

## How do I open it again?

Open the Companion, check server status and start OFFGRID if stopped. Open the Command Center from the Companion. Android may stop background apps after a reboot.

## Can I use a microSD card?

Yes, if Android grants access to the folder. Authorize it in **Settings →
Storage** and assign the relevant content. Disconnecting a card does not move
its files elsewhere.

## Is my AI chat private?

Local models run on the device. If you configure a remote provider, requests
sent to it leave the device. Review the selected provider before chatting.

## Can I share OFFGRID with other devices?

Enable LAN access in **Settings → Access** on a trusted network and review
authentication first. Plain HTTP does not encrypt network traffic. See
[Getting Started](GETTING_STARTED.md#3-open-the-command-center).

## Does a backup include my books and media?

Application-state backups do not copy external libraries, models or media.
Keep separate copies of those files and an independent encrypted copy of the
application backup. See the [recovery guide](docs/OFFGRID_DISASTER_RECOVERY_GUIDE.md).

## Where can I find help?

Read [Troubleshooting](TROUBLESHOOTING.md) or the [User Guide](USER_GUIDE.md).
For security reports, follow [Security](SECURITY.md).

## Does a server update replace my data?

Managed updates verify the signed package and enrolled source revision before
activation. Keep a verified backup and review the checkpoint status. Fresh
installation is reserved for new installations.
