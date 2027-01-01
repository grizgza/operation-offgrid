# APK.6B.CLOSEOUT.5C — Physical enrollment and update

**FAIL for physical acceptance. Public distribution NO-GO.** Deployment stopped at the eligibility check as required. Companion 1.0.13 is installed; OFFGRID remains 1.0.3. No managed enrollment or update activation occurred.

## Preflight and import

- Companion 1.0.12 was present. The candidate 1.0.13 (10014) matched its SHA-256 and permanent certificate. In-place installation succeeded.
- The original 1.0.3 bundle and signed 1.0.5 managed package verified against the independent production key. The managed manifest matched the installed source revision and schema.
- A separate live read-only verifier passed the full installed inventory, launcher binding, supervisor and SQLite integrity checks. The installation was stopped and had no managed metadata. Storage exceeded the 3 GiB gate and reserve.
- The original archive was copied to a new internal Downloads file. Its device SHA-256 matched the pinned original. It was selected through the Companion’s Android document picker. The flow progressed to the Termux eligibility check, indicating the local copy passed the Companion’s pinned length/hash check.
- The Companion displayed “Another command is still in progress. Check status and retry.” No retry was performed.

## Failure analysis

The displayed message is emitted by `CommandGate.run` when its 30-second `withTimeoutOrNull` expires. The timeout surrounds both mutex acquisition and execution of the read-only block. Enrollment eligibility is classified as read-only, while its command timeout is 900 seconds. The outer 30-second limit therefore also applies to the full inventory check. The physical inventory is a long-running operation.

The captured result establishes that the gate timed out. It does not distinguish time spent waiting for another command from time executing the eligibility command. No command callback, exit status or exception was retained for this attempt. This timeout path returns a failure result rather than an exception. The release log contained no exception class. Further instrumentation would be needed to establish the exact timing and competing command, if any.

A subsequent read-only state check confirmed revision `5fe86739853ca0a05781116825dccee11c7712ed`, version 1.0.3, the pinned legacy launcher, no managed metadata and no enrollment journal. The update was never prepared or activated. The independent preflight and post-failure SQLite integrity checks passed. Configuration fingerprints and all comparable table fingerprints were unchanged. Two SQLite FTS shadow tables could not be fingerprinted with the rowid-based comparison. No account records or settings were modified by the deployment.

## Candidate identities

| Artifact | SHA-256 |
| --- | --- |
| Companion 1.0.13 (10014) | `ced025ceda2e0804892c4fa5e0b2e7fc6498d57089e72b223b50567564e66654` |
| Original OFFGRID 1.0.3 | `f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c` |
| OFFGRID 1.0.5 managed from 1.0.3 | `311e3f651f22e903171f1353a0a0f15246df8a1f4e33e8b293dc34a360d323ca` |
| OFFGRID 1.0.5 fresh | `7fc1fda75b495cca5cf72d2ab4fe40057ee6fd312cbc39ac79447c627cbffed0` |

Companion certificate `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`. Server signing fingerprint `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.

## Timing and storage

Installation began at 01:31:53 UTC. The failure was captured by 01:36:57 UTC, and read-only state verification finished by 01:38:22 UTC. Exact failure time was not recorded. No server activation downtime occurred; the server was already stopped.

Moto internal free space was 72,207,220 KiB before installation, with a sampled minimum of 71,609,692 KiB and 71,909,060 KiB at the last sample. Peak observed additional usage was 597,528 KiB, including temporary import and transfer files. The microSD remained at 53,664,896 KiB available. Mac available space changed from 10,999,784 to 10,857,756 KiB, including other volume activity. Sampling may miss brief peaks.

The original installer remains in internal Downloads for owner review. The Companion may retain its verified private import cache. Temporary USB forwarding was removed. Private diagnostic evidence is retained locally and excluded from the commit.

## Readiness

- [x] Artifact signatures, checksums, source compatibility and live integrity
- [x] In-place Companion update and local document selection
- [ ] Successful Companion eligibility and managed enrollment
- [ ] Managed preparation, recovery checkpoint and activation
- [ ] 1.0.5 health, identity, lifecycle and reboot acceptance
- [ ] Backup destination and encrypted backup UI acceptance
- [ ] Public distribution approval

## Owner review

Investigate the command gate’s 30-second outer deadline for long read-only enrollment checks. Separate queue waiting from the command’s execution deadline and retain sanitized timing and callback evidence. Qualify long-running checks and cancellation before requesting a new physical attempt. No correction was implemented in this milestone.

The existing OFFGRID, Termux and Kolibri installations were preserved. No reboot, rollback or release publication occurred. Hotspot testing remains deferred.
