# Operation OFFGRID — Termux storage audit

## Approved six-directory retirement — completed

The six extracted directories in the manifest below were retired after
fresh verification. All six retained archives and their sidecars still
matched SHA-256 afterward. The checks compared every file, mode, symlink and
inventory against the pinned archives; no extra files, hardlinks or unsafe
links were found. A fresh app-tree symlink scan, same-UID process/descriptor
check, scoped production control-file review and terminal transaction check
passed. The deletion was limited to the six exact approved directories.
No permissions were changed.

The verified directories accounted for **4.230 GiB allocated**. Internal
available space measured **7.794 GiB before** and **13.366 GiB after**, a
**5.572 GiB net increase**. The additional 1.341 GiB exceeds the measured
directory allocation and cannot be attributed to this retirement. Android
filesystem and other activity may affect the free-space reading.

Production remained on `3a9bd83`; HTTP health returned 200, SQLite integrity
was `ok`, the migration ledger had 33 rows before and after, and the previous
`39032f8` release remained present. Web, worker, Redis, Kolibri and Copyparty
reported running; Kiwix and AI reported stopped. No services were restarted.
No other artifacts were removed.

### Package cache assessment

The npm cache and pip HTTP cache had no inbound symlinks, observed process
handles or scoped production-control references. The prebuilt core recovery
path uses packaged dependencies rather than npm downloads. The offline
Kolibri installer uses pinned local wheels with `--no-index --no-deps`.
The local 6D manifest's signed Termux repository, application archives,
Kolibri wheel and other public runtime artifacts matched their recorded
hashes. The manifest covers an older recovery source and the complete
physical offline recovery exercise remains unverified. Some documentation
and installer files have changed since that manifest.

Consequently the caches are unnecessary for the **documented prebuilt
installation path**, but retiring both cannot yet be certified safe for all
offline recovery or source-based work. Preserve them until the current
recovery kit and Python dependency closure are independently verified on a
suitable isolated device. The npm cache is 724,335,616 bytes and pip's
`http-v2` cache is 112,828,416 bytes. No cache was deleted.

The original audit and proposed manifest below are retained as the
pre-retirement baseline.


Read-only maintenance audit, 26 December 2026. The feature freeze remains in
force. No deletion, permission change, service interruption, reboot, restoration
or rollback was performed. The 5TB HDD remains unavailable. This is a proposal,
not authorization to retire anything.

## Findings

The private Termux tree measured **62,189,755,904 allocated bytes**
(57.92 GiB, 62.19 GB) and **52,160,306,468 logical file bytes**
(48.58 GiB). Android Settings was reported as 61.35 GB. The difference from
the allocated scan is about 0.84 GB, or 1.4%, assuming decimal Settings units.
Android's cached `diskstats` reported 60,214,566,912 data bytes,
147,281,408 app bytes and 5,550,080 cache bytes. Cache may be a subset of
data, so it is not added again. App plus data is 60.36 GB. These readings
are not simultaneous or necessarily measured by the same accounting method.
The remaining discrepancy is **not precisely reconciled**. Android package
accounting, filesystem block allocation and rounding differ. The APK resides
outside the private tree. Do not add the cache figure twice.

The scan used `lstat` and `st_blocks × 512` on
`/data/data/com.termux`, did not follow symlinks, and deduplicated regular
files with link count greater than one by device/inode. It found 5,296
symlinks, no multiply linked regular-file inodes and no traversal errors.
Allocated totals include directory blocks and file block rounding. Shared
extents, filesystem metadata, compression and Android quota accounting can
still change actual recoverable space. The scan does not count the target
of a symlink twice. HOME and PREFIX are included once, not added to the
private-tree total. Per-directory `du` detail below is informational and
must not be added again to its parent.

| Non-overlapping private group | Allocated GiB | Logical GiB | Interpretation |
|---|---:|---:|---|
| `$HOME/nomad-m2b` | 12.650 | 11.851 | Production and retained recovery |
| `$HOME/offgrid-update-*` (6 roots) | 13.497 | 10.455 | Historical isolated update/recovery environments |
| Other `$HOME/offgrid-*` (56 entries) | 18.788 | 14.523 | Staged packages, extracted installers, runtimes and test artifacts |
| `$HOME/nomad-src-*` (79 roots) | 7.438 | 6.311 | Source checkouts and linked or copied dependencies |
| `$HOME/nomad-ai-benchmark` | 3.541 | 3.537 | Benchmark models; protect as user content |
| `$PREFIX` | 0.939 | 0.878 | Termux system packages and native dependencies |
| `$HOME/.npm`, `$HOME/.cache` | 0.783 | 0.753 | Package caches and small temporary files |
| Android private `cache` | 0.175 | 0.174 | App cache; not a blanket cleanup target |
| Other private entries | 0.108 | 0.096 | Includes miscellaneous HOME files and configuration |
| **Total** | **57.919** | **48.578** | Rounded rows |

