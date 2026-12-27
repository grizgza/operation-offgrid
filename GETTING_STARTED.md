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

**Download status:** The v1.0.0 fresh-install bundle is prepared as a draft
release. It becomes available on the [Releases page](https://github.com/grizgza/operation-offgrid/releases)
only after publication. Do not use GitHub's automatic “Source code” downloads
or a managed-upgrade archive for a fresh installation.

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

## 3. Download the release

On the [Releases page](https://github.com/grizgza/operation-offgrid/releases),
open **Operation OFFGRID v1.0.0** when it is published. Download
`offgrid-v1.0.0-android-arm64.tar.gz` into Android's Downloads folder.
The release notes show its SHA-256 checksum. The bundle contains its signed
manifest and installer. Do not download the automatic source archives.

The installer requires Android ARM64 Termux with Node 24 / module ABI 137.
On a new Termux installation, install the compatible Node package before
running setup. For example, `pkg install nodejs-lts` installs the version
currently offered by your Termux repository. Check it with
`node -p 'process.version + " ABI " + process.versions.modules'`.
Install `diffutils` with `pkg install diffutils` for the management command.
If it does not report Node 24 and ABI 137, stop and consult
[Troubleshooting](TROUBLESHOOTING.md). Setup will not replace an existing Node.

## 4. Run setup

After granting storage access, paste this into Termux:

```sh
cd ~/storage/downloads && echo 'b1781639924f0b13034edcdd1fd96a7307b3ef3062c56606c95e335a26da3670  offgrid-v1.0.0-android-arm64.tar.gz' | sha256sum -c - && tar -xzf offgrid-v1.0.0-android-arm64.tar.gz && bash offgrid-v1.0.0-android-arm64/install.sh
```

The checksum must match before extraction. Setup also verifies the signed
manifest and the files inside the bundle. Review any missing Termux
prerequisites before accepting their installation. These may need internet
access. Setup will not overwrite an existing runtime. Accept the private
storage option unless you understand shared storage discovery, review the
destination and ports, then confirm installation.

## 5. Open OFFGRID

Look for **Installation complete** and **Local address**. Open the printed
address in Chrome on the same device. It is usually
[http://127.0.0.1:8080/](http://127.0.0.1:8080/). If that port was busy, use the
address printed by setup instead.

Open **Easy Setup** in OFFGRID. Choose the services and content you want,
review sizes and destinations, and confirm downloads individually. Some
services need their own installation in Settings. See the [User Guide](USER_GUIDE.md).

## 6. Start again after a restart

If setup installed the `offgrid` command, use

```sh
offgrid start
offgrid status
offgrid stop
```

Use `offgrid restart` to restart the same installation. If setup preserved an
existing `offgrid` command, manage the new installation directly instead.
For the default destination, use

```sh
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh start
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh status
bash ~/offgrid-prebuilt/supervisor/nomad_termux.sh stop
```

Replace the path if you chose another destination. Android may stop background
apps. Open Termux again if OFFGRID is unavailable. See
[Troubleshooting](TROUBLESHOOTING.md) for more help.

## 7. Optional local network access

On a trusted Wi-Fi network, open **Settings → Access** and review the
authentication settings before enabling LAN access. Use the address shown
for the phone's current Wi-Fi connection from another device on that network.
Passwords and other traffic on plain HTTP are not encrypted in transit. Keep
OFFGRID private if you cannot trust the network. Turn LAN access off when
you no longer need it.
