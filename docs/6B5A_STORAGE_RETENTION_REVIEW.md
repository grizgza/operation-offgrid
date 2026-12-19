# 6B.5A — Storage and Retention Review

Read-only Moto inventory captured in foreground Termux on 2026-12-19. No artifact was deleted, moved or overwritten. This is a proposal manifest only. The permanent storage rules in `AGENTS.md` and `docs/MILESTONE_ACCEPTANCE_PROCEDURE.md` remain in force.

## Capacity and task footprint

| Volume | Before | After | Notes |
|---|---:|---:|---|
| Mac development volume | 14.84 GiB free, previously captured, rounded | 14,597,832 KiB free in final `df -Pk` (~13.92 GiB) | Below 20 GiB; no large build was initiated. Reused existing `admin/node_modules` and `admin/build`. |
| Moto internal/shared (Termux userdata) | 14,149,644 KiB (~13.49 GiB) | 14,149,620 KiB (~13.49 GiB) | Below 20 GiB warning, above 10 GiB floor. Same underlying volume aliases; do not sum. |
| Moto microSD `FF72-BBDE` | 53,783,680 KiB (~51.26 GiB) | 53,783,680 KiB | No changes. |

This task added the compatibility planner, helper/test, and documentation to the checkout. Reused `admin/build` increased from 32,016 KiB to 35,592 KiB (+3,576 KiB). No package manager install/cache changes occurred. Device inventory helper plus captured output are about 103 KiB logical in shared Downloads; retained as evidence. The small `df` changes can be affected by concurrent processes and do not establish per-file attribution. No cleanup was performed.

## Exact artifact classification

### Required retention (C)

| Path | Allocated/observed size | Dependency or recovery reason |
|---|---:|---|
| `/data/data/com.termux/files/home/nomad-m2b` | 10,661,444 KiB (~10.17 GiB) | Live production runtime, persistent DB/config/Redis/services/Kolibri/backups/run/bin. Includes production user and recovery data. |
| `/data/data/com.termux/files/home/nomad-src-ai-a35452f` | Included in 79-source aggregate; active path | Two Node process CWDs and accepted production deployment record. |
| `/data/data/com.termux/files/home/nomad-src-5h4c-a92ceb4` | 0 KiB allocated (alias) | Resolves to active production source. Preserve alias and target. |
| `/data/data/com.termux/files/home/nomad-src-rb6-9fdab0d/admin/node_modules` | 873,469 KiB (~852.999 MiB) | Active source dependency symlink provider. Removing breaks production. |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-6b3d-44ac931` | 5,942,631 KiB (~5.67 GiB) | Retained isolated upgrade/recovery evidence; do not assume old estimates supersede current measured allocation. |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-a12f-5c7d4e` | 4,112,973 KiB (~3.93 GiB) | Paired restore and 6B.3C acceptance evidence. |
| `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00` | 728,934 KiB (~712 MiB) | Active isolated runtime with Node and Redis; do not stop or remove. |
| `/data/data/com.termux/files/home/offgrid-6a2-acceptance` | 835,922 KiB (~816 MiB) | Isolated acceptance root with live `kiwix-serve`; retain. |
| `/data/data/com.termux/files/home/nomad-m2b/bin/llama-server` | 13,209,720 bytes | Production optimized inference engine; model data elsewhere in protected runtime. |
| `/data/data/com.termux/files/home/nomad-m2b/services/copyparty/copyparty-sfx.py` | 1,208,903 bytes | Production Copyparty process/runtime. |
| `/data/data/com.termux/files/home/storage/external-1` | Alias, not additive | Removable-volume user content and offline resources; not recursively scanned. |

Production database `nomad-m2b/data/nomad.db` was 47,775,744 bytes, with WAL 20,632 and SHM 32,768 bytes; read-only integrity was `ok`, Adonis migration ledger had 33 rows. APP_KEY file exists at `nomad-m2b/config/app-key`, mode 0600; its contents and fingerprint are intentionally omitted. Backups under `nomad-m2b/backups` are protected; latest prior measured allocation is approximately 4.0 GiB. Do not delete based on aggregate size.

