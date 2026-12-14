# Getting Started with Operation OFFGRID

Operation OFFGRID runs as a native Termux application on Android and presents its Command Center in a browser. Follow the repository's [installation guide](/CORE_INSTALLATION.md) to install or update the native core. Do not change the existing `NOMAD_HOME`, `NOMAD_ENV_FILE` or storage values when upgrading an existing installation; these names remain for compatibility.

## 1. Open the Command Center

On the phone, open `http://127.0.0.1:8080`. The default server listener is loopback. Enable LAN access only from **Settings → Access** when you need another device on the same network. Set a password before using an untrusted network.

## 2. Choose storage

Open **Settings → Storage** to assign content categories to internal storage, Android shared storage, or a removable volume that Termux can access. Changing an assignment does not move files. Android may require the supported Termux storage permission flow before shared directories are available. Never assume a disconnected SD card's files have moved to internal storage.

## 3. Install optional applications and content

Use **Settings → Apps** to manage supported applications. Download language packs, AI models, map data or ZIM archives only when you need them. These downloads require a network connection and sufficient configured storage. Installed local assets can then be used offline.

## 4. Use installed services

The dashboard card opens each service. Examples include browsing installed Kiwix archives, opening configured maps, local translation with installed packs, and reading configured PDF/EPUB documents. If a card reports missing content or an unavailable storage location, review that service's Settings page and storage assignment.

## 5. Stop and check the native application

From the source checkout in Termux:

```sh
bash install/termux_core.sh status
bash install/termux_core.sh diagnostics
bash install/termux_core.sh stop
bash install/termux_core.sh start
```

Keep the same Termux profile and environment for lifecycle commands. See [Core Installation](../CORE_INSTALLATION.md), [Security](../SECURITY.md), and [Project Status](../PROJECT_STATUS.md) for technical details and verification limits.
