# Milestone 6.0A.1 — Storage Optimization and Release Retention

Checkpoint tag `checkpoint-offgrid-feature-complete` and branch `backup/offgrid-feature-complete` both point to `49c0eea21a043e536d488483782e99be85b1b4c6`; production revision remains `d29d3cb`. Existing untracked user documents were preserved.

## Retention policy

- Keep active production release and one previous known-good application release, plus the current production runtime and its configuration.
- Keep native inference binary versions paired to the releases that require them; retain the prior engine until managed rollback is validated.
- Treat Kolibri runtimes and database migration snapshots as a separate recovery set. Retain pre-migration DB/config/content snapshots and the prior compatible runtime until restore is verified. Never prune by version number alone.
- Keep at least one verified recent database backup plus a second periodic backup on separate storage. Retention must be age/count based and restore tested before pruning.
- Keep deployment archives only while their checksum/provenance and corresponding rollback release are retained; inventory first.
- Keep developer checkouts separate from production. Retain the current checkout and explicitly named milestone checkpoints; prune only after reference checks.
- Package caches may be trimmed only as individually identified caches, with offline reinstall implications disclosed.
- Temporary staging is eligible only after successful deployment, recovery window expiration and ownership verification.

## Utility and tests

`scripts/storage-retention.sh` is a Termux-compatible inventory-only utility. Dry-run is the only implemented mode. It prints exact candidate path and `du -sk` size, refuses symlinks/unresolved paths, flags hard links and process command-line references, and marks NOMAD_HOME, user data, backups, default runtime and candidate runtimes as protected. `--delete` exits 3 without changing files. Cleanup remains intentionally unavailable until a specific manifest is approved and deletion behavior is implemented against that exact manifest.

`bash scripts/test-storage-retention.sh` passed disposable fixtures for dry-run output, symlink refusal, destructive-mode refusal and fixture content preservation. `bash -n` and `git diff --check` passed. No production paths were changed.

## Physical verification on December 17, 2026

Foreground Termux wrote a nine-byte test file in Downloads. A separate capture script used ordinary Bash redirection with overwrite protection. The inventory utility at `961b86c` ran unchanged.

```bash
bash /sdcard/Download/storage-retention.sh --dry-run > /sdcard/Download/offgrid-storage-inventory.txt 2>&1
```

The command exited successfully. Termux completed `ls -l`, `wc -l` and `head -5` before writing a completion marker. ADB confirmed 10,394 bytes and 161 lines. The Mac copy contained the runtime header, 79 sized paths with 79 review actions, one protected alias and one protected overlap. The 76 physical release directories total **7,634,549 KiB (7.281 GiB)**. The three other sized paths were the two caches and the candidate. The alias contributes no duplicate target allocation.

Separate read-only captures checked the Termux user's visible process working directories, command lines and open descriptors, shell and launcher files, runtime config references, backup shell scripts, home aliases, release trees and production tree. The supplemental checks used the same redirection method. Counts are point-in-time evidence. Android process visibility, uninspected scripts, external tooling and dormant recovery instructions can limit reference detection.

## Production and recovery dependencies

- The production alias `~/nomad-src-5h4c-a92ceb4` resolves to `~/nomad-src-ai-4e4-d29d3cb`. Three processes referenced the target. Preserve the alias, target, previous production `~/nomad-src-ai-m4e-2505363`, and the pre-switch 5H.4C release.
- **Keep `~/nomad-src-rb6-9fdab0d` intact.** Its 793,607 KiB dependency installation serves 40 release trees, including current and previous production, plus three Kolibri backup trees. Both pre-upgrade snapshots reference it via `app-release/admin/node_modules`. The beta trial references it via `app-release-beta1/admin/node_modules`. These backups depend on files outside their own directories.
- Keep `~/nomad-src-m2b-0401f53`. Its 734,914 KiB dependency installation serves another 30 historical releases. The other two physical dependency installations have no observed incoming references. Two release directories lacked an admin dependency tree.
- Preserve all of `~/nomad-m2b`, the private runtime configuration, shared Termux prefix, authorized storage and personal content. Retain every backup and all three Kolibri environments. The [upgrade record](MILESTONE_5H4H_KOLIBRI_PRODUCTION_UPGRADE.md) identifies the original verified snapshot. The migration recovery set needs compatible software, databases, configuration and content together. This check did not rehearse restoration.
- The prior native engine artifact `~/nomad-m2b/backups/native-ai/llama-server-termux-9701e3bedb96.bin` exists (4,136 logical bytes). Preserve it and the Termux package environment. Its small size warrants checking external dependencies before relying on it for recovery. Executability was not tested.

