# OFFGRID v1.0.1 Retro Games library performance

## Scope and result

Development-only maintenance against the v1.0.0 application baseline. The production installation and release tag are unchanged. Local implementation and focused tests pass. Physical Android, LAN and iOS acceptance remains open.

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

Typecheck and 21 focused EmulatorJS tests passed. Tests cover nonblocking deduplication, cursor ties, incremental changes, disconnected storage, preserved favorites, artwork matching, path containment and the player. A disposable local Chrome harness rendered all six supplied icons and a separate existing-cover example in both light and dark themes, with 256-pixel natural widths and contain sizing. The harness used synthetic API responses.

Physical Moto Chrome and microSD scan speed, actual first visible artwork, real-library paint and scrolling, gameplay return, offline operation, and iOS/LAN browser behavior still need device validation. The sub-second paint and sub-300 ms cached navigation goals are not established by backend timings. No real ROM or artwork was modified.

## Storage

The six bundled icons total 87,268 bytes. SQLite indexes add database space depending on library size; no persistent image derivatives are created. Synthetic fixtures and temporary Chrome profiles were removed after verification. No retained artifacts or user content were cleaned up.

Mac available space was 30.01 GiB at the first recorded check and 26.45 GiB at the final device check. The 3.56 GiB decrease is unattributed and cannot be assigned to this task from these measurements. Moto read-only final readings were 13.34 GiB internal and 51.04 GiB microSD; the preceding recorded internal reading was 13.37 GiB. No Moto files were changed. Internal free space is below the 20 GiB warning threshold. No deployment, restart or release-tag change was performed.
