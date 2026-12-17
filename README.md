<div align="center">
  <img src="admin/public/branding/operation-offgrid-light-transparent.png" alt="Operation OFFGRID — Digital Basecamp" width="820" />

  <h1>Operation OFFGRID</h1>
  <p><strong>Digital Basecamp · Always Operational.</strong></p>
</div>

Operation OFFGRID is a self-hosted, offline-first digital basecamp that brings essential information, tools, communication-ready infrastructure and entertainment together in one locally accessible platform.

Designed for native Android and Termux operation, it provides access to installed knowledge libraries, offline maps, local AI, file sharing, retro gaming, translation, books, documents and notes. Supported installed features can work without an active internet connection. Operation OFFGRID is an independent project derived from Project N.O.M.A.D.; it is not an official release and is not endorsed by the original maintainers.

## Capabilities

| Service | What it provides |
| --- | --- |
| Information Library | Browse and search installed ZIM archives with Kiwix. Archives must be supplied or downloaded first. |
| Offline Maps | Local MapLibre maps from configured PMTiles and legacy map data. |
| AI Assistant | Local inference through the installed llama.cpp runtime and downloaded models. A separately configured remote-compatible provider, if used, sends requests to that provider. |
| File Sharing | Local network file management through Copyparty, mediated by the application gateway and access policy. |
| Retro Gaming | Browser-based EmulatorJS player for user-provided ROMs, including configured internal and removable storage. |
| Offline Translator | Client-side Bergamot translation for installed language packs. |
| Books & Documents | Browse configured document locations; PDF.js reads PDFs and Foliate renders EPUBs. |
| Notes | Local notes in the application database. |
| CyberChef | Locally served data transformation tools. |
| Service cards | Reorder built-in integrations and add shortcuts, including Plex. |

These integrations are managed by the application, but some require installation, content, models, language packs, Android storage permission, or compatible hardware. Initial setup, updates and content/model downloads require network access. Changing a storage assignment does not move existing files. Optional LAN access is controlled in Settings; the default listener is loopback. LAN access and passwordless LAN access are separate choices.

## Platform and architecture

The native deployment runs in Termux on Android ARM64 without root, Docker or proot. The browser-based Command Center is also usable on desktop browsers over localhost or an explicitly enabled local network. The Moto G Power has been used for physical compatibility verification; a clean install and production release are not claimed as fully qualified. See [project status](PROJECT_STATUS.md) for completed and pending milestones.

The web application uses a native service adapter architecture. SQLite stores application metadata; services start only when installed and enabled. Critical application state remains in Termux's private internal storage. User content can use configured internal, Android shared, or removable SD storage where Android permissions allow.

## Install and run

For future production installations, use the verified Android ARM64 prebuilt distribution from [Milestone 6.0A.3](docs/MILESTONE_6_0A3_ANDROID_PRODUCTION_DISTRIBUTION.md) with the integrated installer in `install/install_prebuilt_termux.sh`. It creates a dedicated release-managed runtime and does not overwrite an existing installation. The source-based flow below remains available for development and recovery:

```sh
bash install/termux_core.sh install
bash install/termux_core.sh start
```

Open <http://127.0.0.1:8080>. Configure a password and optional LAN access in **Settings → Access**. See the [installation guide](CORE_INSTALLATION.md), [Android testing guide](ANDROID_TESTING.md), **Settings → Storage**, and [security notes](SECURITY.md).

For service state and logs:

```sh
bash install/termux_core.sh status
bash install/termux_core.sh diagnostics
bash install/termux_core.sh stop
```

The existing installation uses compatibility identifiers such as `NOMAD_HOME`, `NOMAD_STORAGE_PATH`, `~/.nomad_env`, the `nomad` data directory, database names and service IDs. They are intentionally retained to preserve upgrades and existing user data; they do not define the public product name.

## Offline use, privacy and security

After required assets and content are installed, local features can operate offline. The application itself does not provide external translation or inference unless a user configures a remote AI provider. Installation and update checks, downloads, optional benchmark sharing, configured upstream subscriptions and connectivity checks can contact external services when explicitly used or enabled. Review each feature's settings before use.

The server binds to loopback by default. Enabling LAN access exposes the configured service to the local network; enabling access without a password requires an explicit confirmation. Plain HTTP does not protect traffic from other parties on the LAN. See [SECURITY.md](SECURITY.md).

## Development status and contribution

This repository is an actively modernized native fork. Feature completion and Android verification are tracked separately in [PROJECT_STATUS.md](PROJECT_STATUS.md) and [MODERNIZATION_PLAN.md](MODERNIZATION_PLAN.md). Contributions should follow [CONTRIBUTING.md](CONTRIBUTING.md); preserve compatibility and upstream notices.

## Project origin and acknowledgments

Operation OFFGRID is derived from [Project N.O.M.A.D.](https://github.com/Crosstalk-Solutions/project-nomad), originally authored and maintained by Crosstalk Solutions LLC. This independent project adapts and extends that software for native Android and Termux operation. It is independently developed and maintained, is not an official Project N.O.M.A.D. release, and is not affiliated with, sponsored or endorsed by the upstream maintainers.

The repository retains the original [Apache License 2.0](LICENSE), copyright notices and third-party license material. Apache 2.0 requires preservation of applicable notices and inclusion of the license; modified files should identify their changes where required by the license. Bundled dependencies and content may have separate terms; see [About & Legal in Settings](admin/inertia/pages/settings/legal.tsx) and shipped license files. Third-party projects include [Kiwix](https://www.kiwix.org/), [Copyparty](https://github.com/9001/copyparty), [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS), [MapLibre](https://maplibre.org/), [Bergamot](https://github.com/browsermt/bergamot-translator), [PDF.js](https://github.com/mozilla/pdf.js), [Foliate](https://github.com/johnfactotum/foliate-js), and [CyberChef](https://github.com/gchq/CyberChef). Their respective licenses and notices govern those components.

The verified active repository is [iSignalOnline/nomad-termux](https://github.com/iSignalOnline/nomad-termux). The package names, code paths and installation identifiers retain upstream compatibility names by design.

## License

This repository is distributed under the [Apache License, Version 2.0](LICENSE), subject to the original notices and applicable third-party licenses.