## Approval manifest

The [full manifest](6_0A1-retention-manifest.csv) lists absolute paths and allocated KiB. Paths below use `~` for `/data/data/com.termux/files/home`. Only the four individual rows below are proposed. No approval or removal has occurred.

| Group | Exact target | KiB | Effect |
| --- | --- | ---: | --- |
| A | `~/nomad-src-5h4h4-514b3ca` | 4 | Confirmed empty staging directory. Keep its distinct `-release` sibling. |
| B1 | `~/nomad-src-m2b/admin/node_modules` | 753,463 | Historical local installation. Rebuilding that checkout offline would require a preserved dependency copy. |
| B2 | `~/nomad-src-m2b-8738e9e/admin/node_modules` | 734,892 | Same trade-off. Preserve the enclosing release and its build. |
| B3 | `~/nomad-ai-candidate-v120/llama-server` | 12,920 | Matches managed SHA-256 `f7895ad85ae9c0f3454b726a7a7db00bb79afea0c49f417443199ccef4e4067d`. The isolated candidate runner would need a new copy. Preserve the benchmark executable and log. |

A offers 4 KiB. B offers up to 1,501,275 KiB. Combined ceiling **1,501,279 KiB (1.43 GiB)**. No multiply linked files or outbound symlinks were observed in either proposed package provider tree or the candidate runtime. The managed executable is separate. Package contents were not compared byte for byte. B requires acceptance of the development trade-off and confirmation that local package edits and independent restoration of those installations are unnecessary.

Before acting on an approved row, recheck the literal path, owner, size, links, open references and recovery role. Confirm A remains empty. For B verify the package contents against their installation records or the binary against the managed hash. Any change, unresolved ownership or reference blocks removal. Never expand approval to a parent or wildcard.

**C retains production and recovery with zero proposed savings.** The five protected physical releases account for 1,915,450 KiB. The CSV includes the live alias, backups, service environments and preservation copies. Other production state, storage assignments, credentials, models, content and user documents remain protected regardless of listing.

**D retains unresolved paths with zero proposed savings.** The 70 remaining nonempty release parents account for 5,719,095 KiB including B1 and B2. No whole nonempty release is proposed. Keep mixed caches, default runtime, historic installation logs, diagnostic directories, and [the 1,317 staging members](5H4H4-staging-inventory.csv) with uncertain prior ownership. The latter's earlier upper bound was 50.6 MiB. The 3,712,509 KiB `~/nomad-ai-benchmark` workspace belongs to the historical benchmark script. Its `models/` subtree contains four singly linked GGUF files (logical bytes below). No duplicate-content claim is made.

| File under `~/nomad-ai-benchmark/models/` | Bytes |
| --- | ---: |
| `qwen05-q4km.gguf` | 491400032 |
| `qwen15-q4km.gguf` | 1117320736 |
| `qwen30-q4km.gguf` | 2104932768 |
| `nomic-embed-q4km.gguf` | 84106624 |

### Reading the manifest

Parent allocations include children. Never sum the entire CSV. A dependency column holds either allocated KiB or a home-relative link target. Build sizes are included in the release. Blank cells mean unmeasured or inapplicable. External links resolve outside the tree being counted. State hits count names such as `.env`, `.git`, `storage`, `uploads` and selected database/model/archive suffixes. Hits indicate review needs and cannot establish user-data ownership. Shared Downloads capture scripts and outputs remain on the device outside the proposal.

No deployment, cleanup, service restart, model execution, Kolibri change or rollback occurred. The inventory utility and previously tested fixtures were unchanged.
