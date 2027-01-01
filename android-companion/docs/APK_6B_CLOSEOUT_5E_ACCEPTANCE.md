# APK.6B.CLOSEOUT.5E — Physical enrollment and update

**CONDITIONAL PASS for deployment. Full acceptance remains incomplete. Public distribution NO-GO.**

Companion 1.0.14 and OFFGRID 1.0.5 are installed. Managed enrollment, preparation and activation completed. Backup destination UI acceptance is blocked by storage discovery. No correction or rollback was attempted.

## Preflight and signed identities

The Moto began with Companion 1.0.13 and OFFGRID 1.0.3. The read-only signed inventory, launcher and supervisor verification passed, SQLite integrity passed, the application key was present, and control locks were available. No maintenance processes, enrollment journal or managed metadata were observed. The server was stopped. Storage exceeded the 3 GiB gate and reserve. The preparation step subsequently created and verified the recovery checkpoint.

| Artifact | SHA-256 |
| --- | --- |
| Companion 1.0.14, code 10015 | `0a7bdf34370b4a2f49b8e6b3ae02b14f84b6ff19318fa0965b3a826a0b7e5811` |
| Original OFFGRID 1.0.3 | `f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c` |
| OFFGRID 1.0.5 managed from 1.0.3 | `311e3f651f22e903171f1353a0a0f15246df8a1f4e33e8b293dc34a360d323ca` |
| OFFGRID 1.0.5 fresh | `7fc1fda75b495cca5cf72d2ab4fe40057ee6fd312cbc39ac79447c627cbffed0` |

APK v3 signature and permanent certificate fingerprint `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90` verified. The legacy and managed signatures, pinned server key, payload digests and supported source revision were checked independently. The production server signing fingerprint is `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.

## Enrollment and update

The Companion was installed in place. Its local authenticated import was reused. The selected managed package was transferred to a dedicated temporary Downloads file and its device checksum matched. The supported Companion workflow verified and enrolled 1.0.3, inspected the signed package, prepared the checkpoint, and activated the update.

| Journal operation | Duration | Exit |
| --- | ---: | ---: |
| Eligibility | 112.5 s | 0 |
| Enrollment | 172.2 s | 0 |
| Signed package inspection | 269.3 s | 0 |
| Preparation | 297.8 s | 0 |
| Activation | 220.6 s | 0 |

The eligibility and enrollment screens displayed exit 0 and elapsed time. Initial status occasionally appeared unconfirmed or quiet; refreshing the journal and returning to the Companion reconciled it without duplicate operations. Inspection, preparation and activation reached complete in the journal. Their individual Android callback delivery was not independently captured. No operation was retried.

The active pointer, managed descriptor and running web process matched revision `de6a0135f25ed085fce0d6312edca3a5e27c11b7`. The pinned trusted key and active release signature verified. HTTP health returned 200 and SQLite integrity passed before and after reboot. Redis, web, worker and watchdog identities were present. The completed transaction retained its checkpoint. The same production configuration fingerprint and application-key presence were observed before and after. Comparable table counts were unchanged. A complete account or external-content byte comparison was not performed. The signed update declared no database migrations.

Stop, Start and Restart returned the Companion to the expected states. After one reboot the Companion correctly reported Stopped, and a subsequent Start reached Running. Command Center and Settings rendered. The managed identity and completed transaction establish the installed update chain; no future package was tested.

Installation began at 02:21:48 UTC and activation completion was observed by 02:45:36 UTC. The post-reboot startup was verified by 02:55:38 UTC. Activation was requested at 02:40:36 UTC. The server was initially stopped, so production downtime cannot be calculated from the activation duration. The exact stop/start transition was not sampled continuously. Separate lifecycle checks each reached the expected status within the observed 35–45 second wait windows.

## Backup UI blocker

The Backup & Recovery page opened through Settings. Direct opening initially showed a connection interruption; reopening through Command Center navigation worked. Configure Backup Destination displayed no physical storage choices and remained on “Loading accessible folders.”

Read-only Termux inspection found the shared-storage alias directory absent despite existing Android file permission. The supported Termux storage setup recreated the aliases, including the mounted microSD alias. No new permission was granted. A refreshed workspace still showed no independent writable storage. Further read-only inspection confirmed the running OFFGRID process uses the configured private HOME under the runtime, whose `storage/shared` alias does not exist. The storage discovery implementation uses the running process's HOME. This explains why Termux's normal aliases were not discovered by this installation. The private OFFGRID shared root is intentionally excluded from backup destinations.

Destination authorization, write verification, new encrypted backup creation, authentication, recovery inspection and new destination persistence remain unverified for this candidate. Existing backup files and configuration were not intentionally changed. No runtime HOME override, symlink workaround, or storage assignment changes were made. Owner review is needed for a supported way to discover authorized Termux storage while preserving private runtime isolation and path protections.

## Storage and cleanup

Mac free space was 8,848,676 KiB initially and 8,763,696 KiB at the final sample, including unrelated volume activity. Moto internal free space was 71,907,752 KiB initially, with a sampled minimum of 70,180,080 KiB and 70,247,464 KiB at the final sample. The observed peak increase was 1,727,672 KiB. A later post-reboot sample showed 71,933,284,352 free bytes. Sampling can miss peaks and includes other device activity. The mounted microSD had 53,664,640 KiB free at the final sample.

Task-created diagnostic scripts, USB forwarding and loopback servers were removed. Private diagnostic results remain local. The dedicated transferred managed archive remains in Downloads pending full acceptance. Previous signed artifacts and recovery checkpoints remain intact. No release assets were published.

## Readiness

- [x] Signed artifacts, pinned trust and source compatibility
- [x] In-place Companion update and managed enrollment
- [x] Prepared checkpoint and completed activation
- [x] Health, identity, SQLite and configuration checks
- [x] Start, Stop, Restart and post-reboot status
- [x] Command Center access
- [ ] Backup destination authorization and write verification
- [ ] New encrypted backup, authentication and recovery inspection
- [ ] New destination persistence
- [ ] Public distribution approval

Hotspot testing remains deferred. Physical intermittent partial-start recovery remains unconfirmed. No changes were made to OFFGRID or Kolibri source, and no rollback or clean installation occurred.
