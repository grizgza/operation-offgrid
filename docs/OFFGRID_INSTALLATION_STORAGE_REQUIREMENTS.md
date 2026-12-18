# OFFGRID Installation and Storage Requirements

This page separates the fresh OFFGRID application from Termux prerequisites,
optional service engines and user-selected content. Sizes use binary units
(MiB = 1,048,576 bytes; GiB = 1,024 MiB). Source measurements and their dates
are recorded in the [6A.4 footprint report](MILESTONE_6A4_FINAL_INSTALLATION_FOOTPRINT.md).

## Fresh core installation

The current Android ARM64 archive was built from application revision
`85f4c82d27f029b8990f8556a549f9def9fd72f2` on the Moto in Termux. It is
150,437,578 bytes (143.5 MiB) compressed, with SHA-256
`c986c740156ae0000ac7a0a34443862c3de0bfe2703704baf1a781633b104eaa`. Its
regular-file payload is 528.7 MiB logical and occupies 710.5 MiB allocated
when extracted on the Moto. A complete earlier isolated runtime measured
714.7 MiB allocated including its small configuration, database, logs, Redis
and supervisor state. The new archive was independently validated but not
installed again; 714.7 MiB is a prior runtime observation, not a measured
installation of this exact archive.

The installer estimates temporary peak space using the archive, two
block-rounded payload copies and a 32 MiB margin. For this archive, its
preflight estimate is about 1,563 MiB. Keep **at least 2 GiB free on internal
storage** before starting a fresh installation. The installer performs a live
check and may require more if the archive or destination differs. This is
application installation headroom, not an estimate for optional content.

The archive excludes application databases and configuration, existing
Termux files, backups, model weights, ZIMs, maps, language packs, ROMs,
educational content and personal files. Do not add the Termux application or
the entire shared Termux `$PREFIX` to the archive size. Package-manager
dependencies can share files and should not be summed from individual package
metadata.

## Required platform and packages

Verified target: official Termux 0.118.3 on Moto G Power (2026), Android 16,
ARM64; Termux Node 24.23.0 with module ABI 137. The installer checks for
compatible Node, Redis, Python, `curl`, `tar`, `sha256sum`, `flock`, and the
filesystem utilities it uses. Missing packages are listed for confirmation;
the installer does not run a broad package upgrade or replace an incompatible
existing Node runtime.

Termux `Installed-Size` observations on this device were Node 46.9 MiB, Redis
4.2 MiB, Python 25.9 MiB, coreutils 2.8 MiB, curl 0.4 MiB, and tar 1.2 MiB.
`util-linux` supplies `flock`; findutils and gawk are needed only if their
commands are absent. These are package metadata, not a sum of marginal disk
usage. Transitive libraries and the Termux app are not included in these
figures.

The package builder additionally needs Node headers, Clang, Make, Python,
`pkg-config` and native Termux tooling. Clang (182.4 MiB Installed-Size) and
Make (0.9 MiB) are build-only in the normal prebuilt install. They need not be
installed for a user who installs an already prepared archive.

## Optional engines and libraries

| Optional component | Available measured value | Counted separately from |
|---|---:|---|
| Kiwix tools | Shared Termux binary/libraries; exclusive size unavailable | ZIM archives |
| CyberChef 11.7.0 | About 80.0 MiB isolated install | Core web UI and ZIMs |
| EmulatorJS | 296.4 MiB in production `data/emulatorjs`; engine/core/artwork split unavailable | ROMs and save data |
| Translation | About 5.1 MiB source worker assets; native engine exclusive size unavailable | Language-direction packs |
| llama.cpp 1.2.0/KleidiAI | About 12.6 MiB managed server binary; shared libraries unallocated | GGUF weights |
| Kolibri | About 0.807 GiB production tree including three venvs; exact active split unknown | Database (38.4 MiB reported within runtime/data) and educational channel content |
| Copyparty | About 1.16 MiB SFX binary | Shared Python and user files |
| Books/PDF/EPUB readers | Reader front end bundled in OFFGRID build | EPUB and PDF files |
| Maps/MapLibre | MapLibre client bundled in OFFGRID build | PMTiles archives |

These are prior installed-path observations, not guaranteed download sizes for
a newly installed device. Shared native dependencies are intentionally not
attributed more than once. Some optional packages, especially native Kiwix
extraction and fresh Kolibri provisioning, remain conditional or unverified.

## User-selected content

| Content | Observed size or planning rule |
|---|---|
| ZIM/reference archives | Five small verified sample archives totaled 21,585,239 bytes (20.6 MiB); their catalog estimate was 22.0 MiB. Large encyclopedia archives can be much larger; choose individual catalog items. |
| PMTiles maps | Catalog items range from hundreds of MiB to GiB. No universal minimum or typical total is claimed; use the selected map's catalog size. |
| Translation packs | Six English/Spanish/French/German directions were previously verified; aggregate installed/download sizes are unavailable. Check each pack before selection. |
| GGUF AI models | Existing model directory was 2.152 GiB aggregate. Per-model sizes vary; no model is included in the core package. |
| Kolibri education content | Not measured. Channel size and installation/cache expansion vary; select within Kolibri and preserve its configured storage destination. |
| EPUB/PDF books | Historical Books collection aggregate: 2.430 GiB. Owner confirmed populated Books content is on internal shared storage; no file inventory was repeated here. |
| ROM library | Historical removable-SD ROM aggregate: 0.813 GiB. ROMs are user-supplied and not included. |
| Music | Historical SD collection: 405.003 GiB. This is user content, not an OFFGRID requirement or recommended minimum. |
| Video and miscellaneous documents | No separate reliable aggregate. The mixed internal Download folder measured 1.504 GiB and cannot be treated as a video/document-only estimate. |

For a selected download, retain additional space above its catalog size: some
catalogs omit metadata, round estimates, or need temporary extraction space.
Easy Setup sums known selected item sizes and reports missing sizes, but does
not claim to include engine installs or every extraction temporary.

## Easy Setup profiles

Profiles select capabilities only. They do not change the core archive or
automatically install engines/download content:

| Profile | Core package | Automatic content | Example |
|---|---|---:|---|
| Core | 143.5 MiB compressed; 710.5 MiB allocated package | 0 B | Maps, File Manager, Books, Notes capabilities |
| Essential | Same | 0 B | One previously reviewed five-ZIM selection: 20.6 MiB actual, 22.0 MiB catalog estimate |
| Digital Basecamp | Same | 0 B | Adds capability choices for Information, Education, AI, Translation, Data Tools and Retro; each engine/content remains separate |
| Expedition | Same | 0 B | Broad capability guidance; items are still selected individually |
| Custom | Same | 0 B | Starts with no capabilities selected |

Thus no single “typical Essential/Basecamp/Expedition” storage total is
defensible. For these profiles the actual download estimate is the sum of
chosen catalog items plus separately provisioned engine sizes, where known.
Expedition does not silently download more than another profile.

## Path and data protection

The recommended installer mode creates a private isolated runtime and does
not automatically discover shared internal storage or microSD. Shared Termux
HOME and content locations require explicit choices. A saved but unavailable
storage assignment is preserved rather than redirected. The prebuilt
installer refuses to overwrite an existing target; this archive is a
fresh-install prototype, **not** an upgrade path. Migration of an existing
installation and its persistent data belongs to Milestone 6B.
