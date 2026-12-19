# 6B.4A — Storage Retention Review

**Inventory type:** read-only, foreground Termux inventory, December 18–19, 2026. **No artifacts were deleted, moved, or modified.** This report is a proposed cleanup manifest, not cleanup approval.

## Capacity snapshot

| Location | Before / observed | After / latest captured | Disposition |
|---|---:|---:|---|
| Mac development volume | 19 GiB available before work | 19 GiB at closeout (`df -h`); rounded by macOS | Below no project-specific warning threshold |
| Moto shared internal / Termux userdata | 18,766,768 KiB available at first inventory end (about 17.90 GiB) | 18,800,760 KiB at dependency inventory end (about 17.93 GiB) | **Warning: below 20 GiB.** Above 10 GiB. No large device install/download was performed. |
| Moto removable volume `FF72-BBDE` | 53 GiB available, 461 GiB total | 53 GiB in the captured inventory | Read-only mount inspection only; no recursive scan or changes |

Termux shared-storage aliases resolve to `/storage/emulated/0`, so Downloads/DCIM/shared are one volume and must not be added as independent capacity. `/storage/external-1` resolves under `/storage/FF72-BBDE/Android/data/com.termux/files`. No application/user content directory was changed. ADB could not start its local daemon in the restricted shell during this closeout (`could not install *smartsocket* listener: Operation not permitted`); the values above are the latest complete foreground-Termux captures, not a new live phone measurement.

On the Mac checkout after verification, `admin/node_modules` measured 781,440 KiB (763.1 MiB), the reused `admin/build` output measured 35,416 KiB (34.6 MiB), and root `dist` measured 818,564 KiB (799.4 MiB). `dist` ownership/purpose was not reclassified in this milestone and it was left untouched. No clean-before measurement exists for the reusable build directory, so the complete 35.4 MiB is not attributed to this task as incremental growth. These directories remain outside the cleanup manifest until individually classified.

## Protected and dependency-mapped artifacts

