# 6D — Complete Disaster Recovery

**PARTIAL.** The public offline recovery artifacts and installation helpers are prepared and locally verified. A complete physical offline recovery remains unverified and requires separate installation and restoration approval. No production service, data, or configuration was changed.

## Recovery inventory

The recovery source is `a35452f499538117374483e21d0d40764a9324a6`. The migration candidate `39032f83a24bffdc21ccaec3dfd79b0011860a84` and its package remain unchanged and are not substituted for the backup-compatible source.

| Artifact | Bytes | SHA-256 |
|---|---:|---|
| OFFGRID Android source-matched package | 152,910,023 | `ae037d9482b7fe383747aedae1a4c3121b4962a20371006b1e17d96b7d5ba64f` |
| Official Termux 0.118.3 ARM64 APK | 35,106,607 | `72fdb596045116bf5ba1b5bdf5b26fddb9acc0bd074ad9f2da9eb0ae85e83a4e` |
| Signed Termux ARM64 package repository | 76,462,080 | `8114c3cd613c5dd73cc953acecf8d5d3d07c0f911ed4b776b021fbd1a88b621f` |
| CyberChef 11.7.0 | 83,523,631 | `8860c4eea8b35e6a1d2ab1ad34a207494787fdce4141f7b60b8b3837fb3a7acd` |
| EmulatorJS 4.2.3 | 303,554,683 | `07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b` |
| Kolibri 0.20.0b1 wheel | 63,252,498 | `d11b0839a882be02c69529d774493d190d1f406e821c3357ca6ca9bb2792bb9c` |
| Recovery llama.cpp 1.2.0 ARM64 | 5,927,311 | `f1657238ee553e07765a82bf1b9a7f70c7c90c825891faa249a4ef17f9cbbbf5` |
| Encrypted production state | 56,915,659 | `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a` |

The [manifest](../recovery/offgrid-6d-manifest.json) pins exact paths and checksums. The public exercise profile is 720,895,853 bytes (687.50 MiB), including tools and instructions. The full profile adds the existing encrypted state and totals 777,811,512 bytes (741.78 MiB). The core profile with encrypted state is 321,547,252 bytes (306.65 MiB). These figures exclude the optional reference-only candidate and external libraries. Public archives live in the local ignored `dist/6d-recovery` directory and must be transferred and preserved separately from Git. The encrypted state remains on shared microSD. The independent encrypted HDD copy is still pending.

## Offline dependency closure

The repository contains 131 exact ARM64 or architecture-independent Termux packages, including transitive Pre-Depends and Depends, with 75,534,556 bytes of package payload. The signed `InRelease` and ARM64 package index were authenticated against the Termux signing key embedded in the pinned APK. The key fingerprint is `CC72CF8BA7DBFA0182877D045A897D96E57CF20C`. Package versions, architecture, sizes, hashes and dependencies are recorded in the bundled `closure.json`, `packages.tsv` and signed index. Local inspection verified all package control records and 538 ELF files as AArch64.

Roots include Node 24.24.0, Python 3.14.11, Redis, Kiwix 4.0.0, Python pip, cryptography and Pillow, plus the native shell, archive, TLS and service utilities. The [offline installer](../install/install_offgrid_termux_offline.sh) checks a signed local repository, rejects upgrades, removals and unpinned package changes, and requires an explicit fresh disposable profile for installation. A fresh Termux bootstrap with incompatible installed versions is blocked. Its apt resolution, Node ABI 137 and native Python imports require physical verification. No internet fallback or compilation is performed by the installer.

The [closure builder](../scripts/build-offgrid-termux-closure.py) uses PGPy 0.6.0 and python-debian 1.0.1 in an isolated build environment. The pinned signed metadata is retained inside the repository archive. The [repository verifier](../scripts/verify-offgrid-termux-closure.py) and [archive packager](../scripts/package-offgrid-termux-closure.py) validate package contents. Repository metadata changes over time, so rebuilding must use the retained signed index and APK rather than a newer live index.

## Optional-service coverage

| Service | Offline recovery component | Remaining condition |
|---|---|---|
| Redis | Signed Termux package and dependencies | Initialize clean only after confirming the backup's quiesced empty-queue attestation. Never replay stale jobs or locks. |
| Kiwix | Signed Termux `kiwix-tools` 4.0.0 | Prior physical evidence used 3.8.2. Verify command and catalog compatibility in isolation with a synthetic ZIM. ZIM files are external. |
| Kolibri | Pinned 0.20.0b1 wheel, source-matched OFFGRID patch and theme, Python/native packages | The isolated installer uses local wheels without dependency downloads. Verify vendored Python and native-module compatibility on Android. Production recovery needs exact-version, same-device identity checks and separately authorized dbrestore. |
| Copyparty | 1.20.29 script and theme in the application package | Restore the encrypted configuration inactive and review its permissions before activation. |
| Native AI | Source-pinned llama.cpp 1.2.0 with KleidiAI | New recovery build has a different binary hash from the previously tested production binary. Verify isolated startup and inference before relying on it. GGUFs remain external. |
| CyberChef | Pinned 11.7.0 ZIP | Import through the supported isolated installer. |
| EmulatorJS | Pinned 4.2.3 7z and Termux bsdtar | Import through the supported isolated installer. ROMs, BIOS and artwork remain external. |
| Translation | Bergamot engine and catalog in the application package | Language packs remain external and need independent protection. |
| Maps, books, notes, Plex, file sharing | Core database settings, metadata and assignments | External files, Plex data and libraries are not included. Reconnect verified locations only. |
| Qdrant | Not installed | Not applicable. |

