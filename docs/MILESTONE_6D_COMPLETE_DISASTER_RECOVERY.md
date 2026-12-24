# 6D — Complete Disaster Recovery

**Status — PARTIAL.** Local recovery tooling, a source-matched Android application package, the official Termux APK and a prepared synthetic recovery plan are available. The complete offline kit is not ready. No production restoration, installation, restart, migration or rollback was performed.

## Recovery identities

| Component | Verified identity | Disposition |
|---|---|---|
| Existing production source | `a35452f499538117374483e21d0d40764a9324a6` | Recovery source for the authenticated backup |
| Android recovery package | `dist/6d-recovery/offgrid-android-arm64-a35452f.tar.gz` · 152,910,023 bytes · SHA-256 `ae037d9482b7fe383747aedae1a4c3121b4962a20371006b1e17d96b7d5ba64f` | Locally built and archive-validated, 58,231 embedded checksums, 554,020,563 expanded bytes. Physical startup unverified. |
| Preserved migration candidate | `39032f83a24bffdc21ccaec3dfd79b0011860a84` · 152,942,325 bytes · SHA-256 `f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde` | Unchanged. This is not the recovery source. |
| Termux APK | Official GitHub 0.118.3 ARM64 · 35,106,607 bytes · SHA-256 `72fdb596045116bf5ba1b5bdf5b26fddb9acc0bd074ad9f2da9eb0ae85e83a4e` | Downloaded locally and matched the official release checksum list. No APK installed. |
| Encrypted production state | `offgrid-state-6407349042dbf853bea0139dac117431.ogb` · 56,915,659 bytes · SHA-256 `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a` | Read-only ADB checksum verified on shared microSD. Prior authentication and restore planning remain accepted evidence. Independent encrypted HDD copy remains pending. |

The recovery build exports the exact source revision and builds with Node 24. Its lockfile matches the validated Android candidate's dependency tree. It reuses that package's Android/Bionic dependencies, installer and supervisor, and preserves its package metadata. The build provenance is embedded in the archive. This avoids macOS native modules. The source-side build script refuses existing outputs and mismatched input hashes. The application package requires Android ARM64, Node 24 and native ABI 137.

## Components and recovery limits

| Component | Recovery disposition |
|---|---|
| Termux bootstrap | Official APK verified against the published checksum. Same-signature add-ons must be used. |
| Offline native prerequisites | **Missing.** A verified complete Termux ARM64 package closure, including Node 24 ABI 137, Python, Redis, shell utilities and native libraries, has not been assembled or tested offline. The official ARM64 package index exposed `nodejs-lts` 24.24.0-1 during review. Its signed dependency closure has not been authenticated, assembled or tested. The existing application archive contains native Node modules, not the OS package closure. |
| OFFGRID core | Source-matched Android package and installer available locally. Paired SQLite, key, environment, authentication and storage registry are in the encrypted archive. |
| Kolibri | Production 0.20.0b1 dump, selected configuration and same-device identity metadata are captured. Previous physical synthetic same-version `dbrestore` passed. Matching offline runtime and dependencies remain to be packaged. A production dump restore and identity validation on a replacement installation remain unverified. |
| Redis | Captured empty-queue attestation supports clean initialization. Never replay stale AOF jobs or locks. Sessions and caches may be lost. |
| Copyparty | Encrypted exact-version 1.20.29 configuration is staged inactive. The pinned script is an application resource. Review share permissions and exact version before activation. |
| AI | Conversation and selection state is in core. Optimized llama.cpp 1.2.0/KleidiAI runtime and libraries need a verified offline bundle. GGUFs remain external. |
| Kiwix, Maps, CyberChef, EmulatorJS, Translation | Core selections and metadata are captured. Pinned runtime components and language packs need independent offline preservation. ZIMs, map archives, ROMs, BIOS, artwork and documents are external. |
| Books, Notes, File Manager, Plex | Core reading state, notes, storage authorization and integration settings are captured. External books, attachments, shared files and Plex media/database need independent protection. |
| Qdrant | Not installed in this deployment. |

External references are not content backups. The earlier physical recovery used synthetic data. Neither the production dump nor a complete replacement-device recovery has been executed. See the [offline guide](OFFGRID_DISASTER_RECOVERY_GUIDE.md) and [coverage matrix](OFFGRID_BACKUP_COVERAGE_MATRIX.md).

## Implementation and verification

- The [kit manifest](../recovery/offgrid-6d-manifest.json) pins available artifacts and records missing or unpinned prerequisites. The [verification tool](../scripts/offgrid-recovery-kit.py) checks paths, sizes and SHA-256, refuses symlinks and overwrites, and requires the approved encrypted vault for sensitive staging. Both kit profiles currently fail closed.
- The recovery CLI can authenticate a backup and compare a fresh database's schema and migration identities. Only after those checks does it use the authenticated ledger fingerprint to accommodate different migration timestamps and batches. Revision, platform, ABI and schema version must still match. The tool does not restore or activate services.
- The [disposable exercise](../admin/scripts/offgrid-recovery-exercise.mjs) prepares synthetic state, an encrypted archive and a read-only plan. A local interactive-terminal harness passed, with no restoration target created. The focused Node test passed for matching schema, wrong passphrase, wrong revision, changed migration identities and changed schema. The Python kit test passed for staging, overwrite refusal, hash mismatch, missing pins, traversal and symlink refusal.
- The source package passed the existing Android archive validator. Its application startup and native modules have not been exercised on Android in this milestone. The previous installation and recovery evidence is reused within its original scope.

## Internal acceptance checklist

| Item | Result |
|---|---|
| Preserve candidate and recovery identities | Done |
| Verify local Android package and official APK | Done |
| Authenticate new production recovery | Deferred. Existing authenticated evidence reused. |
| Prepare offline instructions and synthetic plan | Done |
| Pin and verify complete Termux dependency closure | Open |
| Preserve independently verified optional service bundles | Open |
| Copy encrypted state to independent encrypted HDD vault | Open. Vault unavailable. |
| Independently protect unique external content | Open. References alone provide no protection. |
| Obtain explicit approval for isolated end-to-end restoration | Open. No restore executed. |
| Perform offline isolated Android recovery and startup | Deferred pending complete kit and approval |
| Update roadmap and acceptance records | Done |

## Storage and closeout

Mac available space was 31,963,452 KiB at the start and 31,585,004 KiB at closeout, approximately 30.48 to 30.12 GiB. The task retained the new ~146 MiB application archive and ~33.5 MiB APK plus small metadata. Free-space changes may include unrelated allocations. The build's private temporary tree and synthetic test directories were removed after verification. No retained artifacts were removed.

Moto shared internal space was 11,953,304 KiB initially and 11,953,292 KiB at closeout. MicroSD reported 53,670,272 KiB available. Internal space is below the 20 GiB warning. No device writes or installations were made. The 5TB HDD and encrypted vault were unavailable. No external content or production services were changed.

Before an approved physical exercise, assemble the signed offline Termux dependency closure, pin the service bundles and verify the independent encrypted state copy. Check peak space for archive, extraction and staging. The installer estimates two expanded copies plus the archive and 32 MiB, roughly 1.2 GiB for the application alone. Service runtimes and authenticated extraction require additional space. Preserve the original backup and obtain explicit approval before any restoration.