| Exact path | Measured allocated size | Dependency / recovery evidence | Classification |
|---|---:|---|---|
| `/data/data/com.termux/files/home/nomad-m2b` | 10,660,964 KiB (10.17 GiB) | Active production runtime; includes 4,127,196 KiB backups, 839,167 KiB Kolibri, database/config | **C — retain** |
| `/data/data/com.termux/files/home/nomad-src-ai-a35452f` | 81,605 KiB (79.7 MiB) | Three active Node process CWDs; production source; production symlink resolves here | **C — retain** |
| `/data/data/com.termux/files/home/nomad-src-rb6-9fdab0d` | 873,469 KiB (853.0 MiB) | Provides `admin/node_modules` reached by active source via symlink | **C — retain** |
| `/data/data/com.termux/files/home/nomad-src-5h4c-a92ceb4` | 0 allocated by `du` | Symlink to active `nomad-src-ai-a35452f`; don’t remove the link as part of source cleanup | **C — retain** |
| `/data/data/com.termux/files/home/nomad-src-m2b` | 766,404 KiB (748.4 MiB) | Contains a separate `admin/node_modules` copy; no production CWD observed, but possible recovery use | **D — unresolved** |
| `/data/data/com.termux/files/home/nomad-src-m2b-0401f53` | 757,239 KiB (739.5 MiB) | Separate dependency copy; no production CWD observed, recovery role not fully mapped | **D — unresolved** |
| `/data/data/com.termux/files/home/nomad-src-m2b-8738e9e` | 757,197 KiB (739.5 MiB) | Separate dependency copy; no production CWD observed, recovery role not fully mapped | **D — unresolved** |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-6b3d-44ac931` | 2,341,056 KiB (2.23 GiB) | Marker and descriptor agree on isolated runtime identity; completed 6B.3D transaction, previous release and checkpoint retained | **C — retain as acceptance/recovery evidence** |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-a12f-5c7d4e` | 4,112,973 KiB (3.92 GiB) | Marker/descriptor agree; 6B.3C paired restore, pre-restoration evidence, recovery transactions and checkpoints | **C — retain as acceptance/recovery evidence** |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-unmarked-fixture` | 4 KiB | No runtime marker; ownership/contents unclear | **D — unresolved; do not touch** |
| `/data/data/com.termux/files/home/nomad-ai-candidate-v120` | 18,700 KiB (18.3 MiB) | Optimized inference candidate; provenance/recovery significance not fully revalidated in this pass | **C — retain pending separate AI/runtime disposition** |
| `/data/data/com.termux/files/home/.npm` | 707,854 KiB (691.3 MiB) | Termux package cache; potentially recreatable, but package/cache identity and active install needs not enumerated | **B — optional cleanup candidate after approval and cache-specific check** |
| `/data/data/com.termux/files/home/.cache` | 113,472 KiB (110.8 MiB) | Mixed-purpose cache; exact contents/ownership not classified | **D — unresolved** |
| `/data/data/com.termux/files/home/storage/downloads` (`/storage/emulated/0/Download`) | 3,609,306 KiB (3.44 GiB) | Shared user download volume; 527 OFFGRID/NOMAD-named entries scanned. Most unique archives/scripts/logs and user files have no proven replacement | **D — preserve; no blanket cleanup** |
| `/data/data/com.termux/files/home/storage/external-1` | Alias, not additive | Removable volume; existing category content includes intentional offline libraries/media; not recursively inspected | **C — preserve user content** |

Production process inspection found PIDs 3610, 3743 and 4009 with CWD under the active source. Redis and Copyparty were under the production runtime. No isolated runtime process CWD was found in this inventory, and the prior accepted milestone evidence records them stopped by their supervisor. This does not establish that any retained checkpoint or runtime is disposable.

## Approval-ready proposals

### A. Potentially safe after explicit approval

| Exact path(s) | Size | Reason / checks still required | Potential recovery |
|---|---:|---|---:|
| Keep one copy; consider removing `/data/data/com.termux/files/home/storage/downloads/offgrid-6a1-a35452f.tar.gz` **or** `/data/data/com.termux/files/home/storage/downloads/offgrid-5j4a-a35452f-android.tar.gz` | Each 149,957,655 bytes (about 143.0 MiB); SHA-256 of both is `caf7fff8f0d5b2fbf2ca29626c9647587af7696bc9d62de4478318e6013c7411` | Byte-identical duplicate; retain the other verified copy. Before deletion, confirm neither path is referenced by an active install/recovery procedure. | About 143.0 MiB, once |

### B. Optional after approval; recovery/development trade-off

| Exact path(s) | Measured size | Condition | Potential recovery |
|---|---:|---|---:|
| `/data/data/com.termux/files/home/.npm` | 691.3 MiB | Only after enumerating cache contents and confirming no required offline package artifact is unique; clearing causes future package downloads. | Up to 691.3 MiB |
| Historical source snapshots listed in the appendix | Aggregate below | Select individually only after mapping each directory to Git revision, retained archive/recovery purpose, nested symlink/hardlink relationships and any configured scripts. Current/dependency roots listed above are excluded from deletion candidates. | Not additive to `/home` totals; upper bound is the unprotected historical subset, not a safe estimate |

The inventory counted 79 `nomad-src-*` entries, totaling 7,799,747 KiB (7616.94 MiB, 7.44 GiB). This includes the active source, its zero-block symlink alias, dependency provider, and three dependency-bearing roots that are not removable without additional checks. Therefore **7.44 GiB is not a reclaimable-space estimate**. No hard-link graph or exhaustive references scan was run, so historical directories remain unresolved rather than classified safe.

### C. Required retention

- Production runtime `/data/data/com.termux/files/home/nomad-m2b`, its DB, configuration, credentials, service data and backup tree.
- Active production source and production `current` alias, plus the source tree providing its dependency symlink.
- Existing previous/known-good releases and all paired migration/recovery snapshots.
- Both accepted isolated 6B.3C and 6B.3D runtimes, transaction journals, checkpoints, pre-restoration evidence and acceptance fixtures.
- Existing AI candidate until separately reconciled with the optimized production engine and recovery requirements.
- User models, conversations, embeddings, Plex media, Kolibri accounts/content/progress, Kiwix archives, maps, ROMs/artwork, books, notes, translations, user files and assigned removable-storage data.
- Unique downloaded archives or diagnostic evidence until their acceptance/recovery role and retained copy are confirmed.

### D. Unknown ownership or unresolved dependencies

- Unmarked 4 KiB update fixture.
- Mixed `.cache`, individual unique Downloads files, and source snapshots with unverified hard links, configured references or recovery roles.
- Three historical source roots with separate `node_modules` copies: sizes and process CWD were observed, but their per-revision rollback and archive references have not been fully traced.
- Temporary logs and inventory outputs remain evidence until an owner-approved evidence-retention decision.

## Source snapshot appendix — exact paths and allocated sizes

All entries below are preserved. Size is `du -sk` output from the Moto (KiB). The inventory captured immediate symlink metadata and active process CWDs, but did not compute hard-link relationships or prove each snapshot’s recovery role. Except for the active/dependency entries in the protected table above, classify each as **D pending exact reference/recovery check**, then optionally move an individually approved item to B.

| Exact Termux path | Allocated size | Disposition |
|---|---:|---|
| `/data/data/com.termux/files/home/nomad-src-059de9f` | 24,454 KiB (23.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5b2-23000c1` | 28,092 KiB (27.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5b2-23080bd` | 27,017 KiB (26.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5b3-73dc286` | 29,301 KiB (28.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5c3-5b7c471` | 27,576 KiB (26.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-0ac67b7` | 28,333 KiB (27.7 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-match` | 29,697 KiB (29.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-match-v2` | 27,744 KiB (27.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-match-v3` | 27,756 KiB (27.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-menu-fix` | 28,337 KiB (27.7 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5c3-artwork-menu-fix-final` | 28,620 KiB (27.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5d4-6896dae` | 38,800 KiB (37.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5f4-348d014` | 62,862 KiB (61.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5f4-9997309` | 62,862 KiB (61.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5f4-c21c937` | 56,711 KiB (55.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h2-3b486c2` | 83,171 KiB (81.2 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h2-c33c2db` | 83,179 KiB (81.2 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h2-d297c68` | 83,183 KiB (81.2 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h2-df88053` | 83,183 KiB (81.2 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4a-396862f` | 90,571 KiB (88.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4a-812a91d` | 90,571 KiB (88.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4a-d0c5623` | 90,571 KiB (88.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4a-d454464` | 90,571 KiB (88.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4a-d6161a8` | 90,571 KiB (88.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4b-8eb0427` | 91,374 KiB (89.2 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4c-a92ceb4` | 0 KiB (0.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4c-a92ceb4-pre-5h4h4-514b3ca-release` | 102,650 KiB (100.2 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4h4-514b3ca` | 4 KiB (0.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4h4-514b3ca-release` | 90,914 KiB (88.8 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4h4-748c995` | 52,609 KiB (51.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h4h4-f6d878a` | 92,990 KiB (90.8 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5h5c-6b9fe2c` | 88,370 KiB (86.3 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5i4-49e196a` | 71,397 KiB (69.7 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5n-2b23038` | 86,618 KiB (84.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5n-7de5349` | 86,618 KiB (84.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5n-af8f40e` | 86,618 KiB (84.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5n1-6c4b8a1` | 86,998 KiB (85.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-5n1-d712eb0` | 86,994 KiB (85.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-6e48352` | 24,466 KiB (23.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-ai-4e4-0161b93` | 52,384 KiB (51.2 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-ai-4e4-0161b93-r2` | 93,602 KiB (91.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-ai-4e4-ba288f8` | 93,586 KiB (91.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-ai-4e4-d29d3cb` | 93,602 KiB (91.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-ai-a35452f` | 81,605 KiB (79.7 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-ai-f5137e5` | 83,593 KiB (81.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-ai-m4e-2505363` | 88,490 KiB (86.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-ai-model-d3a91f5` | 93,418 KiB (91.2 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-card-access` | 87,954 KiB (85.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-explorer-c9133a1` | 87,146 KiB (85.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-explorer-e48f159` | 87,146 KiB (85.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-file-sidebar` | 87,966 KiB (85.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-file-sort` | 87,950 KiB (85.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-format-57afdf1` | 87,638 KiB (85.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-format-8a3dcf2` | 87,638 KiB (85.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-format-dd5fb47` | 87,666 KiB (85.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-format-internal` | 87,666 KiB (85.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-kiwix-17c5ef1` | 87,114 KiB (85.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-kiwix-7852b89` | 87,098 KiB (85.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-kiwix-c4e87ec` | 87,098 KiB (85.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m2b` | 766,404 KiB (748.4 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m2b-0401f53` | 757,239 KiB (739.5 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m2b-8738e9e` | 757,197 KiB (739.5 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m2b-e79fd43` | 22,381 KiB (21.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m3-1c1c5c1` | 22,484 KiB (22.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m3-55512dc` | 22,544 KiB (22.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m3-5a52373` | 23,572 KiB (23.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m3-7f9b032` | 23,862 KiB (23.3 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m3-935cff1` | 23,576 KiB (23.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m3-e0d9b37` | 23,663 KiB (23.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m3-eabdcf6` | 23,576 KiB (23.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m4b-8369887` | 24,062 KiB (23.5 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m4b-lifecycle-fix` | 24,429 KiB (23.9 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m4c-1fe098a` | 24,234 KiB (23.7 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m4c-c147ae8` | 13,387 KiB (13.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-m4c-c147ae8b` | 24,238 KiB (23.7 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-map-8ceb5db` | 87,030 KiB (85.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-notes-9ff28cd` | 87,162 KiB (85.1 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-rb6-9fdab0d` | 873,469 KiB (853.0 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |
| `/data/data/com.termux/files/home/nomad-src-rb6-d307af0` | 82,525 KiB (80.6 MiB) | Snapshot identity / unique recovery role not fully mapped; retain pending explicit per-path approval |

## Cleanup result and next gate

No cleanup was authorized or performed, so actual reclaimed storage is **0**. No production services were restarted. The approval manifest contains one byte-identical archive proposal (about 143 MiB), a potentially reclaimable package cache (up to about 691 MiB), and historical source snapshots whose total is about 7.44 GiB but whose safe reclaimable subset is not yet known. Before any requested cleanup, present the selected exact paths and recheck target existence, checksums, current symlinks, hard links, active references, recovery copies, space, and expected loss. Do not delete a directory tree merely because it is old or inactive.
