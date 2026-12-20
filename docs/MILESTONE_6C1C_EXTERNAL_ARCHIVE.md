# Milestone 6C.1C — Verified External Archive Creation

**Status: CONDITIONAL PASS.** The encrypted vault and approved Groups A–C were created and verified. Originals remain in place. The exact-path source-removal proposal is ready for separate approval; no deletion or relocation occurred. Group D/E review remains informational and those artifacts were not archived.

## Vault

- External device: `/dev/disk6s2`, mounted at `/Volumes/5TB HDD`; HFS+, journaled, read-write, `noowners`, not encrypted. No formatting or filesystem changes occurred.
- Vault: `/Volumes/5TB HDD/Operation OFFGRID/Offgrid-Archive-Vault.sparsebundle`, dynamically growing, nominal 250 GiB, mounted as `/Volumes/OFFGRID Archive` with APFS.
- Created with `hdiutil create -encryption AES-256`. `hdiutil info` reports `image-encrypted: TRUE`; mounted APFS was writable. The passphrase was entered by the owner through the terminal/Finder prompts and does not appear in the repository, command arguments, logs, or archive index.
- The vault was detached after archival, reopened from Finder, and its mounted volume and index became accessible again. macOS did not visibly ask for the passphrase on this reopen, likely because the credential was cached; a fresh passphrase prompt was not observed. The vault was detached again after final checks.
- `hdiutil verify` did not recognize the unmounted sparsebundle, and `hdiutil imageinfo` returned “Device not configured.” These results did not prevent successful encrypted attachment, APFS mount, archive hash checks, and restore checks. No whole-image checksum was established; integrity evidence is per-archive SHA-256 plus restored-file verification.
- The vault index and checksum manifests are inside the encrypted volume at `/Volumes/OFFGRID Archive/ARCHIVE_INDEX.md` and each group’s `SHA256SUMS.txt`. The index contains no passphrase or secrets.

## Archived artifacts

All outputs were written directly to the mounted APFS vault. Existing Groups A/B archives were copied byte-for-byte. Group C used `ditto -c -z --rsrc --extattr --acl --keepParent`. All eight archive hashes in the group manifests verified. Existing Android `.sha256` sidecars were copied and compared byte-for-byte.

| Group | Original source | External archive | Source allocation (`du -sk`) | Archive SHA-256 |
|---|---|---|---:|---|
| A | `/private/tmp/offgrid-prod-package-aeb5a71` | `/Volumes/OFFGRID Archive/6.0A2/macOS-arm64/offgrid-prod-package-aeb5a71.tar.gz` | 754,880 KiB | `e86f68e582320d11cc36b34c14d1010c7692174c51a0499018c0f71fc5aca191` |
| A | `/private/tmp/offgrid-prod-package-aeb5a71-final` | `/Volumes/OFFGRID Archive/6.0A2/macOS-arm64/offgrid-prod-package-aeb5a71-final.tar.gz` | 755,544 KiB | `758db9376bf1e3eeb569b430d0d3004748e447aec9afc14d51a672dcc08ea2ae` |
| A | `/private/tmp/offgrid-prod-package-aeb5a71-v2` | `/Volumes/OFFGRID Archive/6.0A2/macOS-arm64/offgrid-prod-package-aeb5a71-v2.tar.gz` | 755,540 KiB | `bbfc92fc294b3ffbe8c4e3e6ad46767843cdc77b1121244888101efc2a79269b` |
| B | `/private/tmp/offgrid-6a2-final.tar.gz.dir` | `/Volumes/OFFGRID Archive/6A.2/Android-arm64/offgrid-6a2-final.tar.gz` | 710,152 KiB | `2fbd302d01f54215eac13bee5ec629d345a63287044e5cc0228737ceb06edfa6` |
| B | `/private/tmp/offgrid-6a2-a35452f-android.tar.gz.dir` | `/Volumes/OFFGRID Archive/6A.2/Android-arm64/offgrid-6a2-a35452f-android.tar.gz` | 710,152 KiB | `e2dfd1ce68a19aaf2de30f0483a6720c9a21adc3ba0e1c177e4be30b802915cb` |
| C | `/private/tmp/llama.cpp-v1.2.0` | `/Volumes/OFFGRID Archive/AI-Inference/llama.cpp-v1.2.0-android-arm64/llama.cpp-v1.2.0-source.cpio.gz` | 257,616 KiB | `7fd42ea8d291ae47a82c67e30b1e23f1368db05dfdc99767d8ae556ade053a93` |
| C | `/private/tmp/llama-v120-android-build` | `/Volumes/OFFGRID Archive/AI-Inference/llama.cpp-v1.2.0-android-arm64/llama.cpp-v1.2.0-android-arm64-build.cpio.gz` | 1,409,728 KiB | `ada5e8b1aeef8c5040a6da6501c8c7907aaaf207303202e222840ac8a32beb7b` |
| C | `/private/tmp/llama-v120-android-install` | `/Volumes/OFFGRID Archive/AI-Inference/llama.cpp-v1.2.0-android-arm64/llama.cpp-v1.2.0-android-arm64-install.cpio.gz` | 63,724 KiB | `443525e2f10a89ff46f60cee5528d980fe8ea5d3d0b34ccd26573cc6a5f4eb18` |

