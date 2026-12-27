# Getting started with Operation OFFGRID

This guide is for a **new** Android installation. If OFFGRID is already
installed, keep your data and use the [upgrade guidance](docs/OFFGRID_FINAL_RELEASE_GUIDE.md).
A fresh installer cannot upgrade an existing installation.

## Before you begin

You need a 64-bit ARM Android phone or tablet, Termux, and a modern browser.
The reference device was a Moto G Power (2026). Allow at least 2 GiB free on
internal storage for the core installer, plus space for Termux and any
optional services and content. More space may be required by the live check.
Do not install on a device that reports an incompatible architecture or Node
version.

**Public download status:** A current, verified fresh-install bundle has not
yet been published. The [Releases page](https://github.com/grizgza/operation-offgrid/releases)
is the intended download location. If it does not contain the files described
below, wait for an approved release. GitHub's automatic “Source code” downloads
and managed-upgrade archives are not fresh installers.

## 1. Install Termux

1. Open the [official Termux installation instructions](https://github.com/termux/termux-app#installation).
2. Choose a supported official distribution, such as F-Droid or the official
   GitHub release linked there. Follow Android's prompts. Use the same source
   for Termux and any Termux add-ons.
3. Open Termux. A text screen with a command prompt is normal. Type commands
   there and tap Enter on the keyboard. Do not type the prompt symbol.

## 2. Allow access to your downloads

In Termux, enter

```sh
termux-setup-storage
```

Accept Android's storage permission prompt. This lets Termux read the
Downloads folder. OFFGRID's recommended private installation does not
automatically share your other folders.

## 3. Download the approved files

When a verified fresh-install release is available, download its Android
ARM64 archive, matching `.sha256` file and `install_offgrid_termux.sh` into
Android's **Downloads** folder. Keep the checksum beside the archive and
compare the checksum with the one on the release page. Only use files from
the same official release. The example below assumes the archive is named
`offgrid-android-arm64.tar.gz`. Use the actual published filename if different.

## 4. Run setup

In the Termux app, enter

```sh
bash ~/storage/downloads/install_offgrid_termux.sh ~/storage/downloads/offgrid-android-arm64.tar.gz
```

Setup checks the device and the archive. If it lists missing Termux tools,
review the list before answering `y`. Installing them may need internet access.
If it reports an incompatible existing tool, stop and review
[Troubleshooting](TROUBLESHOOTING.md). Setup will not replace it automatically.

Accept the suggested private destination by pressing Enter. Choose `I` for
private storage when asked. Review the destination, local address and storage
estimate, then answer `y` to start. Setup shows progress as it prepares the
application. Do not close Termux while it runs.

## 5. Open OFFGRID

Look for **Installation complete** and **Local address**. Open the printed
address in Chrome on the same device. It is usually
[http://127.0.0.1:8080/](http://127.0.0.1:8080/). If that port was busy, use the
address printed by setup instead.

Open **Easy Setup** in OFFGRID. Choose the services and content you want,
review sizes and destinations, and confirm downloads individually. Some
services need their own installation in Settings. See the [User Guide](USER_GUIDE.md).

## 6. Start again after a restart

Open Termux and run the command for your installation. With the default
destination and the usual local port, use

```sh
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh start
```

Then open the address printed during setup. If you chose another destination,
replace `~/offgrid-prebuilt` with that path. To check or stop this installation,

```sh
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh status
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh stop
```

Android may stop background apps. Open Termux again if OFFGRID is unavailable.
See [Troubleshooting](TROUBLESHOOTING.md) for more help.

## 7. Optional local network access

On a trusted Wi-Fi network, open **Settings → Access** and review the
authentication settings before enabling LAN access. Use the address shown
for the phone's current Wi-Fi connection from another device on that network.
Passwords and other traffic on plain HTTP are not encrypted in transit. Keep
OFFGRID private if you cannot trust the network. Turn LAN access off when
you no longer need it.
