# OFFGRID v1.0.1 Retro Games library performance

## Scope and result

Maintenance against the v1.0.0 application baseline. The signed v1.0.1 candidate passed isolated Moto validation. Production remains on v1.0.0 and the v1.0.0 tag is unchanged. Production activation requires separate approval.

## Findings and changes

The previous first listing waited for recursive filesystem discovery, sidecar searches and SQLite reconciliation. Repeated navigation could trigger the same work. Listing already used SQLite, but did not consistently use indexes matching its sort and filter combinations. The library is plain browser JavaScript, so there is no React render cycle to optimize.

- Read the persisted index immediately and schedule a single background scan. Reconcile only after an accessible root was scanned successfully. Preserve game IDs, favorites, history and existing artwork associations when storage disconnects.
- Cache directory entries by modification time, with a five-minute expiry and bounded directory count. Recheck ROM metadata without reading ROM contents, skip unchanged database writes, and force a fresh scan on manual rescan. Sidecar lookups share directory listings.
- Add browse, console, favorite and recent indexes and keyset cursors. Existing offset requests remain supported. Search remains a substring query and may scan matching index entries.
- Cache recent pages in memory, cancel superseded requests and prefetch one page. Restore navigation and scroll state on return. Reconcile while the library is visible and indicate when a refresh is needed.
- Prioritize the first visible covers and lazily load the rest. Artwork keeps its original file and uses private HTTP caching and a weak ETag. No derivative image pipeline or disk thumbnail cache was added.
- Bundle the six supplied 256 × 256 WebP console placeholders, with shared versioned URLs and private immutable caching. Missing or unreadable artwork falls back to the console icon. Images use contain sizing in the existing card and list layouts. Existing artwork and manual matches take precedence.

## Local measurements

Node 24.24.0 on macOS ARM64, synthetic small ROM files on the internal filesystem, one run per size. Timings are backend calls in milliseconds, not browser paint times. The baseline cold call populated the index before returning; the new empty-index call returns zero games while discovery continues. An indexed reopen measures a new instance against an already populated database.

| Games | Old cold | New first response | New scan complete | Indexed reopen | Old / new warm |
| --- | ---: | ---: | ---: | ---: | ---: |
| 500 | 513.6 | 1.0 | 209.7 | 1.5 | 0.5 / 0.4 |
| 2,000 | 1,935.8 | 0.2 | 505.5 | 1.5 | 0.9 / 0.6 |
| 10,000 | 11,017 | 0.5 | 3,110.7 | 12.3 | 3.5 / 2.0 |

| Games | Console old / new | Search old / new | Next page old / new | New incremental scan | New forced scan |
| --- | ---: | ---: | ---: | ---: | ---: |
| 500 | 0.3 / 0.3 | 0.5 / 0.3 | 0.4 / 0.3 | 96.9 | 107.5 |
| 2,000 | 0.7 / 2.5 | 0.9 / 0.8 | 0.9 / 0.6 | 721.8 | 700.5 |
| 10,000 | 2.7 / 1.5 | 3.5 / 2.8 | 3.6 / 1.6 | 2,049.8 | 3,448.1 |

New scan CPU time was 119, 248 and 1,341 ms respectively. Process RSS after each fixture was 188, 211 and 210 MiB, including the benchmark process and earlier fixtures. Baseline RSS was 189, 150 and 123 MiB under a different benchmark sequence, so these are not controlled memory comparisons. Query plans used the new browse, console, favorite and recent indexes. Raw results and plans are in [the benchmark evidence](evidence/retro-library-performance-v1.0.1.json).

## Verification

Typecheck and 22 focused EmulatorJS tests passed after the physical scan correction. Tests cover nonblocking deduplication, cursor ties, incremental changes, disconnected storage, preserved favorites, artwork matching, path containment and the player. A disposable local Chrome harness rendered all six supplied icons and a separate existing-cover example in both light and dark themes, with 256-pixel natural widths and contain sizing. The harness used synthetic API responses.

The earlier local harness used synthetic responses. Physical Moto results are recorded below. iOS/LAN behavior remains untested. The sub-second paint and sub-300 ms cached navigation goals are not established by backend timings.

## Storage

The six bundled icons total 87,268 bytes. SQLite indexes add database space depending on library size; no persistent image derivatives are created. Synthetic fixtures and temporary Chrome profiles were removed after verification. No retained artifacts or user content were cleaned up.

Mac available space was 30.01 GiB at the first recorded check and 26.45 GiB at the final device check. The 3.56 GiB decrease is unattributed and cannot be assigned to this task from these measurements. Moto read-only final readings were 13.34 GiB internal and 51.04 GiB microSD; the preceding recorded internal reading was 13.37 GiB. These were the initial development measurements. Internal free space is below the 20 GiB warning threshold. No production deployment, restart or release-tag change was performed.

