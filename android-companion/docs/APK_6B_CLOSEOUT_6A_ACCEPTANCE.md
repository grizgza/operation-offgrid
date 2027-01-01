# APK.6B.CLOSEOUT.6A — Physical update and backup acceptance

**CONDITIONAL PASS. APK.6C public distribution NO-GO pending physical backup verification and owner approval.**

## Managed update

Companion 1.0.14 (code 10015) remained installed. Read-only preflight verified the enrolled 1.0.5 release, pinned signing key, launcher, supervisor, SQLite integrity, healthy HTTP 200, running service and no pending update. Internal free space was 71,933,075,456 bytes. Both candidate checksums matched the approved values, and the managed signature and source revision passed verification.

The signed package was imported through the Companion. Inspection, preparation and activation completed with exit 0. The transaction is complete with no pending transaction. The active revision is `5085b6178b0b3122e3567f1c6da51c0745bbc122`, version 1.0.6. The installed payload and pinned signing trust verified, HTTP returned 200, and SQLite integrity passed.

| Operation | Elapsed |
| --- | ---: |
| Inspect | 196.69 s |
| Prepare | 173.85 s |
| Activate | 127.62 s |

The health monitor sampled an unavailable interval between the last successful sample at 03:42:10 UTC and the next successful sample at 03:42:24 UTC. Six intervening samples failed. The exact outage was not continuously measured. Sampled unavailable observations span 10.4 seconds.

All 28 SQLite table counts matched the preflight. Existing configuration files matched the retained checkpoints, with only additional generated session files. Application-key configuration and storage assignments were unchanged. External content was not byte-compared. No legacy enrollment, rollback or Kolibri modification occurred.

## Backup acceptance

The normal workspace discovered both internal shared storage and microSD with the private runtime HOME unchanged. The owner-authorized microSD OFFGRID-Backups folder was selected through the picker, write-verified and saved. The UI confirmed authorization. Protected Android and hidden paths, traversal and an unknown storage ID returned HTTP 400 on read-only picker checks. No permission changes or terminal configuration were required.

Encrypted creation, authentication, recovery inspection and post-restart destination persistence remain pending private passphrase entry and owner confirmation. Existing backups were preserved.

## Signed inventory

| Artifact | SHA-256 |
| --- | --- |
| Companion 1.0.14 | `0a7bdf34370b4a2f49b8e6b3ae02b14f84b6ff19318fa0965b3a826a0b7e5811` |
| Server 1.0.6 fresh | `012fd734fed2ef23f7880a827aa2848e1efbd52ae7add71d50d1e23e4ad63bc9` |
| Server 1.0.6 managed | `157f83ccfbf47fce453f5ddf94bbebb7cc452c012ec34a704c40372ecd6346be` |

The server signing fingerprint remains `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. The managed package supports the enrolled 1.0.5 revision. No release assets were published.

## Storage and cleanup

Mac availability was 26,681,712 KiB before work and 26,654,756 KiB at the latest sample, including unrelated activity. Moto shared availability was 70,247,208 KiB before work and 68,661,432 KiB after activation. The sampled minimum was 70,155,304,960 bytes free, a 1,777,760,496-byte decrease from preflight. Sampling may miss peaks. The mounted microSD reported 53,664,640 KiB free. The task-transferred update remains pending final acceptance and cleanup. Retained checkpoints and previous artifacts remain intact.

## Readiness

- [x] Signed managed update and restart
- [x] Installed identity, trust, HTTP and SQLite verification
- [x] Configuration comparison and table-count preservation
- [x] Physical destination discovery and write authorization
- [ ] New encrypted backup creation, authentication and recovery inspection
- [ ] Destination persistence after restart
- [ ] Public distribution owner approval

Hotspot testing and deliberate partial-start reproduction remain deferred. Private diagnostic evidence stays local.
