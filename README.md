<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="admin/public/branding/operation-offgrid-dark-transparent.png" />
    <img src="admin/public/branding/operation-offgrid-light-transparent.png" alt="Operation OFFGRID — Digital Basecamp" width="820" />
  </picture>
  <h1>Operation OFFGRID</h1>
  <p><strong>Digital Basecamp · Always Operational.</strong></p>
  <p><a href="https://github.com/grizgza/operation-offgrid/releases/tag/v1.0.0">v1.0.0</a> · Android ARM64 · Termux</p>
</div>

Operation OFFGRID is an offline-first digital basecamp for Android. It brings
local knowledge, tools and services together in a browser-based Command Center.
The native Termux deployment requires no root, Docker or proot.

**Release status:** v1.0.0 is tagged and the production migration passed.
The active application is `3a9bd83`, with upgrade tooling `c24d996`.
Operational acceptance remains **conditional**. Physical reboot, background
survival, authenticated session and backup first-use checks, and a complete
independent offline disaster-recovery drill remain outstanding. See the
[release closeout](docs/OFFGRID_RELEASE_CLOSEOUT.md) and
[acceptance matrix](docs/OFFGRID_CONSOLIDATED_ACCEPTANCE_MATRIX.md).

## What is included

| Workspace | Capabilities |
| --- | --- |
| Information Library | Browse and search installed Kiwix ZIM libraries. |
| Offline Maps | View locally installed map tiles with MapLibre. |
| AI Assistant | Chat with local GGUF models through the managed llama.cpp runtime, manage models and conversations, and use embeddings. Optional remote providers send requests to the configured provider. |
| Education | Browse lessons, books, videos and exercises through the managed Kolibri integration. |
| File Manager & File Sharing | Manage authorized local files and share configured roots through Copyparty. |
| Books & Documents | Read EPUB and PDF files from configured storage locations. |
| Notes | Create and organize local notes. |
| Offline Translator | Translate with installed Bergamot language packs. |
| Retro Gaming | Play supported user-supplied ROMs in the browser with EmulatorJS. |
| CyberChef & Data Tools | Work with local data transformation and inspection tools. |
| Command Center | Organize service cards and shortcuts, including Plex, with manual or cached reachability checks. |
| Settings & operations | Easy Setup, storage assignments, access policy, model and service management, Service Logs & Metrics, and encrypted Backup & Recovery. |

Services and content are provisioned separately where required. Availability
depends on installed engines, device capabilities, storage permissions and
user-supplied or downloaded content. Initial provisioning and updates may
require internet access. Installed local features can operate offline.

## Architecture and privacy

The application runs natively in Termux on Android ARM64. The web interface
and managed service adapters use local processes and SQLite for application
state. Critical state stays in private Termux storage; authorized content roots
can point to internal shared storage or removable media. Changing an assignment
does not move files. Private service backends remain local and access is
mediated by OFFGRID.

The server defaults to loopback. LAN access and passwordless LAN access are
separate settings. Plain HTTP does not encrypt traffic on the LAN. Review
[security guidance](SECURITY.md) before exposing the interface. A configured
remote AI provider or explicit downloads and connectivity checks may use the
network.

## Install

For a **new** installation, follow the
[Android installation guide](docs/ANDROID_INSTALLATION_GUIDE.md). Use a matching
Android ARM64 prebuilt archive, checksum sidecar and installer from a trusted
distribution. The guide covers Termux prerequisites, Node 24 / ABI 137,
permissions, storage checks and private runtime paths. The fresh installer
does not overwrite an existing installation. Optional engines and personal
content are separate.

Open the URL printed by the installer, normally
<http://127.0.0.1:8080>. Configure access and storage in Settings. The
[source-based installation guide](CORE_INSTALLATION.md) remains available
for development and recovery.

## Upgrade and operate

For an existing installation, use the verified managed-upgrade procedure in
the [user and operations guide](docs/OFFGRID_FINAL_RELEASE_GUIDE.md). Match the
signed package to the exact source and target, verify production trust and
live runtime identity, and create fresh paired recovery checkpoints before
an owner-authorized maintenance window. The v1.0.0 production upgrade was
`39032f8` → `3a9bd83`. Browser production activation remains disabled.
Never use the fresh installer to replace a live runtime.

Settings → **Service Logs & Metrics** provides native status and recent
diagnostics with manual refresh. Some process metrics are unavailable under
Android restrictions. The supervisor manages service lifecycle and bounded
recovery. See the [operations guide](docs/OFFGRID_FINAL_RELEASE_GUIDE.md) and
[post-reboot guidance](docs/OFFGRID_POST_REBOOT_RECOVERY.md).

## Backup and recovery

**Settings → Backup & Recovery** creates encrypted application-state backups,
inspects and verifies archives, and provides read-only restoration planning.
Keep the passphrase private. Browser restoration is disabled. External
libraries, models, media and other user content need separate protection;
storage assignments are not copies of those files. Keep independent encrypted
copies and follow the [backup CLI guide](docs/OFFGRID_BACKUP_CLI_GUIDE.md) and
[disaster recovery guide](docs/OFFGRID_DISASTER_RECOVERY_GUIDE.md) for
separately authorized recovery.

## Release provenance

The release tag is `v1.0.0`. Application source `3a9bd83`, compiled asset
provenance `a48a287`, tooling `c24d996` and signed upgrade SHA-256 are recorded
in the [release provenance manifest](docs/releases/offgrid-v1.0.0-provenance.json).
The fresh-install archive and signed managed-upgrade envelope are distinct.
See [release notes](docs/releases/OFFGRID_V1_0_0_RELEASE_NOTES.md) for scope
and [project status](PROJECT_STATUS.md) for outstanding acceptance items.

## Project origin and acknowledgments

Operation OFFGRID is independently maintained at
[grizgza/operation-offgrid](https://github.com/grizgza/operation-offgrid).
It derives from [Project N.O.M.A.D.](https://github.com/Crosstalk-Solutions/project-nomad),
originally authored and maintained by Crosstalk Solutions LLC. OFFGRID is not
an official upstream release and is not affiliated with, sponsored or endorsed
by the upstream maintainers. Compatibility identifiers may retain the NOMAD
name to preserve existing installations and data.

The repository retains the original [Apache License 2.0](LICENSE), copyright
notices and third-party license material. Third-party components and content
have their own terms. See [About & Legal](admin/inertia/pages/settings/legal.tsx)
and shipped notices. Components include Kiwix, Kolibri, Copyparty, llama.cpp,
MapLibre, Bergamot, EmulatorJS, PDF.js, Foliate and CyberChef.

## License

Distributed under the [Apache License, Version 2.0](LICENSE), subject to
applicable upstream notices and third-party licenses.
