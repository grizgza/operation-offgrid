# Milestone 6C.1D — Verified Source Retirement

**Status: CONDITIONAL PASS — the exact approved Groups A–C sources were retired after all safety gates passed.** The owner manually entered the vault passphrase and confirmed it mounted. The encrypted writable APFS vault and all archived payloads were revalidated before deletion. All 15 approved local paths are now absent; no paths outside the approved manifest were removed. The expected gross allocation was about 5.96 GiB, but no increase in available Mac space was measured after any group. A purgeable local Time Machine snapshot is a plausible reason deleted blocks remain retained, but exact block retention was not proven. No snapshot was deleted.

## Preflight and source revalidation

- Current branch/revision at start: `modernize-termux` / `2d4ea42`.
- The external HDD was mounted read/write at `/Volumes/5TB HDD`, HFS+ and unencrypted. The owner manually unlocked `/Volumes/5TB HDD/Operation OFFGRID/Offgrid-Archive-Vault.sparsebundle`. `hdiutil info` reported `image-encrypted: TRUE`, `writeable: TRUE`; the APFS vault was mounted read/write at `/Volumes/OFFGRID Archive`.
- Before deletion, the three vault `SHA256SUMS.txt` manifests passed: all eight archive payload hashes matched. Every archive passed `gzip -t` and `bsdtar -tf`; both Android checksum sidecars compared byte-for-byte with their local originals. The five local Group A/B package archives also matched their recorded hashes.
- The source trees had no file modification times newer than 2026-12-20 00:00 EST; the pinned llama.cpp checkout was clean at `7b923e60af99239b876f33c192b736623ab573cf`. The previously verified A/B inventories, modes, links, and representative restores and C full restores were reused; no large extraction was repeated.
- Immediately before retirement, all 15 canonical paths were checked for expected type, no symlink/mount redirection, no open handles, and no active source-code references. Search covered `scripts/`, `admin/`, `src/`, `tests/`, and `package.json`. Production uses separate installations and did not reference these paths. Each path was removed individually after its checks, and all 15 were verified absent afterward.

## Independent encrypted-vault access

The owner confirmed manually entering the passphrase and successfully mounting the encrypted vault. `hdiutil info` independently confirmed the mounted image is encrypted and writable, and the APFS volume is read/write. The passphrase was not provided to the assistant or stored in terminal output, source, logs, documentation, or Git. No Keychain item was changed. After archive revalidation and retirement, the vault remains mounted; detach it when finished to protect data at rest.

## Exact approved scope and status

The candidate list remains exactly the verified 6C.1C removal manifest; no additional temporary path is in scope:

- Group A directories: `/private/tmp/offgrid-prod-package-aeb5a71`, `/private/tmp/offgrid-prod-package-aeb5a71-final`, `/private/tmp/offgrid-prod-package-aeb5a71-v2`.
- Group A archives: `/private/tmp/offgrid-prod-package-aeb5a71.tar.gz`, `/private/tmp/offgrid-prod-package-aeb5a71-final.tar.gz`, `/private/tmp/offgrid-prod-package-aeb5a71-v2.tar.gz`.
- Group B directories: `/private/tmp/offgrid-6a2-final.tar.gz.dir`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz.dir`.
- Group B archives and sidecars: `/private/tmp/offgrid-6a2-final.tar.gz`, `/private/tmp/offgrid-6a2-final.tar.gz.sha256`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz.sha256`.
- Group C: `/private/tmp/llama-v120-android-build`, `/private/tmp/llama.cpp-v1.2.0`, `/private/tmp/llama-v120-android-install`.

All 15 exact paths in the list above were retired. No Group D distributions, Group E browser profiles, caches, snapshots, user content, or unrelated temporary files were removed. The encrypted archive copies and project acceptance/recovery documents remain available. The vault index records the retirement paths.

The prior gross allocation estimate for the full manifest was about **5.96 GiB**. Actual available Mac space did not increase after Group A, B, or C. The final observed free-space change across the removal sequence was negative (see measurements below); the actual recovered capacity is therefore **0 GiB measurable**. No further cleanup is authorized or performed.

## Mac storage decline review

The targeted, read-only checks did not identify task-created internal archive/extraction files. Group C full verification trees and Group A/B representative extracts were on the external APFS vault and removed after the prior checks. This pass created no large temporary files and ran no builds. The approved local candidates were retired; their encrypted archive copies remain on the external vault.

Available Mac free space varied during the previous milestone. This pass started at 7,263,828 KiB, measured 7,212,124 KiB immediately before deletion, and declined during each group removal. Subsequent readings continued to fluctuate: 6,750,912 KiB after vault detach, 5,222,888 KiB before documentation commit, and 5,180,580 KiB after commit/push (~4.94 GiB). Targeted APFS inspection found the local Data snapshot `com.apple.TimeMachine.2026-12-20-095932.local` and reported `Purgeable: Yes`; it was created before these deletions and can retain prior Data-volume blocks. This makes snapshot retention a plausible explanation for the lack of immediate free-space recovery, but the exact candidate extents were not attributed. A separate macOS update snapshot is on the system volume. APFS also showed an 11.8 GB VM volume and a Time Machine destination at 89.4% of quota. No snapshots, caches, VM data, or unrelated files were changed. No task-created internal staging or extraction files were found. Mac free space is below 10 GiB; no large build or installation was run.

## Storage closeout

| Measurement | Before removal | After removal |
|---|---:|---:|
| Mac internal free space | 7,263,828 KiB at preflight (7,212,124 KiB immediately before Group A) | 7,159,816 KiB immediately after Group C; 6,750,912 KiB after vault detach; 5,180,580 KiB (~4.94 GiB) after final commit/push |
| External HDD free space | 1,716,586,072 KiB | 1,716,582,592 KiB after final vault detach |
| Encrypted APFS vault free space | 260,589,132 KiB | 260,589,128 KiB |
| Moto shared free space | 14,033,424 KiB, read-only ADB | 14,030,968 KiB, read-only ADB; no device changes |
| Source artifacts removed | 0 | 15 exact paths, Groups A–C only |
| Temporary artifacts removed in this pass | 0 | 0 |

| Group | Mac available before group | Immediately after group | Observed change |
|---|---:|---:|---:|
| A | 7,212,124 KiB | 7,198,448 KiB | −13,676 KiB |
| B | 7,198,448 KiB | 7,191,592 KiB | −6,856 KiB |
| C | 7,191,592 KiB | 7,159,816 KiB | −31,776 KiB |

No Moto or production state was changed. No unrelated temporary artifacts were removed. The external vault was detached after the index update and archive checks; the external HDD remains mounted. The owner can reopen the vault with the passphrase to inspect it. Moto free space remains below the 20 GiB warning threshold. The Mac’s free-space reading fell despite source retirement; the Data snapshot is purgeable and was preserved. Do not delete snapshots or other files without separate approval. Do not begin 6C.2A until this storage closeout is reviewed.

## Next gate

Retirement is complete for the authorized exact Group A–C list. The next action is review of this storage closeout; any further cleanup, including snapshot removal or Group D/E items, requires a separate exact-path proposal and approval.
