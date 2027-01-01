# APK.6C.3 — Physical release acceptance

**FAIL for complete physical acceptance. Public distribution NO-GO.** The managed update completed, but the first subsequent Stop displayed an unexpected verification failure. Physical work stopped for owner review. No release was published and no rollback was performed.

## Deployment evidence

- Starting installation was Companion 1.0.14 and server 1.0.6, revision `5085b6178b0b`. The signed update passed the Companion's signature and source compatibility checks and a recovery checkpoint was prepared.
- Companion 1.0.15 (10016) installed in place successfully in approximately one second. The installed package reported that version.
- Update activation began at 16:09:40 UTC on 2027-01-01. The Companion reported the transaction complete by 16:15:02 and subsequently displayed installed server 1.0.7, revision `c7f8091fd4dc`. Activation duration was at most 5m22s at the observation points.
- USB health monitoring observed HTTP 200, then a disconnect at 16:13:52 and HTTP 200 at 16:14:06. The observed unavailable interval was about 14 seconds, sampled every two seconds. This is not an exact downtime measurement.
- The updater's complete state follows its health, process identity, active pointer and database schema/integrity checks. It uses a verified final checkpoint and retains the previous release. The result supports the update's built-in integrity checks. Independent post-update inspection of accounts, settings, keys, backup history and content was not completed.

## Unexpected lifecycle result

At 16:15:52 UTC the owner-authorized Stop was confirmed. The Companion initially displayed Stopping, then Stopped with “The requested state could not be verified. No managed processes or local health response Refresh status before retrying.” A status refresh at 16:17:20 showed Stopped and “No managed processes or local health response.” A process listing showed no managed server process. No lifecycle retry or further deployment was performed.

The Companion's reconciliation requires the before/after revision to match and a verified control identity, installed probe and idle operation. The displayed failure establishes that reconciliation did not confirm the operation. The exact failed predicate and command receipt have not been established. Preserve the current stopped state for owner review. Do not infer a successful Stop acceptance from the later status alone.

Start, Restart, post-reboot status, Command Center and physical backup creation/authentication/recovery inspection remain unverified in this milestone. The active server was left stopped after the Stop test. No restore was attempted. Earlier accepted evidence remains valid for the versions and conditions it covered.

## Frozen candidate inventory

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| offgrid-companion-v1.0.15.apk | 24156477 | `fb398edc4d46bb72c7973690fdfcce10326e5dc767c301fca1ee21e494d18d10` |
| offgrid-v1.0.7-android-arm64.tar.gz | 152519014 | `1723620df5b9619fd5d6c44d9a3e608ece1f65969f43c7d59f981abbf3a83fb5` |
| offgrid-managed-5085b6178b0b-to-c7f8091fd4dc-v1.0.7.tar.gz | 151616836 | `30d3bd154f25a5a80fc2b6759372b3e05eb78d9222ee94257fd9a60ff3596dce` |

The APK certificate matches the permanent pin `a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90`. The server signing SPKI pin is `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`. See the [candidate inventory](releases/offgrid-v1.0.7-candidate-manifest.json) and [isolated qualification](APK_6C_2_ACCEPTANCE.md).

## Publication checks

- The signed installer excludes SSH2 test fixtures and private-key headers in the qualified archive scans. SSH2/SFTP exports passed the prior host check. Physical SSH2 functionality remains unverified.
- Fresh installer selection is explicitly pinned to the 1.0.7 name, URL, size, hash, revision and independently pinned signing key. Future fresh releases require a policy update. The physical healthy-install UI does not expose guided fresh setup, so actual signed-Companion local selection was not exercised. Do not wipe or reinstall the Moto to obtain this evidence.
- The stable server tag is `v1.0.7`, and the separate Companion tag is `companion-v1.0.15`. Managed updates support only the enrolled 1.0.6 source revision in the inventory. No direct legacy upgrade is implied. Public URLs and discovery remain publication-dependent.
- Release lint passed with 31 warnings. Review found no lint errors. The JavaScript WebView warning concerns a local-only Command Center with navigation restrictions; notification API use is guarded. Remaining warnings include compatibility and style items. Review remains subject to the prior qualification's limitations.

## Storage and cleanup

Mac free space was approximately 18 GiB at preflight and 14,972,240 KiB at the final sample. Moto shared free space was 68,723,660 KiB before and 67,015,064 KiB after. These are sampled filesystem readings, and concurrent activity prevents attributing the full difference to this task. Private and removable storage totals were not independently measured. The task-created transfer `/sdcard/Download/offgrid-6c3-managed-v1.0.7.tar.gz` remains on the Moto; its retained signed source is verified. No other cleanup was performed. Retain recovery checkpoints and private evidence.

## Release gate

- [x] Signed candidate identities and isolated qualification verified
- [x] In-place Companion update and managed activation completed
- [x] Health returned after activation
- [ ] Resolve Stop verification failure and complete lifecycle acceptance
- [ ] Complete physical backup and runtime acceptance
- [ ] Verify signed Companion fresh-installer selection on a separate safe environment
- [ ] Verify public downloads and discovery after separate publication approval

Hotspot testing and deliberate partial-start reproduction remain deferred. Full production restore is unqualified. Owner review is required before further physical actions or candidate changes.
