# Milestone 6B.3D — Genuine Application Version Upgrade

**Result: PASS for the isolated Android application-code upgrade. Production update remains NO-GO.**

Date: December 18, 2026

Repository branch: `modernize-termux`

Starting checkpoint: `584a9318cd7a518017e67f13fb5920fc19a6a3f9`
Production application revision before and after: `a35452f499538117374483e21d0d40764a9324a6`

This rehearsal reused the approved isolated Termux updater and did not modify, stop, restart, or migrate production OFFGRID or Kolibri.

## Revisions and functional difference

The isolated baseline application source was `a35452f499538117374483e21d0d40764a9324a6`; the replacement source was `85f4c82d27f029b8990f8556a549f9def9fd72f2`. The source diff is the Easy Setup `IconCpu` import correction in `admin/inertia/pages/easy-setup/index.tsx`. The prior source used `IconCpu` in the AI Models content step without importing it. On the baseline Android page, advancing with AI selected produced a blank content step. On the updated build, Android Chrome displayed **Choose Content** and the **AI Models** section with its CPU icon. No production feature or schema migration was introduced.

Evidence screenshot: [updated Easy Setup Content step on Android](evidence/6b3d-easy-setup-content-android.png).

The preserved [activation log](evidence/6b3d-activation.txt), [post-restart final verification](evidence/6b3d-final-verification.txt), [storage inventory](evidence/6b3d-storage-inventory.txt), and [upgrade harness trace](evidence/6b3d-upgrade-trace.txt) provide the corresponding device evidence. The trace retains the initial prepared-phase wrapper assertion failure for transparency; the separate verified activation and successful final verification follow it.

## Package provenance

| Artifact | SHA-256 | Result |
|---|---|---|
| Repaired isolated baseline installer archive, 152,092,549 bytes | `48a8ecf0a8aa4432088da3b571e1f1deda832ad7a166d15834e5f91804dd40d0` | Used only to install the baseline application into a new isolated runtime |
| Candidate Android ARM64 package for `85f4c82`, 150,437,578 bytes | `c986c740156ae0000ac7a0a34443862c3de0bfe2703704baf1a781633b104eaa` | Checksum and archive safety validated before staging |
| Signed isolated update package, 151,532,915 bytes | `24c0533a70bba781fe065c2454742f5d9ff15e0d527d8be6c131267e1f8fd19e` | Prepared and activated by the existing updater; disposable Ed25519 test key |

The originally retained `a35452f` fresh-install archive had the recorded digest `caf7fff8f0d5b2fbf2ca29626c9647587af7696bc9d62de4478318e6013c7411` but lacked `install/prebuilt_install_lib.sh`. It was not overwritten. A separate baseline copy was repaired by adding that installer helper and its checksum; its application release payload remained `a35452f`. The helper SHA-256 is `d242511f749afcec7f85b84f71805009dbe175f59fc311094d4078c6e6b2ff75`. This discovered installer-archive packaging defect is a separate 6A distribution follow-up; it did not affect the staged updater package.

The update archive was generated with the test-only package signer; the updater verified its signature and payload during preparation. It is not a production-signing artifact. The isolated package builder now accepts a `--purpose` argument so signed test metadata accurately identifies the rehearsal. Production signing/trust remains unimplemented.

## Isolated target and transaction

- Device/runtime: Moto G Power, Android ARM64, native Termux.
- Runtime ID: `6b3a-20261218-6b3d-44ac931`.
- Canonical root: `$HOME/offgrid-update-6b3a-20261218-6b3d-44ac931`.
- Application listener: loopback port `18088`; isolated Redis port `16383`.
- The runtime descriptor and isolated marker agreed on the canonical root and ID and both set `productionTargetingDisabled=true`. Production paths were explicitly excluded.
- Transaction: `ea362879-d5c6-4ed5-a212-cad6bdc7c935`.
- Transition: `a35452f499538117374483e21d0d40764a9324a6` → `85f4c82d27f029b8990f8556a549f9def9fd72f2`.
- Transaction phase: `complete`; updater health verification passed; the exclusive update lock was available after completion.
- The updater activation command ran from 23:17:13 to 23:17:38 local time (about 25 seconds for the transaction command). The actual service-unavailable interval was not separately timed.
- The previous immutable release and paired transaction checkpoint remain retained. The isolated service was later stopped by its managed supervisor, and no process working directory remained under the isolated root.

The first automation pass stopped after `prepare` because its wrapper assumed an optional `migrationStarted` journal key would always exist. The updater had left the transaction in the verified `prepared` phase, with the baseline service still running and no activation attempted. A separate activation helper revalidated the exact runtime, signed prepared transaction, checkpoint, package, baseline health and no-migration manifest, then called the existing updater's `activate` command. The updater—not manual file replacement—performed the transition.

