# Milestone 6C.1D — Verified Source Retirement

**Status: PARTIAL — retirement is blocked at the independent vault-access gate.** No candidate was deleted. The 6C.1C archive evidence remains valid; this pass rechecked local source identities and matched the local package hashes to the previously recorded vault hashes. However, the encrypted volume is detached, and an owner-entered `hdiutil attach -stdinpass` check is pending. The approved removal scope must not be executed until fresh vault access and its contents are revalidated.

## Preflight and source revalidation

- Current branch/revision at start: `modernize-termux` / `c561272`.
- The external HDD is mounted read/write at `/Volumes/5TB HDD`, HFS+ and unencrypted. The encrypted sparsebundle exists at `/Volumes/5TB HDD/Operation OFFGRID/Offgrid-Archive-Vault.sparsebundle`. The APFS vault is currently detached.
- All 15 exact Group A–C paths in the 6C.1C removal table still exist at their canonical `/private/tmp/...` locations. No candidate resolves outside its approved path.
- Current SHA-256 of the five local Group A/B package archives matches the values already recorded for the encrypted copies in 6C.1C. The two local Android sidecars contain the corresponding expected hashes. The source trees had no file modification times newer than 2026-12-20 00:00 EST. The llama.cpp checkout is still clean at `7b923e60af99239b876f33c192b736623ab573cf`.
- A current search found no references to these temporary paths in `scripts/`, `admin/`, `src/`, or `package.json`; current `lsof` output showed no open handles under the candidate paths. The 6C.1C dependency audit found no production reference. These checks must be repeated immediately before any authorized deletion.
- Existing 6C.1C archive inventories, metadata checks, representative recoveries, and Group C full restoration are reused. No large extraction was repeated. The archive volume is detached, so its checksum manifests and readability could not be rechecked in this pass.

## Independent encrypted-vault access gate

The prior Finder reopen did not visibly request the passphrase. To prove access without relying on cached Finder/Keychain state, the owner was asked to run this command in Mac Terminal and type the passphrase only at its hidden terminal prompt:

```sh
hdiutil attach -stdinpass "/Volumes/5TB HDD/Operation OFFGRID/Offgrid-Archive-Vault.sparsebundle"
```

`hdiutil` documents `-stdinpass` as reading a null-terminated secret from standard input and using `readpassphrase(3)` when stdin is a TTY. The command contains no secret and does not put it in shell history. Terminal automation was unavailable in this session; the owner’s completion/result is pending. No Keychain item was changed. If that command does not successfully mount the encrypted APFS volume, stop and retain all originals.

## Exact approved scope and status

The candidate list remains exactly the verified 6C.1C removal manifest; no additional temporary path is in scope:

- Group A directories: `/private/tmp/offgrid-prod-package-aeb5a71`, `/private/tmp/offgrid-prod-package-aeb5a71-final`, `/private/tmp/offgrid-prod-package-aeb5a71-v2`.
- Group A archives: `/private/tmp/offgrid-prod-package-aeb5a71.tar.gz`, `/private/tmp/offgrid-prod-package-aeb5a71-final.tar.gz`, `/private/tmp/offgrid-prod-package-aeb5a71-v2.tar.gz`.
- Group B directories: `/private/tmp/offgrid-6a2-final.tar.gz.dir`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz.dir`.
- Group B archives and sidecars: `/private/tmp/offgrid-6a2-final.tar.gz`, `/private/tmp/offgrid-6a2-final.tar.gz.sha256`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz`, `/private/tmp/offgrid-6a2-a35452f-android.tar.gz.sha256`.
- Group C: `/private/tmp/llama-v120-android-build`, `/private/tmp/llama.cpp-v1.2.0`, `/private/tmp/llama-v120-android-install`.

No Group D distributions, Group E browser profiles, caches, snapshots, user content, or unrelated temporary files were considered for removal. After independent mount, verify the three group manifests with `shasum -a 256 -c`, read each archive, and recheck source identity, references and open handles immediately before retirement. If any source or destination differs, skip that exact item.

The prior gross allocation estimate for the full manifest is about **5.96 GiB**. Actual APFS recovery may be lower due to snapshots, clones or shared blocks. Because no artifact was removed, actual recovery in this pass is **0 bytes**. The manifest remains subject to a final user confirmation immediately before permanent deletion.

## Mac storage decline review

The targeted, read-only checks did not identify task-created internal archive/extraction files. Group C full verification trees and Group A/B representative extracts were on the external APFS vault and removed after the prior checks. This pass created no large temporary files and ran no builds. The candidate source artifacts themselves remain in place.

Available Mac free space varied from about 4.6 GiB at the previous 6C.1C closeout to 9.4 GiB at this preflight, without cleanup. It measured 8,294,700 KiB (~7.9 GiB) during the pass and 8,010,604 KiB (~7.6 GiB) after the documentation push. This fluctuation means the earlier ~4.8 GiB drop is not attributable to the archive copies from available evidence. Read-only APFS inspection found one local Time Machine snapshot (`com.apple.TimeMachine.2026-12-20-095932.local`), a VM volume consuming about 11.8 GB, and a Time Machine destination at 89.4% of its quota. They are possible context, not a proven cause. No snapshot, cache, VM, or unrelated project data was changed.

## Storage closeout

| Measurement | Before | After this pass |
|---|---:|---:|
| Mac internal free space | 9.4 GiB (`df -h`) | 8,010,604 KiB (~7.6 GiB) after documentation push |
| External HDD free space | ~1.6 TiB | 1,716,586,072 KiB (~1.60 TiB) |
| Moto shared free space | ~13.4 GiB | 14,033,424 KiB (~13.39 GiB), read-only ADB |
| Source artifacts removed | — | 0 |
| Temporary artifacts removed in this pass | — | 0 |

No Moto or production state was changed. External vault remains detached pending the owner-entered passphrase check. No 6C.2A work should begin until this storage closeout and any future source-retirement result are reviewed.

## Next gate

After the owner confirms a successful fresh `-stdinpass` mount, revalidate the mounted image is the encrypted, writable APFS vault; verify all eight archive SHA-256 values and compare both Android sidecars with their originals; check archive readability; and repeat the exact path, reference and open-handle checks. Present the exact paths and expected recovery implications for final confirmation immediately before deletion. If the passphrase check is not completed or any gate fails, keep all originals.