The AI server was built from llama.cpp commit `7b923e60af99239b876f33c192b736623ab573cf` with NDK 30.0.16248370, CMake 4.5.1 and Ninja 1.13.2, Release, Android API 28, ARM64, KleidiAI enabled, OpenMP and shared libraries disabled. Its SHA-256 is `8237d3f5a6f2a149b6f4202adcd16cc45c3503b8eed723111646d502c893330c`. The [build script](../scripts/build-android-llama-candidate.sh) pins the source and records build settings. Rebuilding may produce different bytes. The recovery archive includes build information and licenses.

## Verification and exercise

- Signed index authentication and local package verification passed for 131 packages and 538 ARM64 ELF files.
- All public artifact hashes match the [kit manifest](../recovery/offgrid-6d-manifest.json). The CyberChef and Kolibri ZIP inventories and EmulatorJS archive inventory were inspected locally.
- Recovery AI archive and binary hashes passed. Its ELF architecture and Android library dependencies were inspected. No inference was run.
- Four focused Python tests passed for kit staging, sensitive-state refusal, dependency resolution and version comparison. Shell syntax and the synthetic preparation script's JavaScript syntax passed.
- The existing physical OFFGRID and Kolibri synthetic recovery evidence remains valid for the earlier tested configurations. No new physical restoration or offline installation was executed.
- The [offline guide](OFFGRID_DISASTER_RECOVERY_GUIDE.md) prepares one isolated exercise using a fresh disposable Android profile, synthetic encrypted state, a read-only compatibility plan, separately approved restoration, content reconnection and managed startup. The new preparation helper has not run on Android.

## Storage and remaining gates

Mac available space was 31,444,388 KiB at task start and 28,645,676 KiB at closeout, about 29.99 and 27.32 GiB. The retained public distribution occupies approximately 704 MiB allocated. The task's private AI build directory occupies 1,203,948 KiB, the unpacked Termux repository 76,328 KiB and the isolated build Python environment 24,840 KiB. Other temporary metadata remains in the task-specific `/private/tmp/offgrid-6d-*` paths. The free-space delta can include unrelated filesystem activity. No retained artifacts were deleted. Task-owned build artifacts can be reviewed for separate cleanup approval.

Moto shared internal available space was 11,952,820 KiB at closeout, approximately 11.40 GiB, and microSD was 53,670,272 KiB, approximately 51.18 GiB. Internal storage is below the 20 GiB warning. No device files were changed. The proposed disposable exercise needs an estimated 3–5 GiB peak for packages, two isolated app runtimes, staging and optional services. This is not a measured peak. Reserve at least 10 GiB and recheck before installation.

Remaining gates are physical offline dependency resolution and startup, the candidate Kiwix/AI/Kolibri compatibility checks, separately approved synthetic restoration, and the independent encrypted HDD backup copy when the vault is available. External content needs separate protection. Request approval for a disposable profile installation and then for the exact synthetic restoration target. No production restore, migration, rollback, or cleanup is authorized.

## Physical exercise disposition

The owner authorized disposable installation and synthetic restoration. ADB confirmed one Android user, owner 0, with production `com.termux` installed. Android reports multi-user support, but [Termux's execution environment documentation](https://github.com/termux/termux-packages/wiki/Termux-execution-environment) explains that official packages are compiled for `/data/data/com.termux/files` on primary user 0. A secondary profile cannot use this package closure with its own private prefix. Installing or upgrading the owner package would affect production. No profile, package, service or device settings were changed.

The Moto had 12,425,920 KiB shared internal free before review and 12,425,800 KiB afterward, about 11.85 GiB. The previous 3–5 GiB peak estimate would leave roughly 6.85–8.85 GiB. MicroSD had 53,670,272 KiB available at both checks. The Mac had 27,842,668 KiB before and 27,750,940 KiB afterward. No kit was transferred or installed, no restoration was executed, and no retained artifacts were removed. Termux-private space was inaccessible from ADB. Free-space changes cannot be attributed to this read-only device check.

6D remains **PARTIAL**. Use a separate compatible physical Android device or a verified isolated Android emulator with its own primary-user Termux installation for the authorized exercise. Recheck capacity and obtain owner direction on the target before proceeding. The independent encrypted HDD copy remains pending.