Group A is associated with the 6.0A.2 packaging work at `aeb5a71`; the exact application payload revision is not embedded in those package trees. Group B manifests identify `a35452f499538117374483e21d0d40764a9324a6`, Android ARM64/Termux/Bionic, Node 24.23.0 ABI 137, and a clean source tree. Group C is pinned to llama.cpp revision `7b923e60af99239b876f33c192b736623ab573cf`; the build archive preserves CMake/Ninja metadata and Android API 28/ARM64/Release configuration with KleidiAI. No engine rebuild occurred.

## Verification

- Groups A/B: each copied archive matched its source SHA-256. Semantic file inventories matched their source trees (macOS counts 62,681, 62,685, 62,684 after excluding preserved AppleDouble metadata records; each Android package contains 58,232 files and 59 symlinks). File modes, regular-file sizes, symlink targets and hard-link relationships matched. Each macOS package has one tar hard-link entry corresponding to two linked source files; the Android packages have no hard links. Representative `runtime-platform.json` (A) and `release.json` (B) were extracted inside the vault and matched source bytes and modes.
- Group C: all archives listed successfully with `bsdtar`. Full external-vault restoration compared source and restored entries, file contents, modes, timestamps and links. Install: 42 entries, no differences. Build: 3,411 entries, no differences. Source: 5,810 entries, no missing/extra/content/mode differences; `.git` directory timestamp differed, but the restored Git revision matched and `git status` was clean. Extended-attribute name inventories matched for all three trees (43 install, 5,811 source, 3,412 build); ACL scan found no ACL-marked paths. No symlink or hard-link entries exist in Group C.
- Full verification trees and the representative extraction directories were created only on the external APFS vault and removed after recording results. No large temporary archive or extraction was written to internal SSD.
- No Group A–C source path had an open file handle during final pre-removal review. Searches of repository documentation/scripts/admin for exact `/private/tmp` source paths found no active references. Production uses a separately installed inference runtime; it does not reference these build directories.
- Group A package name screening found dependency fixtures named `.env` and an SSH test private key; their contents were not read. The archives are inside the encrypted vault. No application runtime configuration, database, or production key was found by the filename screening. Group C sensitive-name screening found no secret-named files.

## Proposed source removal — separate approval required

Nothing below was removed. After approval, the following exact source paths could be removed only after rechecking their identity, hashes, open handles and recovery dependencies. Gross space uses `du -sk` allocations plus the local package archive file sizes; APFS clones/shared blocks and snapshots can reduce actual reclaimed space.

| Group | Exact local paths proposed | Verified external recovery copy | Gross potential savings | Risk / consequence |
|---|---|---|---:|---|
| A | `/private/tmp/offgrid-prod-package-aeb5a71`, `/private/tmp/offgrid-prod-package-aeb5a71-final`, `/private/tmp/offgrid-prod-package-aeb5a71-v2`, `/private/tmp/offgrid-prod-package-aeb5a71.tar.gz`, `/private/tmp/offgrid-prod-package-aeb5a71-final.tar.gz`, `/private/tmp/offgrid-prod-package-aeb5a71-v2.tar.gz` | Corresponding three tarballs in `6.0A2/macOS-arm64/`, each hash verified | ~2.67 GiB | Rebuild/restore depends on external HDD and passphrase. Package variants are distinct; retain all three externally. |
| B | `/private/tmp/offgrid-6a2-final.tar.gz.dir`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz.dir`, `/private/tmp/offgrid-6a2-final.tar.gz`, `/private/tmp/offgrid-6a2-final.tar.gz.sha256`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz.sha256` | Both exact tarballs and their original sidecars in `6A.2/Android-arm64/` | ~1.64 GiB | Both acceptance variants retained externally. Keep the 6A.4A package elsewhere in `dist` local and unchanged. |
| C | `/private/tmp/llama-v120-android-build`, `/private/tmp/llama.cpp-v1.2.0`, `/private/tmp/llama-v120-android-install` | Three verified CPIO/gzip archives in `AI-Inference/llama.cpp-v1.2.0-android-arm64/` | ~1.65 GiB | Quick rebuild would depend on external recovery and the original Android NDK/CMake/Ninja toolchain. Production runtime remains separate. |

