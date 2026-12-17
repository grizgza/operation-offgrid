# Milestone 6.0A.1 — Storage Optimization and Release Retention

Checkpoint tag and backup branch both point to `49c0eea21a043e536d488483782e99be85b1b4c6`; production revision remains `d29d3cb`. Existing untracked user documents were preserved.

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

## Artifact map and proposed cleanup manifest

Sizes are from the accepted read-only storage audit; no new device traversal was possible in this execution. Paths below are Termux-home-relative and use the established `NOMAD_HOME=~/nomad-m2b`.

| Group | Exact path | Measured size | Dependencies / purpose | Proposed action and recoverable space |
| --- | --- | ---: | --- | --- |
| A — safe after approval | `~/nomad-src-*` individual inactive releases: **not yet path-enumerated** | Aggregate 7.3 GiB | Includes active release `~/nomad-src-ai-4e4-d29d3cb` (91.4 MiB), previous releases/builds, possible dependencies. Per-path process/link/reference and rollback mapping has not been established. | No entries qualify as safe yet. Estimated safely reclaimable: **0 GiB**. |
| B — optional trade-off | `~/.npm` | 690.8 MiB | Package cache; offline reinstall may need network. | Candidate only after package-cache validity review; up to 690.8 MiB. |
| B — optional trade-off | `~/.cache` | 110.8 MiB | Ownership mixed/uncertain. | Not eligible until contents are classified; upper bound 110.8 MiB. |
| B — optional trade-off | `~/nomad-ai-candidate-v120` | 18.3 MiB | Isolated optimized engine candidate; may be provenance/recovery material. | Preserve until binary provenance and production rollback dependency are verified; upper bound 18.3 MiB. |
| C — required retention | `~/nomad-m2b`, especially `data/`, `backups/`, `kolibri/`, `config/`, `bin/` | 10.19 GiB total; backups 3.94 GiB | Active runtime, databases, user content, model files, snapshots, configuration and managed binaries. | Retain. Savings: 0. |
| C — required retention | `~/nomad-src-ai-4e4-d29d3cb` | 91.4 MiB | Active production application source/release support. | Retain. Savings: 0. |
| C — required pending lineage | `~/nomad-m2b/backups/` | 3.94 GiB | Recovery snapshots; database/Kolibri contents not individually mapped. | Retain all pending manifest and restore validation. Savings: 0. |
| C — required pending runtime mapping | `~/nomad-m2b/kolibri/` | 0.807 GiB | Kolibri data and three venvs; exact active/legacy versions unresolved. | Retain all. Savings: 0. |
| D — unknown / unresolved | `~/nomad` | 0.45 MiB | Unused default runtime; may contain prior DB/config. | Preserve pending ownership review. |
| D — unknown / unresolved | `~/nomad-src-*` remaining 7.3 GiB aggregate | Included above | Release lineage, node_modules, backups and app references vary. | Do not remove until exact path inventory and active/reference checks are captured. |
| D — unknown / unresolved | 5H.4H accidental extraction paths (51 top-level paths) | Up to 50.6 MiB allocation | 1,317 archive members match staging archive, but preexisting/overwritten ownership is unknown. | Preserve; no cleanup approval requested for these. |

The measured headline 7.3 GiB is an aggregate, not a safe-to-delete estimate. Because the release directories have not been mapped individually on-device in this run, the actionable reclaim estimate is **0 GiB currently approved**. Do not add overlapping categories or infer recoverable size from aggregate upper bounds.

## Dependency findings and limits

Source inspection confirms OFFGRID resolves the managed inference binary from `$NOMAD_HOME/bin/llama-server` (with fallback candidates), and the production Kolibri service is managed under `$NOMAD_HOME/kolibri`; its runtime directories therefore remain protected. The audit identifies production data, backups, config and runtime directories as protected. The accepted audit measured source-release aggregate and candidate paths, but did not establish symlink/hard-link graphs or the exact per-release runtime references. The inventory script reports such findings when run in Termux; no artifact is classified redundant based solely on name or age.

The ADB device list is available, but direct ADB shell cannot read Termux-private app data. The previously established on-device Termux UI command workflow was not available to this shell invocation, so refreshed exact per-path enumeration and active process dependency checks remain a genuine limitation. This does not block the safe, non-destructive tool and fixture implementation; it blocks authorizing any deletion candidate. No cleanup, deployment, service restart, Kolibri modification or rollback occurred.

## Closeout

The inventory tool and tests are ready for review. Cleanup mode remains fail-closed. The next approval request should name specific paths and exact expected sizes only after the Termux inventory is run and recovery lineage is mapped. `PUBLIC_DOMAIN_EBOOKS_REPORT.md` and the other existing untracked documents were preserved.
