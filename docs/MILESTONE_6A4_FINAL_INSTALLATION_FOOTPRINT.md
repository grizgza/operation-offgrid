# Milestone 6A.4 — Final Installation Footprint and Distribution

**Disposition: CONDITIONAL PASS.** The current source checkpoint was packaged
as a reproducible Android ARM64/Termux archive on the Moto and independently
validated on the Mac. The updated archive includes the Easy Setup `IconCpu`
correction, simplified installer, and isolated runtime-storage behavior. This
was a packaging exercise: the new archive was not installed, production was
not restarted, and no existing runtime or content was changed.

## Revisions and artifact

| Item | Result |
|---|---|
| Repository branch / source | `modernize-termux`, `85f4c82d27f029b8990f8556a549f9def9fd72f2` |
| Application version | `0.0.0` |
| Production application | `a35452f499538117374483e21d0d40764a9324a6` (unchanged) |
| Target | Native Android ARM64, Termux/Bionic |
| Device build runtime | Node `v24.23.0`, npm `12.2.3`, module ABI `137` |
| Mac portable-build runtime | Node `v24.24.0`, npm `11.21.3` |
| Android artifact | Local ignored output: `dist/android-arm64/6a4a/offgrid-android-arm64-6a4a-85f4c82.tar.gz` |
| SHA-256 | `c986c740156ae0000ac7a0a34443862c3de0bfe2703704baf1a781633b104eaa` |
| Archive length | 150,437,578 bytes (143.5 MiB) |
| Regular-file payload | 554,397,263 bytes (528.7 MiB) |
| Termux allocated package directory | 727,521 KiB (710.5 MiB) |
| Package files / internal checksums | 58,233 / 58,232 |
| Runtime packages | 954 production packages; 260 development packages excluded in the accepted packaging audit |

The portable payload was rebuilt from the current tracked source checkpoint with
the explicit Homebrew Node 24 toolchain. Its compressed size was 11,172 KiB
(10.9 MiB). The Android packager ran on the physical device, using the
Termux Node headers and Bionic. The archive records the source revision,
platform, architecture, Node ABI, npm version, native-module manifest,
dependency list and internal SHA-256 manifest. It contains no application
database, local environment file, user content, model, ZIM, ROM, map archive,
or backup.

The archive validator streamed the package and checked its one-root safe
layout, member/link paths, private-environment and test-key exclusions,
internal file checksums, Android ARM64 metadata, sidecar checksum, native
module manifest, Android `esbuild`, and ELF architecture. All five native
Node addons and the Android esbuild executable are ELF64 AArch64. The
`better-sqlite3` addon is included for Android ABI 137. The packaged build
comes from `admin/build`, generated from the current source with the `IconCpu`
import present. The packager also completed its in-memory SQLite smoke check.

Focused checks completed for this artifact were the Android archive validator,
the five-case archive safety self-test (5/5), and shell syntax checks for the
portable/Android packagers, friendly installer, prebuilt installer, and Termux
supervisor. The Node 24 TypeScript/production build had passed before creating
the portable payload. No full application regression suite was run. npm's
default script policy reported six optional scripts blocked (`@openzim/libzim`,
`cpu-features`, `msgpackr-extract`, `protobufjs`, `ssh2`, and `tesseract.js`).
This is consistent with the prior 6A.4 compatibility review: core package
validation succeeded, while optional native/libzim-dependent behavior is not
claimed for this archive.

The 6A.4 artifact is retained in the local ignored `dist/` output and was
copied to the Moto's shared Downloads for retrieval. It is not committed to
Git or published as a hosted release. The `.sha256` sidecar is stored beside
it. The prior `6A.4C` package and isolated runtime were not overwritten.

## Core footprint

Binary units are used (MiB = 1,048,576 bytes). Logical payload is the sum of
regular-file lengths in the archive. Termux `du` reports allocated directory
blocks; neither figure should be substituted for the other.

| Component | 6A.4 current package | Measurement |
|---|---:|---|
| Compressed Android archive | 143.5 MiB | Physical archive bytes; checksum above |
| All extracted regular files | 528.7 MiB | Archive manifest stream, logical lengths |
| Production `node_modules` | 494.9 MiB | Logical archive bytes |
| Compiled backend/frontend `build` | 26.2 MiB | Logical archive bytes |
| `build/public` | 7.1 MiB | Logical archive bytes |
| `build/public/assets` | 5.0 MiB | Logical archive bytes |
| Internal `SHA256SUMS` | 6.9 MiB | Logical archive bytes; one digest per packaged file |
| npm lockfile | 0.6 MiB | Logical archive bytes |
| Native installer/supervisor and runtime manifests | under 0.1 MiB | Logical archive bytes, excluding `SHA256SUMS` and npm lockfile listed above |
| Extracted package directory | 710.5 MiB | Allocated blocks on Moto, `du -sk` |
| Initial database/config/runtime state | about 0.5 MiB | Historical 6A.4 isolated runtime: data 305 KiB, config 155 KiB, logs/run/Redis/shared about 70 KiB; not a new install measurement |
| Complete isolated runtime root | 714.7 MiB | Historical `$HOME/offgrid-runtime-6a4c`, includes release; do not add release children again |