## Physical Moto acceptance

The isolated runtime used 2,406 synthetic games and 551 existing games from read-only storage assignments. Production ROMs, artwork, saves and assignments were not changed. The first physical run exposed repeated artwork discovery during scans. The correction in `14c660c` batches directory lookups and skips unchanged artwork during incremental scans, with a periodic refresh for external changes.

| Check | Result |
| --- | --- |
| Empty-index first opening | Shell 111 ms, first card 682 ms, scan completed by 2,118 ms |
| Indexed opening / reopening | 628 / 559 ms |
| Console switching / search / sort and filter | Passed, including deliberate settling and debounce delays in the harness |
| Pagination and scrolling | 96 cards after loading the next page |
| Artwork and placeholders | Existing cover loaded; all six WebP icons decoded at 256 px with contain sizing |
| Themes | Light and dark rendered with the expected background and placeholder sizing |
| Gameplay return | Existing read-only ROM reached the player and returned to the library |
| Full rescan / disconnected fixture / reconnected fixture | 4.56 / 1.26 / 4.55 seconds |
| Favorites and history | Favorite restored after reconnect; recent entry retained |
| Browser network | No failed or external requests observed; external requests were blocked by the test harness |
| Resource use | Web process peak RSS 170,660 KiB and 9.01 CPU seconds over 11.08 seconds of scan tests |

The disconnected test renamed only the synthetic fixture directory. It did not unmount the real card. The browser network restriction exercised local-only requests without changing device radios. Physical radio-off behavior, sustained gameplay and iOS/LAN browser behavior were not verified. Browser timings include automation overhead and are single-run observations. See [physical evidence](evidence/retro-library-physical-v1.0.1.json).

## Signed production candidate

| Item | Value |
| --- | --- |
| Source | `3a9bd838cfa97c404f3c8becd44e483dbbc8450c` |
| Application | `14c660c6db171b9a2208a8df8a01fe3b390af7e6` |
| Tooling | `64cd0c3fa117fe4e34fb84da116945017fcde55d` |
| Archive | `dist/6b-final/offgrid-managed-3a9bd83-to-14c660c-v1.0.1.tar.gz` |
| Size | 153,202,090 bytes |
| SHA-256 | `76fc2fa5b9bff91ff762c04425381725cd9a5a4691e5b45b229eb190fe23289e` |
| Signing fingerprint | `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af` |

The Android native dependency tree came from the authenticated v1.0.0 envelope. The app build and pinned managed-upgrade tools were replaced from the revisions above. The signed inventory has 58,581 files and 59 symlinks. The production key remained in the encrypted vault. The managed driver binds the source supervisor fingerprint, source/target identities and production trust namespace. The database schema version and ledger remain unchanged during the managed upgrade. The app creates additive browse indexes idempotently; the accompanying migration also uses `IF NOT EXISTS`.

The exact envelope passed isolated managed preparation, full signed inventory verification, checkpoint verification, invalid-transaction rejection and activation. Preparation took 102.025 seconds and isolated activation took 34.186 seconds, including verification and checkpoint work. The target returned HTTP 200, SQLite integrity passed, the 33-row ledger and APP_KEY remained intact, and production stayed healthy on `3a9bd83`. Focused managed-driver tests passed 14/14. The isolated services were stopped.

## Storage and activation gate

Moto validation started with 13,846,306,816 bytes free. The measured minimum was 12,386,545,664 bytes, a peak reduction of 1,459,761,152 bytes (1.36 GiB). Allow **1.80 GiB** incremental space for a fresh production staging, signed package retention and paired checkpoints. The manifest requires 1.5 GiB plus a 16 MiB safety margin. Recheck live capacity before activation. The 20 GiB warning applies.

Expected interruption is approximately 30–60 seconds based on the isolated activation, not a measured production outage. No production service was interrupted. A fresh paired database/configuration checkpoint, live identity and trust checks, and explicit production activation approval are required. Preserve the previous release and all recovery checkpoints.

The task-created Retro Games fixture was retired after evidence capture, recovering 392,812,544 allocated bytes. The stopped isolated managed-validation environment and its paired recovery evidence remain retained at `$HOME/offgrid-v101-managed-validation-64cd0c3` in Termux. The verified transport duplicate was removed after validation. The task-created Mac build tree was removed, recovering 130,555,904 allocated bytes; the signed distributable remains in `dist/6b-final`.