`$HOME` is `/data/data/com.termux/files/home`; `$PREFIX` is
`/data/data/com.termux/files/usr`. Shared storage is separate. Android's
`/sdcard/Android/data/com.termux` reported 7 KiB and
`/storage/FF72-BBDE/Android/data/com.termux` reported 445,568 KiB on the
microSD. These are not included in the private-tree total. The microSD is
not a substitute for private executable or database storage. No external
content library was recursively scanned or changed.

## Production and protected recovery

The active pointer `$HOME/nomad-m2b/current` resolves to
`releases/3a9bd838cfa97c404f3c8becd44e483dbbc8450c`. Preserve that release,
`releases/39032f83a24bffdc21ccaec3dfd79b0011860a84`, the legacy installation,
configuration, trust, database, transaction records and paired checkpoints.
The following sizes are components of the 12.650 GiB production root.

| Path under `$HOME/nomad-m2b` | Allocated GiB | Classification |
|---|---:|---|
| `data` | 5.373 | 1 — user state, maps, models, ZIM, education-related assets and application data |
| `backups` | 3.936 | 2 — database and configuration history, including Kolibri recovery |
| `kolibri` | 0.793 | 1/2 — installed environments, data and logs; do not discard older environments without verifying recovery |
| `releases/3a9bd838cfa97c404f3c8becd44e483dbbc8450c` | 0.694 | 1 — active managed release |
| `releases/39032f83a24bffdc21ccaec3dfd79b0011860a84` | 0.694 | 2 — previous managed release |
| `update/transactions` | 0.610 | 2 — transaction and paired recovery evidence |
| `update/incoming` | 0.143 | 2 — retained update envelope |
| `update/preflight-39032f8.tar.gz` | 0.143 | 2 — historical migration artifact |
| `update/incoming-v1-075f633b.tar.gz` | 0.143 | 2 — signed v1 envelope |
| `releases/.staging-dbc1a2b8-6e18-47b1-856d-9ce4cc91aacd` | 0.060 | 5 — retain pending transaction/dependency review |
| `tmp`, `bin`, `redis`, `run`, `services`, `config` | about 0.06 | 1/5 — runtime and unknown temporary state |

Within `data`, maps use 2.496 GiB, models 2.152 GiB, ZIM 0.309 GiB,
EmulatorJS 0.289 GiB, CyberChef 0.078 GiB and `nomad.db` about 0.045 GiB.
These are not separate additions. The Kolibri backup directories inside
`backups` include about 1.81 GiB in three named pre-upgrade/trial snapshots.
Do not infer redundancy from similar names or size.

The two historical update roots in the [retention review](OFFGRID_RELEASE_RETENTION_REVIEW.md)
remain class 2/3 until independently archived and verified. Together they
occupy about 9.59 GiB. The retained 14 paired checkpoints, transaction
journals and isolated releases are unique recovery evidence. The
`offgrid-update-6b3a-20261223-6b5b2c-39032f8` root is referenced by two
symlinks in the v1 validation environment. Preserve the remaining isolated
update roots and their evidence as well.

## Original retirement manifest — class 4, now completed

These **extracted directories only** match their adjacent retained
`.tar.gz` archives. Each archive SHA-256 matched its sidecar. Every archive
regular file was compared by SHA-256 with the extracted file, directory and
file modes and symlink targets matched, and the complete inventory had no
missing or extra entries. No hardlink members were present. A full HOME
symlink scan found no incoming links to these directories. Scoped production
control-file checks and same-UID process cwd, executable, command, memory-map
and open-descriptor checks found no references. This is point-in-time
evidence, not a guarantee that no external reference exists.