The current 6A.4 archive payload is close to the accepted 6A.2 clean-install
baseline of 711.01 MiB allocated and the prior 6A.4 allocated package of
714.13 MiB. The new archive's 710.5 MiB allocated package directory is a
package allocation measure, not a separately installed runtime. The current
package's 528.7 MiB logical payload and 710.5 MiB allocated extraction differ
because many small files consume filesystem allocation blocks. No files are
hard-linked to a production tree; shared Termux `$PREFIX` libraries are
external and are not charged to this archive.

The installer computes its own preflight requirement from archive allocation,
two rounded extraction payloads and a 32 MiB safety margin. Using this
archive's physical archive allocation and member rounding, that is about
1,563 MiB (1.53 GiB). **Allow at least 2 GiB free internal storage** before a
fresh install, then heed the installer's live preflight. This allowance is for
archive + staging + final runtime and safety space. It excludes optional
engines, content, Android/Termux package downloads, and unrelated user data.
For optional downloads, keep additional room for the selected catalog sizes
and unreported extraction overhead.

## Termux prerequisites

The 6A.2 clean install and 6A.4 integration verified official Termux on the
Moto G Power (2026), Android 16, ARM64, Termux 0.118.3, Node 24.23.0 / ABI
137. Current installed-package metadata recorded these sizes; they are
package-specific `Installed-Size` values and must not be added as if every
dependency were independent:

| Termux package | Installed-Size | Role |
|---|---:|---|
| `nodejs-lts` | 48,032 KiB (46.9 MiB) | Required Node 24/npm runtime and headers |
| `redis` | 4,260 KiB (4.2 MiB) | Required managed application queue/cache |
| `python` | 26,508 KiB (25.9 MiB) | Required installer/archive support |
| `coreutils` | 2,860 KiB (2.8 MiB) | Required checksum and filesystem commands |
| `curl` | 428 KiB (0.4 MiB) | Required runtime/installer tool |
| `tar` | 1,268 KiB (1.2 MiB) | Required archive extraction |
| `util-linux` | not separately captured | Provides `flock` |
| `findutils`, `gawk` | not separately captured | Only offered if the corresponding commands are absent |

The Termux application, Android system libraries, and transitive package
dependencies are not included in the OFFGRID size. The package-creation
workflow additionally used Clang 21.1.8, GNU Make 4.4.1, Python 3.14.10 and
Node headers on the Moto. Clang's package metadata was 186,820 KiB (182.4
MiB); Make was 944 KiB (0.9 MiB). These are build-only tools and are not
required by the prebuilt installation path. No Termux `pkg` package was
installed or removed; the Android packager created its isolated production
`node_modules` tree in the temporary package stage.

## Optional engine and content footprint

Values below consolidate earlier device observations. They describe
production/isolated allocated data unless explicitly identified as package
bytes. They are not incremental estimates for every device, and shared
`$PREFIX` libraries are not counted again.

| Capability | Engine/runtime footprint | Content footprint and limits |
|---|---:|---|
| Offline Maps | MapLibre/PMTiles application code is bundled in the core build. | Production `data/maps` was 2.496 GiB in the storage audit. No new PMTiles file was downloaded; smallest catalog examples were hundreds of MiB to GiB. Per-map sizes vary. |
| Kiwix / Information Library | `kiwix-tools` is shared in Termux; its exclusive binary/library size was not isolated. | Production ZIM directory was 316.4 MiB. The 6A.3 isolated sample of five ZIM files totaled 21,585,239 bytes (20.6 MiB actual; catalog estimate 22.0 MiB). No new archives were downloaded. |
| CyberChef | Pinned 11.7.0 tree measured about 80.0 MiB in isolated Termux, including its install-lock database. | No separate content library. The prior transient decompression screen was not reproduced; cause remains unknown. |
| EmulatorJS | Production `data/emulatorjs` was 296.4 MiB; exact engine/core/artwork split was not inventoried. | Existing ROM library was 0.813 GiB on the storage audit. ROMs are user content and not packaged. No ROM test library was provisioned here. |
| Offline Translation | Frontend/worker code is part of OFFGRID; source worker assets were about 5.1 MiB. Shared runtime dependency allocation was not isolated. | Six language-direction packs were previously verified on microSD; aggregate size not measured in this audit. No packs were downloaded here. |
| AI inference | Managed llama.cpp 1.2.0/KleidiAI server binary is about 12.6 MiB; shared native libraries are not separately attributed. | Production GGUF storage was 2.152 GiB aggregate. Individual model sizes vary; no model was downloaded or benchmarked. |
| Kolibri Education Platform | Production Kolibri tree was 0.807 GiB and included three Python virtual environments; active versus retained venv allocation was not split. The database was 38.4 MiB within that runtime/data view. | Assigned educational content is not measured. Kolibri is separately provisioned; it is absent from the core archive. |
| Copyparty | SFX executable was about 1.16 MiB. Python/runtime dependencies are shared and not attributed exclusively. | File-sharing roots are user data; not included or scanned for this report. |
| Books & Documents | Reader/PDF.js/Foliate frontend code is in the core build; do not add it again to the app total. Native reader-only allocation is not separately available. | A Books collection aggregate of 2.430 GiB is a historical storage audit value. The owner confirmed the populated Books directory is internal shared storage; this pass did not enumerate it. PDF/EPUB split is unknown. |
| Notes | Editor is in the core application; database/attachments are runtime/user data, not the distribution. | Attachment allocation was not separated. |