Final available space was 12,636,816 KiB (12.05 GiB) on Moto internal storage, 53,520,896 KiB (51.04 GiB) on microSD and 26,834,492 KiB (25.59 GiB) on the Mac. The initial readings were 13,990,048 KiB, 53,520,896 KiB and 28,092,424 KiB respectively. The lowest observed Moto reading was approximately 11.54 GiB. The Mac free-space change includes other filesystem activity and cannot be attributed entirely to this task. At the final Moto reading, the conservative 1.80 GiB activation allowance would leave approximately 10.25 GiB.

## Production deployment

The authorized managed upgrade from `3a9bd83` to `14c660c` completed successfully. The exact signed archive and tooling identities are recorded above. Transaction `14b7ca47e91d487ebcc0f1f52998c627` completed with both paired checkpoints verified. The previous managed release, legacy installation and recovery artifacts were retained.

| Measurement | Production result |
| --- | --- |
| Preparation | 99.024 seconds |
| Activation command | 69.137 seconds |
| Managed stop to healthy upper bound | 34.423 seconds |
| Total guarded operation | 186.736 seconds |
| Internal free before / minimum / after | 6,051,332,096 / 4,494,872,576 / 4,656,451,584 bytes |
| Peak incremental allocation observed | 1,556,459,520 bytes (1.45 GiB) |
| Authorized incremental limit | 1.80 GiB |

Production returned HTTP 200 for health and Home over USB and Wi-Fi. The active process and release pointer matched `14c660c`. SQLite integrity was `ok`, schema and the 33-row migration ledger were unchanged, and the application key, configuration and all 13 authorized storage roots were preserved. The 28-table comparison found only `installed_resources` changed; no critical user-data tables changed. Optional service presence and process availability were unchanged. The production launcher status passed after its release pin was updated.

The Moto's Wi-Fi address during verification was `172.20.10.10` on the iPhone hotspot. Direct Mac HTTP access passed there. This does not establish connectivity on the original home network. Storage remains below the 10 GiB warning threshold. No cleanup or rollback was performed.

**Decision** — Production deployment PASS. Physical browser acceptance limitations described above remain open; no additional physical radio or iOS tests were performed.

## Placeholder layout refinement

Console placeholders now occupy the full artwork width and are centered with
contain sizing. The card information retains the title, console, storage, size,
Favorite and Details controls. Existing cover art still takes precedence.
Missing or unreadable placeholder assets show a neutral fallback. No WebP
assets, ROM metadata, artwork assignments or scan behavior changed.

Focused Retro Games tests passed 19/19. Desktop (1440 px) and mobile (390 px)
Chrome screenshots were captured in both themes with all six placeholders and
two read-only existing cover samples. The screenshots use an isolated local
page with synthetic library metadata and the actual card code and styles.
No production deployment was performed.

| View | Before | After |
| --- | --- | --- |
| Desktop light | [Before](evidence/retro-placeholder-before-desktop-light.png) | [After](evidence/retro-placeholder-after-desktop-light.png) |
| Desktop dark | [Before](evidence/retro-placeholder-before-desktop-dark.png) | [After](evidence/retro-placeholder-after-desktop-dark.png) |
| Mobile light | [Before](evidence/retro-placeholder-before-mobile-light.png) | [After](evidence/retro-placeholder-after-mobile-light.png) |
| Mobile dark | [Before](evidence/retro-placeholder-before-mobile-dark.png) | [After](evidence/retro-placeholder-after-mobile-dark.png) |

## Production layout refinement deployment

The layout and skipped-file notice changes were deployed as application
`6e9598abd22ae98ac1abacb841fa558ff673015c` using tooling
`6882f7e04cc3873f4ec3f7cdf6e4186482c34b2f`. The signed archive
`offgrid-managed-14c660c-to-6e9598a-layout.tar.gz` has SHA-256
`53a6e0470259cc5f97a21437b10aa7c6108b09e5adca2e20abafcc2be4529df9`.
The existing production signing identity was used in the encrypted vault.

The skipped-file count remains available in scan data and tests, but its
notice is no longer rendered. Inaccessible-storage warnings remain visible.
The deployed JavaScript was checked over USB. Home and health returned HTTP
200. SQLite integrity passed with the unchanged 33-row ledger, configuration
and 13 storage roots. Both paired checkpoints were verified and optional
services remained available. Only `installed_resources` differed in the
28-table comparison, with no critical user tables changed.

Preparation took 104.2 seconds and activation 68.1 seconds. The managed
stop-to-healthy upper bound was 33.9 seconds. Internal free space started at
4,631,236,608 bytes, reached 3,073,638,400 bytes and ended at 3,234,107,392
bytes. Peak incremental allocation was 1,557,598,208 bytes (1.45 GiB), within
the approved 1.80 GiB allowance. Storage remains below 10 GiB. No retained
artifacts were cleaned up.