| Exact canonical directory | Allocated KiB | Retained archive SHA-256 |
|---|---:|---|
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3.tar.gz.dir` | 758,591 | `614d4f26b979312743135304e53088568f72a154d5ea1dba90b9e04b2311570d` |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v3.tar.gz.dir` | 741,736 | `0b4e07ed3d0c127e3464745e728bfb6af164a50c7ad77c6d613c155d90a4425a` |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v4.tar.gz.dir` | 741,712 | `56b5d8f3fabfae8094edb1abd84959f9c309232db11d53c3c2e21a435b6405cb` |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final-secure.tar.gz.dir` | 731,246 | `d0367494e6c702068810ca542fad354ce25dbae43e47d1bede69061b757ab241` |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-release.tar.gz.dir` | 731,234 | `6fff74d475b8ba97b2792311d327f6dee395ce5e16b0f2b309156fd59b3fdc36` |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final.tar.gz.dir` | 731,230 | `acea9265a98bf79530cb5cd8c311964f7718ebb0d15f79b371fd717a4324320f` |

Total **4,435,749 KiB / 4.230 GiB gross**. Keep every corresponding
archive, checksum sidecar and installer prerequisite. The retained archives
are on the same device and are not independent disaster-recovery copies.
Sidecar matching establishes equality with the retained file, not publisher
authenticity. Recheck archive hashes, complete inventories, canonical paths,
open handles, incoming links and current recovery dependencies immediately
before any separately approved exact-path removal. Stop on any discrepancy.
The six approved directories were retired as recorded above. No further removal is authorized.

## Other opportunities and limits

- Class 4/5: `$HOME/.npm/_cacache` is 724,335,616 bytes and
  `$HOME/.cache/pip/http-v2` is 112,828,416 bytes. The broader npm and pip
  caches had no observed process or scoped production-control references.
  They may be recreated online, but offline dependency closure has not been
  proven without them. Protect until the offline kit is independently checked.
  No standard `$HOME/.cache/uv` was present; other custom cache locations
  are not ruled out. Do not run package-manager purge commands.
- Class 1/2: `$HOME/nomad-ai-benchmark` contains 3.541 GiB of models and
  related files. `models/qwen15-q4km.gguf` has the same SHA-256 as
  `$HOME/nomad-m2b/data/models/qwen2.5-1.5b-instruct-q4_k_m.gguf`
  (`6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e`).
  The duplicate is about 1.04 GiB. Preserve both pending an explicit decision
  about the benchmark's offline use and user-model retention. The other
  benchmark models are not established duplicates.
- Class 5: Source checkouts total 7.438 GiB. There were no observed process
  references for the scanned source roots, but `nomad-src-rb6-9fdab0d`
  has 46 inbound links, `nomad-src-m2b-0401f53` has 30 and
  `nomad-src-ai-a35452f` has one. These links include shared
  `admin/node_modules` and recovery snapshots. Git was unavailable in
  Termux, so clean working trees and unique untracked changes were not
  established. Preserve all until source and dependency ownership are proven.
- Class 3/5: other extracted installers, `offgrid-6a4*-pack`,
  `offgrid-runtime-6a4*`, prebuilt test environments and unverified
  archives remain protected. Verify each matching archive and unique state
  before proposing retirement. Do not discard a runtime solely because its
  name resembles another.
- Class 1: `$PREFIX` is the live Termux dependency environment. Its
  `lib` is 0.494 GiB, `bin` 0.215 GiB and `include` 0.129 GiB.
  Do not remove packages or change permissions. Android private cache
  ownership and current use are not fully established.

## Original proposed sequence for separate approval

1. Review the six exact extracted directories above. Retain all six archives
   and sidecars and confirm the offline recovery kit still covers installation
   prerequisites. Revalidate references and hashes before any action.
2. If approved, retire only those verified extracted copies. Measure real
   available storage afterward. No independent archival is needed to preserve
   their verified contents on the existing local archives, but those archives
   share the device's failure domain.
3. Reassess caches only after proving offline recovery does not depend on
   them. Archive historical test roots to the encrypted external vault when
   available, independently verify them and seek a separate exact-path
   approval. Do not count these conditional opportunities as guaranteed savings.

## Measurement and limits

Mac Data free space changed from 33,422,956 to 32,809,604 KiB. Moto internal
free space changed from 8,114,116 to 8,173,352 KiB; microSD remained
53,520,896 KiB. Both devices were below the 20 GiB warning, and Moto
internal was below the 10 GiB large-operation threshold. No large build,
download or archive was started. Changes in free space include unrelated
filesystem activity and are not attributed to this scan.