Combined gross candidate: **about 5.96 GiB**. This is an estimate, not promised free-space recovery. No removal approval is implied by archive creation; the sources remain available pending a separate explicit decision.

## Groups D and E — retained locally

**D, historical distributions:** no archive or removal in 6C.1C. `/Users/justingriswold/Documents/ChatGPT/nomad-termux/dist/android-arm64/6a4a/offgrid-android-arm64-6a4a-85f4c82.tar.gz` remains local because three update/rehearsal scripts reference it. The 6A.3 release and 5J.1 package are referenced by reports; the other 6A.3 variants, 5J.1 portable package, and seven `dist/6b4c/*.tar.gz` rehearsal packages remain local acceptance evidence. Their references were checked; no relocation is proposed.

**E, browser QA profiles:** retained locally and not archived. The current targeted `du` check measured approximately 893 MiB across `/private/tmp/offgrid-format-chrome`, `offgrid-kiwix-chrome`, `offgrid-map-chrome`, `offgrid-file-sort-chrome`, `offgrid-card-access-chrome`, `offgrid-5j1-chrome-profile`, `offgrid-5m-chrome`, `offgrid-5l-chrome`, `offgrid-5n-chrome`, and `offgrid-file-sidebar-chrome`. No exact path references were found in `docs/`, `scripts/`, or `admin/`, and no open handles were found. Profiles may contain authenticated browser/session data; ownership and unique evidence were not fully classified. No archive/removal is proposed in this milestone.

The remaining `dist` package staging directory and unclassified OFFGRID/NOMAD/Kolibri temporary files remain unresolved. npm/Playwright/node-gyp/Codex/Xcode/simulator/personal caches, Homebrew/uv caches, local snapshots and unrelated project artifacts were preserved.

## Storage and disposition

| Measurement | Before | After |
|---|---:|---:|
| Mac Data free space | 9.4 GiB at 6C.1B closeout; refreshed before archive work at 7.7 GiB | About 4.6 GiB at final closeout (`df -h`, after vault detach and push) |
| External HDD free space | ~1.6 TiB | 1.6 TiB (`df -k`: 1,716,503,352 KiB) |
| Encrypted vault used | empty at creation | 1,213,900 KiB (~1.16 GiB); external archive payloads total ~1.155 GiB |
| Moto shared storage | Not measured before this task | Read-only `adb shell df` measured 14,091,212 KiB (~13.44 GiB) free; below the 20 GiB warning. No Moto data or settings changed. |

Temporary restore trees consumed roughly 2.4 GiB transiently on the external vault and were removed. No internal large temporary artifacts were created; no production or user artifacts were removed. The Mac’s reported free space declined from 9.4 GiB at the prior closeout (7.7 GiB at this work's pre-archive refresh) to 4.7 GiB, despite archive writes and temporary verification trees residing on the external disk. The cause is not established; actual APFS allocation can differ from nominal sizes. It was below the 10 GiB large-build threshold throughout this work, so no build was run. External capacity remains ample. The Moto check used read-only `adb devices`/`df`; the first sandboxed ADB attempt failed to start its host daemon, then the approved elevated read-only check succeeded. Final `mount` confirms the encrypted vault is detached and the external HDD remains mounted.

## Future use and unresolved items

The permanent external destination and fail-closed write checks are now recorded in `AGENTS.md` and `docs/MILESTONE_ACCEPTANCE_PROCEDURE.md`. Keep active source/dependencies/builds on the internal SSD. Use the encrypted vault for completed milestones and inactive artifacts; never fall back to plaintext HFS+ or an unmounted `/Volumes` path. Preserve the original source artifacts until the owner reviews the exact removal table above. Do not begin 6C.2 until storage consolidation/removal proposals have been reviewed.