### Conditional future cleanup candidates (currently D; reconsider as B only after checks and separate approval)

**Current safe-to-remove estimate: 0 bytes.** No path meets the dependency, ownership, byte-identity and recovery proof needed to propose removal as safe now.

| Exact paths | Current measured amount | Why not currently safe; reclassification condition |
|---|---|---|
| `/data/data/com.termux/files/home/nomad-src-m2b`; `/data/data/com.termux/files/home/nomad-src-m2b-0401f53`; `/data/data/com.termux/files/home/nomad-src-m2b-8738e9e` | 766,404 KiB; 757,239 KiB; 757,197 KiB (2,280,840 KiB total, ~2.175 GiB) | Each contains `admin/node_modules`; no production CWD was observed, but rollback/archive references and exact package lock compatibility were not proven. Keep D until those checks establish a specific tree has no active or required recovery reference. |
| The exact `offgrid-android-arm64-*.tar.gz` and matching `.dir` paths enumerated below | Each archive 147–163 MiB; each extracted tree 727–759 MiB | Multiple versions may be unique installation/recovery artifacts. Keep D until manifest/hash and recovery references are mapped. |
| Exact `/data/data/com.termux/files/home/offgrid-prebuilt-*` and `/data/data/com.termux/files/home/offgrid-runtime-6a4*` paths enumerated below | About 4 KiB–742,174 KiB per root | Acceptance/recovery dependency has not been cleared; keep D until milestone evidence no longer depends on each path. |
| Downloaded package copies | `/home/storage/downloads/*`; exact duplicate copies may exist, but the present helper was scoped to runtime/deployment trees. | Do not infer duplicates from names. Need exact hash and recovery-reference check for each. |

These are proposals for a future review only. Do not move archives to microSD just to make cleanup appear safe: transfer, staged, executable and recovery paths have distinct trust and filesystem requirements.

### Required retention / protected (C)

All production DB/config/credentials/Redis data; active and previous known-good source releases; shared dependency provider; retained paired checkpoints and journals; Kolibri runtime/DB/content; AI model files and inference binary; maps, ZIM archives, ROMs/artwork, books/notes, translation packs, Plex-related configuration, storage registry, and all user files remain protected. Keep Termux npm cache for the planned offline recovery work.

### Unresolved ownership/dependencies (D)

| Path/family | Size/evidence | Disposition |
|---|---|---|
| `/home/offgrid-update-6b3a-20261218-unmarked-fixture` | 4 KiB | No runtime marker; unknown ownership. Preserve. |
| 79 `/home/nomad-src-*` entries | Current `du` aggregate 7,799,747 KiB (~7.438 GiB); includes active source, dependency provider, symlink alias and older trees | 79 path rows are preserved in [6B.4A exact source appendix](6B4A_STORAGE_RETENTION_REVIEW.md). This aggregate includes required paths and is not reclaimable space. Historical source identities, hardlinks, rollback dependencies and per-path archive references are not all established. |
| Other package/extraction directories, unknown Downloads, mixed cache, mounted removable content | Full names in captured inventory or previous 6B.4A report; ownership not fully resolved | Preserve pending per-path inventory/reference audit. Do not scan/delete user libraries indiscriminately. |

The following package/extraction entries are explicitly **D — unresolved and retained**, not cleanup approvals. Their exact recorded sizes are allocated KiB; each archive has a companion `.sha256` sidecar of 4 KiB unless stated otherwise.