Small read-only scripts and results were staged in
`/sdcard/Download/offgrid-*` for Termux execution and retrieval. Local
temporary tooling included a roughly 92 MiB Swift module cache under
`/private/tmp/offgrid-swift-module-cache`. No retained artifacts were removed.
The scan did not inspect secrets or copy production content. The exact
candidate checks are scoped to visible Termux processes and paths; Android
may hide other processes. No guarantee of future recovery is implied.

## Significant private entries

The inventory below lists allocated sizes for top-level entries of at least
10 MiB outside the production root, which is detailed above. It is not a
deletion list. Class 1 is essential production, 2 protected recovery,
3 archive before retirement, 4 potentially disposable, and 5 unknown or
requiring investigation. All paths are canonical private HOME entries as
observed by the scan. Nested sizes are not additive.

| Path | Allocated KiB | Class | Reason |
|---|---:|---|---|
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-6b3d-44ac931` | 5,942,662 | 2/3 | Isolated update and recovery evidence; preserve |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-a12f-5c7d4e` | 4,112,972 | 2/3 | Isolated update and recovery evidence; preserve |
| `/data/data/com.termux/files/home/nomad-ai-benchmark` | 3,712,509 | 1/5 | User models and benchmark state; preserve |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261223-6b5b2c-39032f8` | 2,340,526 | 2/3 | Isolated update and recovery evidence; preserve |
| `/data/data/com.termux/files/home/offgrid-update-v1-validation-20261225-c24d996` | 1,029,198 | 2/3 | Isolated update and recovery evidence; preserve |
| `/data/data/com.termux/files/home/offgrid-6a4b-pack` | 881,288 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-6a4c-pack` | 881,284 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-6a4-pack` | 881,244 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/nomad-src-rb6-9fdab0d` | 873,468 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/offgrid-6a2-acceptance` | 835,922 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/nomad-src-m2b` | 766,403 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3.tar.gz.dir` | 758,591 | 4 | Verified extracted copy; retain archive and sidecar |
| `/data/data/com.termux/files/home/nomad-src-m2b-0401f53` | 757,238 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m2b-8738e9e` | 757,196 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-test-v2` | 742,174 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-test-v3` | 742,134 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v3.tar.gz.dir` | 741,736 | 4 | Verified extracted copy; retain archive and sidecar |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v4.tar.gz.dir` | 741,712 | 4 | Verified extracted copy; retain archive and sidecar |
| `/data/data/com.termux/files/home/offgrid-runtime-6a4c` | 731,870 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-runtime-6a4b` | 731,810 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-final-secure` | 731,664 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-runtime-6a4` | 731,662 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-final` | 731,636 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-release` | 731,604 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final-secure.tar.gz.dir` | 731,246 | 4 | Verified extracted copy; retain archive and sidecar |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-release.tar.gz.dir` | 731,234 | 4 | Verified extracted copy; retain archive and sidecar |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final.tar.gz.dir` | 731,230 | 4 | Verified extracted copy; retain archive and sidecar |
| `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00` | 729,742 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-6a1-acceptance` | 728,069 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261223-6b5b2-39032f8` | 727,539 | 2/3 | Isolated update and recovery evidence; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a4a-85f4c82.tar.gz.dir` | 727,521 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-5j4a-release.dir` | 727,505 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-android-arm64-5j1-accdde5.tar.gz.dir` | 727,505 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-5j4a-release-a35452f.dir` | 727,501 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/.npm` | 707,854 | 4/5 | Potential cache savings only after offline closure check |
| `/data/data/com.termux/files/usr/lib` | 518,488 | 1 | Termux runtime dependencies |
| `/data/data/com.termux/files/usr/bin` | 225,968 | 1 | Termux runtime dependencies |
| `/data/data/com.termux/cache` | 183,141 | 5 | Android app cache; ownership and use unverified |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3.tar.gz` | 162,748 | 2 | Retained installer archive |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v3.tar.gz` | 154,348 | 2 | Retained installer archive |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v4.tar.gz` | 154,316 | 2 | Retained installer archive |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final-secure.tar.gz` | 150,372 | 2 | Retained installer archive |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-release.tar.gz` | 150,212 | 2 | Retained installer archive |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final.tar.gz` | 150,144 | 2 | Retained installer archive |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a4a-85f4c82.tar.gz` | 147,060 | 2 | Retained installer archive |
| `/data/data/com.termux/files/home/offgrid-android-arm64-5j1-accdde5.tar.gz` | 147,024 | 2 | Retained installer archive |
| `/data/data/com.termux/files/home/offgrid-5j4a-release-a35452f` | 146,592 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-5j4a-release` | 146,320 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/usr/include` | 135,658 | 1 | Termux runtime dependencies |
| `/data/data/com.termux/files/home/.cache` | 113,471 | 4/5 | Potential cache savings only after offline closure check |
| `/data/data/com.termux/files/home/nomad-src-5h4c-a92ceb4-pre-5h4h4-514b3ca-release` | 102,649 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-ai-4e4-d29d3cb` | 93,601 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-ai-4e4-0161b93-r2` | 93,601 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-ai-4e4-ba288f8` | 93,585 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-ai-model-d3a91f5` | 93,418 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h4h4-f6d878a` | 92,990 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/usr/share` | 91,534 | 1 | Termux runtime dependencies |
| `/data/data/com.termux/files/home/nomad-src-5h4b-8eb0427` | 91,374 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h4h4-514b3ca-release` | 90,913 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h4a-812a91d` | 90,570 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h4a-d0c5623` | 90,570 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h4a-d454464` | 90,570 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h4a-396862f` | 90,570 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h4a-d6161a8` | 90,570 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-ai-m4e-2505363` | 88,490 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h5c-6b9fe2c` | 88,369 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-file-sidebar` | 87,966 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-card-access` | 87,954 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-file-sort` | 87,950 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-format-internal` | 87,666 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-format-dd5fb47` | 87,666 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-format-8a3dcf2` | 87,638 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-format-57afdf1` | 87,638 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-notes-9ff28cd` | 87,162 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-explorer-e48f159` | 87,146 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-explorer-c9133a1` | 87,146 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-kiwix-17c5ef1` | 87,114 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-kiwix-7852b89` | 87,098 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-kiwix-c4e87ec` | 87,098 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-map-8ceb5db` | 87,030 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5n1-6c4b8a1` | 86,998 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5n1-d712eb0` | 86,994 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5n-7de5349` | 86,618 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5n-af8f40e` | 86,618 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5n-2b23038` | 86,618 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-ai-f5137e5` | 83,593 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h2-df88053` | 83,183 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h2-d297c68` | 83,183 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h2-c33c2db` | 83,179 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h2-3b486c2` | 83,171 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-rb6-d307af0` | 82,524 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-ai-a35452f` | 81,609 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5i4-49e196a` | 71,396 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5f4-9997309` | 62,862 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5f4-348d014` | 62,862 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5f4-c21c937` | 56,711 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5h4h4-748c995` | 52,608 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-ai-4e4-0161b93` | 52,383 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5d4-6896dae` | 38,800 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-5i5-backup-4455332` | 38,168 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/admin` | 33,988 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-match` | 29,697 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5b3-73dc286` | 29,301 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-menu-fix-final` | 28,619 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-menu-fix` | 28,336 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-0ac67b7` | 28,332 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5b2-23000c1` | 28,091 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-match-v3` | 27,755 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-match-v2` | 27,743 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5c3-5b7c471` | 27,575 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-5b2-23080bd` | 27,016 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-6e48352` | 24,465 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-059de9f` | 24,453 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m4b-lifecycle-fix` | 24,428 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m4c-c147ae8b` | 24,237 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m4c-1fe098a` | 24,233 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m4b-8369887` | 24,061 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m3-7f9b032` | 23,862 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m3-e0d9b37` | 23,662 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m3-935cff1` | 23,575 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m3-eabdcf6` | 23,575 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m3-5a52373` | 23,571 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m3-55512dc` | 22,543 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m3-1c1c5c1` | 22,483 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-src-m2b-e79fd43` | 22,380 | 5 | Source or shared dependencies; cleanliness unverified |
| `/data/data/com.termux/files/home/nomad-ai-candidate-v120` | 18,699 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/offgrid-6c2d-production-capture` | 17,851 | 3/5 | Historical package or test artifact; verify unique state first |
| `/data/data/com.termux/files/home/nomad-src-m4c-c147ae8` | 13,386 | 5 | Source or shared dependencies; cleanliness unverified |