No migrations were declared or executed: schema remained `0`, and the existing 33-entry migration ledger remained unchanged. Thus this verifies a genuine code-only upgrade, not a schema-changing migration. Fresh installation of the isolated baseline had performed its normal 33 migrations before the upgrade.

## State and focused verification

The upgrade itself preserved database logical contents, storage configuration, effective `APP_KEY` fingerprint, and fixture hashes. After browser verification, the table-level comparison found one change in `collection_manifests` (three rows after opening the map-selection step); no row values were emitted. This is the map catalog cache table populated by that visit. The database therefore was not described as byte-for-byte or fully logically unchanged after UI interaction. SQLite integrity remained `ok`; schema and the 33-entry migration ledger remained stable.

Verified after update and again following one managed restart:

- Active release pointer and runtime metadata identify `85f4c82d27f029b8990f8556a549f9def9fd72f2`.
- Health endpoint returned HTTP 200 before and after the restart.
- SQLite integrity returned `ok`; schema stayed `0`; migration ledger remained 33 entries, with no duplicate migration execution.
- Effective `APP_KEY` fingerprint matched the baseline; the key value was never printed.
- Configuration file checksums matched the baseline.
- The synthetic Notes record remained available, the custom dashboard card remained present, and the Notes/File Manager/Easy Setup routes returned HTTP 200.
- All three recorded synthetic content fixture checksums matched after the upgrade and restart.
- The completed transaction, paired checkpoint, prior release and released update lock were present.
- Android Chrome progressed through Apps and Maps to **Choose Content**. With AI selected, the AI Models CPU icon and section rendered. No maps or content were downloaded.
- Read-only production health returned HTTP 200 and production SQLite integrity returned `ok`; production revision remained `a35452f`.

The first post-restart all-table verifier stopped at its strict baseline hash assertion after Easy Setup browser navigation had populated `collection_manifests`. It did not stop production or roll anything back. A follow-up verifier reported this table difference, checked the required record/config/key/content invariants individually, performed the read-only production checks, then stopped the isolated service cleanly. This makes the scope and observed cache mutation explicit rather than treating the snapshot as unchanged. The initial baseline bootstrap archive also required a missing support-file correction in a separate copy before installation; see package provenance above.

The previous focused updater suite result of **24/24** is reused. The corrected transaction-scoped 6B.3C restore-helper regression tests passed **2/2**. Shell syntax checks passed for the physical helper scripts. No broad or unrelated suite was run.

## Storage and retained artifacts

The Mac had about **19 GiB** free at preflight and **19 GiB** at final closeout (`df -h .`); one intermediate rounded reading displayed 20 GiB. No large local build was run, and only small source, documentation and screenshot files were added.

The Moto began at **20.92 GiB** free. During staging it passed below the 20 GiB warning threshold with the project owner's approval to retain all artifacts. Final read-only `df` showed **18,726,336 KiB** available (about **17.86 GiB**) on the Android userdata volume. Termux private and shared-storage paths report the same underlying userdata capacity and are not additive. The measured free-space decrease from the initial reading was about **3.06 GiB** across baseline installation, candidate staging, checkpoints, retained releases and the update package. The actual decrease exceeded the earlier 1.7 GiB estimate; the operation remained above the 10 GiB minimum.

Read-only `du` measured the isolated root at **2,341,056 KiB** allocated. Its baseline and updated releases use 727,501 KiB and 736,497 KiB respectively; the `update` tree uses 876,077 KiB, including the retained checkpoint and staged/package evidence. The isolated shared fixture directory uses 19 KiB. No artifacts were deleted, moved or overwritten. The original package, repaired baseline copy, candidate package, both releases, signed update package, checkpoints, logs, and transaction evidence remain available. These retained archives and the isolated runtime are intentionally preserved; cleanup needs a separately approved inventory.

## Recovery-helper correction

The 6B.3C approved-restore verifier had compared the restored state with an obsolete rehearsal baseline. It now validates the paired checkpoint against transaction-scoped pre-restore state, then compares restored logical state to that captured state. The new focused regression tests ensure the stale comparison is absent and both authoritative comparisons remain. The physical 6B.3C restoration was not repeated.

## Disposition and remaining gates

**6B.3D is PASS for the isolated genuine code-upgrade and managed restart/stop scope.** It is not production-update approval. Production remains at `a35452f`, untouched. Production deployment remains **NO-GO** until the production-layout adapter, production signing/trust, authentication/CSRF and storage/optional-service compatibility, failure recovery against the supported production path, and separate deployment approval are complete. A real schema-changing migration is still untested because these revisions require none. The missing helper in the original fresh-install archive must be corrected in the distribution process. The prior release and all recovery artifacts are retained.

The backend rehearsal is ready for review before 6B.4 interface work; this milestone did not implement a browser updater or authorize production migration.
