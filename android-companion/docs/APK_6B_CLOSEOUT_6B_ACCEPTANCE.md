# APK.6B.CLOSEOUT.6B — Final backup acceptance

**PASS. GO for APK.6C release readiness review.** Public distribution remains subject to separate owner approval. The signed candidates are frozen.

## Physical evidence

The authorized microSD destination remained available and writable after a managed Companion restart. The new encrypted archive was 295,627 bytes. Its on-device SHA-256 matched both the creation and authenticated verification records. Creation, verification and compatibility planning each completed in the workspace history.

Authentication verified the paired configuration and SQLite integrity. The backup reported partial coverage, 14 service entries, two excluded categories and 11 external references. Compatibility planning returned verified with zero blockers. No restore was activated. Existing backups were retained.

After restart the Companion reported Running with managed identity and local health verified. HTTP returned 200. A read-only live SQLite integrity check returned OK with 34 migration rows. The active server remained 1.0.6 at the signed revision. The earlier update, data preservation and focused qualification evidence remains in [6A](APK_6B_CLOSEOUT_6A_ACCEPTANCE.md) and [6](APK_6B_CLOSEOUT_6_ACCEPTANCE.md).

## Frozen signed candidates

| Artifact | SHA-256 |
| --- | --- |
| Companion 1.0.14, code 10015 | `0a7bdf34370b4a2f49b8e6b3ae02b14f84b6ff19318fa0965b3a826a0b7e5811` |
| Server 1.0.6 fresh | `012fd734fed2ef23f7880a827aa2848e1efbd52ae7add71d50d1e23e4ad63bc9` |
| Server 1.0.6 managed from 1.0.5 | `157f83ccfbf47fce453f5ddf94bbebb7cc452c012ec34a704c40372ecd6346be` |

The server revision is `5085b6178b0b3122e3567f1c6da51c0745bbc122`. The permanent server signing fingerprint is `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. The Companion certificate fingerprint is `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`. No artifacts were rebuilt or published.

## Storage and cleanup

Moto internal/shared availability was 68,581,100 KiB initially and 68,728,328 KiB at closeout after transfer removal. The microSD was 53,664,640 KiB initially and 53,664,256 KiB finally. The new backup accounts for 295,627 bytes of logical data. Other filesystem changes may include allocation and concurrent activity.

Mac free space was 24,747,188 KiB initially and 3,238,236 KiB at the final sample. This large change was not attributable to the small documentation and diagnostic work. The cause remains unverified. Defer large builds until space is reviewed. Temporary USB mappings and the diagnostic listener were removed. The owner explicitly approved removal of the task-created Downloads transfer after automated review required exact-path approval. Its checksum was revalidated against the retained signed package immediately before removal. The transfer was confirmed absent. Private evidence and checkpoints remain protected.

## APK.6C readiness

- [x] Freeze Companion 1.0.14 and server 1.0.6 signed candidates.
- [x] Verify managed update, identity, health and SQLite.
- [x] Verify backup destination, encrypted creation, authentication and recovery inspection.
- [x] Verify destination and history after restart.
- [x] Preserve previous backups, settings and recovery checkpoints.
- [x] Reuse prior lifecycle and isolated qualification evidence.
- [ ] Obtain separate owner authorization for public distribution.

Hotspot testing and deliberate physical reproduction of intermittent partial startup remain deferred. External content and service binaries are excluded from the browser backup. No restore, rollback, wipe, Kolibri change or release publication was performed.
