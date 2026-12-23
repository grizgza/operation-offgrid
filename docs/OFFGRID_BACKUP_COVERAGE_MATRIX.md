# OFFGRID Backup Coverage Matrix

## Production archive `6407349042dbf853bea0139dac117431`

The 2026-12-22 production archive is an authenticated, integrity-verified state bundle, but its recorded classification remains **partial**. This matrix distinguishes captured application state, optional service components, and external content that is referenced but not copied.

| Service or state | Recorded status | Captured state | Not included / recovery condition |
|---|---|---|---|
| OFFGRID core | Included and verified | SQLite database, 33-row migration ledger, paired key/environment/configuration and storage registry; database integrity `ok`. | Compatible application/runtime and external content must be available for recovery. |
| Kiwix | `unsupported` in this archive manifest | Core settings/selection metadata are in the OFFGRID database/configuration. | Kiwix service binaries are reproducible; ZIM archives are external and not copied. |
| Maps | `unsupported` in this archive manifest | Map metadata, markers and storage assignments are core state. | PMTiles archives and basemap assets are external and not copied. |
| CyberChef | `unsupported` in this archive manifest | Core preferences are captured. | Static application assets are reproducible and not copied. |
| Native AI | `unsupported` in this archive manifest | Conversation history and preferences are in the database. | GGUF files and inference binaries are external/reproducible and not copied. |
| EmulatorJS | `unsupported` in this archive manifest | Game registration metadata and preferences are core state. | ROMs, BIOS files and artwork are external and not copied. |
| Translation | `unsupported` in this archive manifest | Engine and language-pack selections are core state. | Translation engines and model packs are external/reproducible and not copied. |
| Books | `unsupported` in this archive manifest | Document metadata and reading state are core state. | EPUB/PDF files are external and not copied. |
| Notes | `unsupported` in this archive manifest | Note/document records and tags are in SQLite. | Separately assigned attachment files are external and not copied. |
| Native File Manager | `unsupported` in this archive manifest | Storage registry and authorization metadata are paired core state. | Files in assigned storage locations are external and not copied. |
| OFFGRID Plex integration | `unsupported` in this archive manifest | OFFGRID connection/integration settings are core state. | Separate Plex installation and media library are external and not copied. |
| Copyparty | `complete` | Version-pinned `file-sharing.json` configuration is encrypted in the archive. | Configuration stages inactive; share contents remain external and must reconnect to the same authorized location. |
| Redis | `complete` | A quiesced, all-zero BullMQ queue attestation was recorded. | AOF/RDB is not restored. Recovery provisions clean Redis and reconstructs queue metadata; no pending jobs are preserved. |
| Kolibri | `staged` | Same-device identity metadata, Kolibri 0.20.0-beta1 database dump and selected configuration are encrypted in the archive. | Requires exact-version same-device staging and the original external content root. Service-specific `dbrestore`/activation is not performed by the OFFGRID restore engine. |
| Qdrant | `not-installed` | No state required for this deployment. | No Qdrant payload is present. |

The ten `unsupported` labels above are the exact values in the authenticated manifest. The capture-time service inventory listed Kolibri, Copyparty, Redis and Qdrant but omitted explicit installed-state entries for the other core-covered services. `buildServiceReport` records a core-covered service as complete only when its inventory says `installed: true`; an unknown installation state therefore produced `unsupported`. This is an inventory/classification limitation, not proof that the corresponding SQLite/configuration state is absent. The manifest remains **partial**; no status was edited after capture.

The archive records five external references: registered/explicit OFFGRID storage roots plus the Copyparty share root and Kolibri content root. These references preserve locations for reconnection; they do not copy media, books, maps, ZIMs, ROMs, models, or educational content. The archive is not a full-device or offline-content backup.

The read-only restore plan matched Android ARM64, Node 24, ABI 137, source revision `a35452f499538117374483e21d0d40764a9324a6`, database `user_version` 0 and the 33-row ledger fingerprint. All five external references were available at the time of planning. Planning created no target and did not run a restore or service command.

## Recovery sufficiency

- The archive is sufficient to recover the captured OFFGRID core database/configuration if its paired key and compatible application/runtime are available; the plan confirms compatibility with the retained production revision/schema profile.
- It contains the required production Kolibri dump/configuration and same-device identity metadata for the previously verified same-version staging procedure. The earlier 6C.2C.1 physical exercise used synthetic Kolibri data; it did not restore this production dump. Exact-version production-data restoration remains untested and requires separate authorization.
- Copyparty's encrypted configuration can be staged for the verified version; its external share data remains at its original location.
- Redis's captured clean-queue state supports clean reinitialization, not AOF/RDB restoration.
- No replacement archive is needed to preserve this already authenticated core/adapter snapshot. Recreating it would not add external content. A future capture with corrected service inventory could produce different classification metadata, but must not retroactively relabel this archive.

See [6C.2D.1 closeout](MILESTONE_6C2D1_PRODUCTION_BACKUP_CLOSEOUT.md) for the archive hashes, shared microSD copy and outstanding recovery-plan/vault-copy gates.