| Exact path | KiB | Relationship / current disposition |
|---|---:|---|
| `/data/data/com.termux/files/home/offgrid-android-arm64-5j1-accdde5.tar.gz` | 147,024 | Package; preserve pending recovery reference audit |
| `/data/data/com.termux/files/home/offgrid-android-arm64-5j1-accdde5.tar.gz.dir` | 727,505 | Extracted package; preserve pending relationship audit |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final-secure.tar.gz` | 150,372 | Package; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final-secure.tar.gz.dir` | 731,246 | Extraction; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final.tar.gz` | 150,144 | Package; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-final.tar.gz.dir` | 731,230 | Extraction; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-release.tar.gz` | 150,212 | Package; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-release.tar.gz.dir` | 731,234 | Extraction; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v3.tar.gz` | 154,348 | Package; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v3.tar.gz.dir` | 741,736 | Extraction; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v4.tar.gz` | 154,316 | Package; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3-v4.tar.gz.dir` | 741,712 | Extraction; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3.tar.gz` | 162,748 | Package; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a3.tar.gz.dir` | 758,592 | Extraction; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a4a-85f4c82.tar.gz` | 147,060 | Package; preserve |
| `/data/data/com.termux/files/home/offgrid-android-arm64-6a4a-85f4c82.tar.gz.dir` | 727,521 | Extraction; preserve |
| `/data/data/com.termux/files/home/offgrid-6a4-pack` | 881,245 | Isolated pack/staging root; exact ownership/reference unresolved |
| `/data/data/com.termux/files/home/offgrid-6a4b-pack` | 881,289 | Isolated pack/staging root; preserve |
| `/data/data/com.termux/files/home/offgrid-6a4c-pack` | 881,285 | Isolated pack/staging root; preserve |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-final` | 731,637 | Extracted runtime/evidence; preserve |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-final-secure` | 731,665 | Extracted runtime/evidence; preserve |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-release` | 731,605 | Extracted runtime/evidence; preserve |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-test-v2` | 742,174 | Isolated test runtime; preserve pending acceptance linkage |
| `/data/data/com.termux/files/home/offgrid-prebuilt-6a3-test-v3` | 742,135 | Isolated test runtime; preserve pending acceptance linkage |
| `/data/data/com.termux/files/home/offgrid-runtime-6a4` | 731,663 | Isolated runtime; preserve pending acceptance linkage |
| `/data/data/com.termux/files/home/offgrid-runtime-6a4b` | 731,811 | Isolated runtime; preserve pending acceptance linkage |
| `/data/data/com.termux/files/home/offgrid-runtime-6a4c` | 731,870 | Isolated runtime; preserve pending acceptance linkage |

The transport package for 6B.4C is on microSD, outside these internal paths: `/storage/FF72-BBDE/Download/offgrid-6b4c-browser-candidate-e380522-offgrid-6b4c-build-overlay-e380522-v2.tar.gz`. It remains retained and was not modified.

The production runtime plus the two preserved 6B.3 recovery roots use about 19.77 GiB allocated, before active source/dependencies, other isolated runtimes and packages. That explains why package-only peak planning can understate cumulative retained use, but it does **not** establish attribution for any particular previous free-space decrease. The earlier 2.5 GiB estimate was a transaction peak estimate, not a cumulative artifact delta; the exact cause of the historical ~4.52 GiB net change remains unresolved. Current free space is the controlling preflight value.

## Threshold assessment and cleanup proposal

Moto currently has about 13.49 GiB free, 6.51 GiB below the 20 GiB target and 3.49 GiB above the 10 GiB hard stop. Mac has about 13.90 GiB free. Reaching 20 GiB on the Moto would require reclaiming at least 6.51 GiB; known candidates cannot safely supply that amount because the largest source/runtime families have active, recovery, or unresolved dependencies. A 25 GiB target is not safely achievable from this evidence. **No cleanup is authorized or performed.** Do not start large installations/downloads below 10 GiB without explicit approval; include archive, extraction, staging and rollback copies in future peak estimates.

| Cleanup class | Proposed paths | Reclaimable estimate now |
|---|---|---:|
| A — safe after approval | None established | 0 |
| B — optional trade-off | None classified at this time. Some D paths above may be reconsidered only after exact reference/hash audit and separate approval. | 0 counted |
| C — retain | Production, content, recovery, current dependencies, active isolated acceptance roots | 0 |
| D — unresolved | Unmarked fixture, historical source trees, caches, user Downloads and removable content | 0 |

## Continuation checklist

For any later cleanup request: produce a per-path `du`, `realpath`, symlink/hardlink, active process, supervisor config, archive/package hash, checkpoint pairing and current-release reference record. Present an exact manifest and savings estimate, seek approval, then revalidate each path immediately before destructive action. Fail closed on uncertainty. Storage measurement/cleanup is part of each milestone closeout; no automatic cleanup is permitted.
