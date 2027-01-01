# APK.6B.CLOSEOUT.5D — Maintenance command timeout correction

**CONDITIONAL PASS for isolated qualification. Public distribution NO-GO.** Physical deployment requires separate owner approval. The authoritative preceding checkpoint is `3db6819`.

## Root cause and physical evidence

The 5C action was Check eligibility (`ENROLL_CHECK`). Its read-only execution was enclosed in `CommandGate.run`'s 30-second timeout, including both queue wait and execution, despite a 900-second command deadline. The displayed gate failure confirms expiry. It does not establish how much time was spent waiting for the mutex versus executing. No callback, exit code or exact exception was retained. The former timeout cancelled the Companion wait and pending intent; it did not stop the Termux process. Whether that process continued or completed is unconfirmed.

A read-only Termux inspection found zero visible matching maintenance processes, zero temporary enrollment/update directories, no enrollment journal and no managed metadata. The active revision remained 1.0.3. These observations cannot reconstruct the earlier callback. No enrollment or update was retried.

## Correction and behavior

The gate now bounds queue acquisition separately. Lightweight status and health commands retain short deadlines. Long maintenance requests use a separate gate and a private Termux journal coordinated by a nonblocking lock. The Companion records the request identity before dispatch and retains it across process death. The runner records start, process identity, observed CPU/I/O activity, completion and exit without storing command arguments or secrets.

The Maintenance screen checks the journal when reopened. It shows indeterminate processing, no recently observed activity, overdue, interrupted, orphaned or completed state as applicable. CPU/I/O visibility is best effort and cannot prove a stall. A completed journal can resolve a missing callback after a short grace period. Acknowledgment requires explicit review. A missing dispatch is tombstoned before acknowledgment so a delayed command cannot start later. Ambiguous interrupted starts fail closed. No mutation is automatically retried.

Read-only verification can be explicitly cancelled by signaling only its verified process group. Mutating operations are never killed by the Companion deadline. Their journal remains authoritative and the UI directs the owner to inspect transaction status. A process can outlive the Companion wait. Server update journals and explicit activation/recovery confirmations remain unchanged. Temporary files for cancellable checks are confined to the adapter's private work directory.

## Timeout audit

| Operation | Policy |
| --- | --- |
| Status, health and ordinary probes | 20 seconds execution; bounded queue wait |
| Enrollment eligibility and signed package inspection | 900 seconds, with read-only process-group cancellation and deadline |
| Managed enrollment | 900-second Companion wait; journal continues if outcome is unknown |
| Update preparation | 1,800-second Companion wait; no forced termination |
| Activation and recovery | 900-second Companion wait; no forced termination, existing server transaction and supervisor limits retained |
| Server start, stop and restart | Existing 180-second execution limit |
| Backup creation and verification | Command Center delegates to the server's journaled backup worker. The Companion command gate does not govern these jobs. Existing worker progress and create cancellation remain in place. |

## Qualification

- Seven journal tests passed, including a 32-second active fixture, duplicate prevention, missing completion callback, read-only cancellation and timeout, overdue/quiet states, interrupted identity and acknowledgment tombstones. macOS process identity and activity are simulated in these tests.
- 15 existing and expanded Python enrollment/update tests passed.
- 52 JVM tests passed with retained signed fixtures enabled and zero skips. Release assembly and lint passed with zero errors and 31 warnings.
- Full-payload isolated enrollment, preparation and update passed under the journal runner using the retained 1.0.3 distribution and qualified 1.0.5 payload. Database preservation passed. Native execution, services and production signing during the isolated transition were simulated with ephemeral keys.
- Unpaced Mac eligibility took 15.96 seconds and preparation 38.18 seconds. Total sequence took 153.51 seconds. With deliberately paced file hashing, eligibility took 61.86 seconds and the full sequence took 321.4 seconds. Preparation and activation timings varied with host load and cache state. These are qualification measurements, not measured Moto durations.

## Signed candidate

Companion 1.0.14, version code 10015, package `com.glowview.offgrid`.

- APK SHA-256 `0a7bdf34370b4a2f49b8e6b3ae02b14f84b6ff19318fa0965b3a826a0b7e5811`
- Permanent certificate SHA-256 `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`
- Server 1.0.5 managed SHA-256 `311e3f651f22e903171f1353a0a0f15246df8a1f4e33e8b293dc34a360d323ca`
- Server 1.0.5 fresh SHA-256 `7fc1fda75b495cca5cf72d2ab4fe40057ee6fd312cbc39ac79447c627cbffed0`

The server artifacts are unchanged. APK v3 signature, alignment and bundled adapter identity passed.

## Proposed physical deployment

Obtain owner approval before any device update. Recheck versions, signatures, storage and absence of active operations. Install 1.0.14 in place, then use the retained original 1.0.3 installer for local import and eligibility. Expect minutes for verification on the Moto; actual duration remains unmeasured. Observe journal status without restarting a timed-out operation. Enroll only after eligibility, inspect and prepare the signed managed package, then explicitly confirm activation after checkpoint verification. Verify 1.0.5 identity, health, SQLite, settings, lifecycle, post-reboot status and backup UI. Stop on unexpected failure and retain journals. Plan several minutes of server downtime during activation; no physical downtime was measured here.

Require at least 3 GiB of free device storage plus the actual checkpoint reserve. Previous read-only diagnostics found no matching maintenance processes or temporary operation directories. Recheck immediately before deployment. The current Moto remains Companion 1.0.13 and OFFGRID 1.0.3.

## Storage and limitations

The owner approved large isolated qualification below the Mac's 10 GiB threshold. Mac free space was 11,641,940 KiB at task start, about 8,882,312 KiB before the first full run, and the sampled minimum was 6,203,632 KiB during the paced run. Final measured free space was 8,850,656 KiB, including other volume activity. Temporary qualification runtimes were removed on exit. Moto internal free space was 71,909,132 KiB initially and 71,908,916 KiB at the final sample. The microSD remained at 53,664,896 KiB. No production device writes were made.

Physical Android process identity visibility, cancellation, callback loss and relaunch behavior remain unverified with the new candidate. Hotspot testing remains deferred. No release assets were published.
