<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="admin/public/branding/operation-offgrid-dark-transparent.png">
    <img src="admin/public/branding/operation-offgrid-light-transparent.png" alt="Operation OFFGRID — Digital Basecamp" width="720">
  </picture>
  <h1>Operation OFFGRID — Digital Basecamp</h1>
  <p><strong>Your digital world. Without the internet.</strong></p>
</div>

Turn a compatible Android phone or tablet into a portable digital basecamp.
Keep useful knowledge, maps, tools and entertainment close at hand for
emergency preparedness, camping, remote travel, education and everyday use.
Open OFFGRID in your browser to explore your locally installed tools.

[Download Latest Release](https://github.com/grizgza/operation-offgrid/releases/latest) ·
[Installation Guide](GETTING_STARTED.md) · [User Guide](USER_GUIDE.md)

## Android setup

Start with the [Getting Started guide](GETTING_STARTED.md) for Companion, Termux, storage and installation requirements. See the [User Guide](USER_GUIDE.md) for daily use and backups. Release availability and supported upgrade paths are documented on the release page.

## A look inside

![Operation OFFGRID Command Center in dark theme](docs/assets/screenshots/command-center-dark.webp)

Explore more views · [Command Center — light](docs/assets/screenshots/command-center-light.webp) ·
[Command Center — mobile](docs/assets/screenshots/command-center-mobile.webp) ·
[Offline Maps](docs/assets/screenshots/offline-maps.webp) ·
[AI Assistant](docs/assets/screenshots/ai-assistant.webp) ·
[Offline Knowledge Library](docs/assets/screenshots/information-library.webp) ·
[Retro Gaming](docs/assets/screenshots/retro-gaming.webp) ·
[Education](docs/assets/screenshots/education.webp) ·
[File Sharing](docs/assets/screenshots/file-sharing.webp)

**New to OFFGRID?** Start with the [step-by-step getting started guide](GETTING_STARTED.md).
It explains what to install, how to open OFFGRID and how to start it again.
For a new Android installation, open the [latest OFFGRID release](https://github.com/grizgza/operation-offgrid/releases/latest)
and download the **Android Companion APK**. Follow its guided setup to
install Termux and the signed OFFGRID server. The release also contains the
fresh server installer for offline setup and the compatible managed update.

## What can you do?

| Workspace | What it helps with |
| --- | --- |
| AI Assistant | Chat with a local model and keep conversations on the device. |
| Offline Maps | Explore map regions you have saved in advance. |
| Information Library | Search locally installed reference libraries. |
| Education | Browse lessons, videos and exercises in Kolibri. |
| Books & Documents | Read your EPUB and PDF files. |
| Notes | Keep and organize notes locally. |
| File Manager & File Sharing | Browse authorized folders and share files with trusted devices. |
| Offline Translator | Translate with installed language packs. |
| Retro Gaming | Browse and play supported games using your own ROMs. |
| CyberChef & Data Tools | Inspect and transform data locally. |
| Command Center | Open your workspaces and check a configured Plex server's reachability. |
| Settings | Set up services, manage storage, inspect logs and create encrypted application backups. |

## What you need

- A 64-bit ARM Android device with Termux. The verified device was a Moto G Power (2026).
- At least 2 GiB of free internal space for the core installation, plus room
  for Termux prerequisites, optional tools and your chosen content.
- Chrome or another modern browser. Internet access may be needed to install
  prerequisites and download content the first time.

No root or Docker is required. Device support depends on Android, storage
permissions and the available Termux packages.

## Get started

1. Read [Getting Started](GETTING_STARTED.md) for the download and installation steps.
2. After installation, open the local address printed by the installer in Chrome.
3. Use **Easy Setup** to choose services and content, then review each download.

For daily use, see the [User Guide](USER_GUIDE.md). If something goes wrong,
read [Troubleshooting](TROUBLESHOOTING.md) or the [FAQ](FAQ.md).

## Offline use and privacy

Installed local tools work without internet when their required content and
engines are present. New downloads, updates and optional remote providers need
a connection. Your files and application state remain on the device unless
you choose to share or send them elsewhere.

OFFGRID starts on the device itself. LAN access is optional. Use a trusted
network and enable authentication before sharing access. Local HTTP traffic
is not encrypted on the network. Back up application state and protect your
external libraries separately.

## Release status

The [Server 1.0.10 release](https://github.com/grizgza/operation-offgrid/releases/tag/v1.0.10)
includes the signed server installer, source-specific managed updates and the
[Companion 1.0.16 APK](https://github.com/grizgza/operation-offgrid/releases/download/v1.0.10/offgrid-companion-v1.0.16.apk).
Start with the Companion for a new installation. The
[separate Companion release](https://github.com/grizgza/operation-offgrid/releases/tag/companion-v1.0.16)
remains available for Companion updates. Existing installations should use the
matching managed update described in [Getting Started](GETTING_STARTED.md).
See the [changelog](CHANGELOG.md) and [release notes](docs/releases/OFFGRID_V1_0_10_RELEASE_NOTES.md).

## Technical information

[Advanced installation and operations](docs/ANDROID_INSTALLATION_GUIDE.md) ·
[Backup and recovery](docs/OFFGRID_DISASTER_RECOVERY_GUIDE.md) ·
[Security](SECURITY.md) · [Project status](PROJECT_STATUS.md) ·
[Development guide](CONTRIBUTING.md)

## Credits and license

Operation OFFGRID is an independent adaptation of
[Project N.O.M.A.D.](https://github.com/Crosstalk-Solutions/project-nomad),
originally authored and maintained by Crosstalk Solutions LLC. OFFGRID is not
an official upstream release and is not affiliated with, sponsored or endorsed
by its maintainers. Compatibility names are retained where existing
installations depend on them.

The project retains its [Apache License 2.0](LICENSE), copyright notices and
third-party licensing information. Services and content have their own terms.