Other user collections remain outside the core package: the audited music
collection was 405.003 GiB, and mixed internal `Download` was 1.504 GiB.
Neither is a validated estimate for just video or documents. User files,
educational content, models, maps, ROMs, books and language packs are never
bundled automatically.

## Easy Setup profiles and sizes

The five profiles are capability presets, not different installation images
or automatic content bundles. Core, Essential, Digital Basecamp, and
Expedition retain the capabilities declared in `admin/inertia/lib/easySetup.ts`;
Custom begins empty. Selecting an optional capability does not install its
engine. The UI asks users to provision that engine through its service
Settings page. No maps, models, ROMs, language packs or education channel are
preselected for download. Easy Setup computes known selected content bytes
from catalog metadata and explicitly warns that unknown sizes and temporary
extraction overhead are excluded.

| Profile | Core software footprint | Minimum content selected by profile | Practical size guidance |
|---|---|---:|---|
| Core | Same 143.5 MiB archive / 710.5 MiB allocated package as all profiles | 0 B | Add optional map content deliberately. |
| Essential | Same core package; Kiwix, Translation and CyberChef engines are separate provisioning | 0 B | The verified sample Essential selection of five ZIMs used 20.6 MiB; catalog estimated 22.0 MiB. This is one user choice, not a default profile load. |
| Digital Basecamp | Same core package; Kolibri, AI and EmulatorJS engines remain separately provisioned | 0 B | Map/reference/model/education/ROM sizes are unbounded by the profile; select catalog entries individually. |
| Expedition | Same core package and same capability IDs as Digital Basecamp | 0 B | Guidance encourages broader coverage but no items are auto-selected; estimate each chosen item from its catalog. |
| Custom | Same base application package; user selects capabilities | 0 B | No capabilities or content are preselected. |

There is no evidence that the existing profile metadata assigns a fixed
content allowance or a different install-time storage estimate. The known
content estimate is deliberately itemized and incomplete when a catalog lacks
size metadata. No confirmed Easy Setup size-calculation defect was found; the
UI already excludes variable engine size and extraction overhead rather than
presenting them as a complete total.

## Acceptance and limitations

Reused acceptance evidence from 6A.1–6A.4 and 6A.3A: package install safety,
isolated migrations/seed, SQLite integrity, runtime health, native modules,
offline startup of the prior isolated package, Easy Setup UI behavior, five
ZIM downloads and Kiwix reading, and CyberChef's subsequent local functional
verification. The current archive itself was package-validated but not newly
installed. Therefore its runtime behavior is not claimed as physically
verified independently of the prior 6A.4 package.

Still outstanding for consolidated 6A acceptance:

- Fresh provisioning of Maps, Translation, EmulatorJS/ROMs, AI and Kolibri.
- Full installation with radios disabled and without a reachable prerequisite
  package repository. A previously installed isolated `75aac4c` runtime did
  start/restart offline successfully in 6A.4; this current `85f4c82` archive
  was not installed and has no new offline-start result.
- Optional-service failure/interruption behavior beyond existing focused
  coverage.
- Android deployment of the Easy Setup `IconCpu` fix; it is in this archive
  and source but not in production `a35452f`.
- Optional `@openzim/libzim` binding: generic npm install scripts are blocked
  in Termux, and the prior Bionic build did not load. Kiwix catalog fallback
  is known; native metadata extraction is not provided by this core package.

No production deployment, restart, migration, rollback, service installation,
content download, settings change or cleanup occurred. A fresh-install package
is not an upgrade mechanism. **Readiness for 6B: conditional.** The source and
runtime package architecture is prepared, but 6B must add staged upgrade and
recovery against an existing installation and must retain the outstanding
optional-service/offline acceptance caveats.
