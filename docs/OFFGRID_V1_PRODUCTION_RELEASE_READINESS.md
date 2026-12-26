# Operation OFFGRID v1.0.0 — production release readiness

## Production activation — PASS

The owner-authorized managed upgrade from `39032f8` to
`3a9bd838cfa97c404f3c8becd44e483dbbc8450c` completed successfully.
The driver used tooling `c24d996` and the unchanged signed envelope
`075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c`.
Transaction `e9c3b4d253fe4dfd8415e4a31191c5fc` is complete.

### Acceptance and recovery

- Live identity, production trust, signed package, transaction state,
  independent encrypted backup and storage gates passed.
- The driver created and verified fresh paired preparation and final
  database/configuration checkpoints. A read-only postcheck verified both,
  matched the final configuration and APP_KEY fingerprint, and confirmed the
  previous managed release remains available.
- The active pointer and running process match the target. HTTP health and
  Home returned 200; Android Chrome visibly rendered the Command Center.
  SQLite integrity is ok and the 33-row migration ledger is unchanged.
  Representative user table counts were unchanged.
- All 13 authorized storage roots resolved before and after activation.
  Storage configuration matched its pre-activation fingerprint. Copyparty,
  Kolibri and Redis processes were present in the same observed set before
  and after. This is process-preservation evidence, not a full service
  functional retest.
- No rollback, restoration, content relocation or artifact cleanup was
  performed. The legacy installation, previous managed release, backups and
  recovery checkpoints remain retained.

### Timing and storage

Preparation took 103.023 seconds and activation took 70.184 seconds,
173.207 seconds combined, excluding preflight and transport. The measured
managed interruption **upper bound** was 33.249 seconds from the stop
request through activation acceptance. Exact HTTP unavailability was not
sampled independently.

Moto free space began at 9,284,624,384 bytes (8.647 GiB). The lowest sampled
reading was 7,734,562,816 bytes (7.203 GiB), a peak reduction of
1,550,061,568 bytes (1.444 GiB), within the authorized 1.80 GiB allowance.
At completion 7,894,204,416 bytes (7.352 GiB) remained. The live storage
monitor did not breach its budget or 6.85 GiB floor. Device activity can
contribute to free-space changes. Moto remains below the storage warning and
large-operation thresholds.

[Sanitized activation evidence](evidence/offgrid-v1-production-activation.json),
[execution helper](../scripts/termux_v1_production_activation.py), and
[read-only postcheck](../scripts/termux_v1_postcheck.py) retain the procedure
and results. Earlier readiness and isolated validation sections below are
historical evidence.

## Targeted physical revalidation — GO for controlled activation, subject to authorization

The retained isolated release passed the authorized fixture-only retry. Only
the synthetic `6B.3D Synthetic Card` row's two integer millisecond timestamps
were converted to SQLite datetime text. The earlier
`E_INVALID_DATE_COLUMN_VALUE` identified the same field. With the package,
release and other fixture data unchanged, Home returned HTTP 200, all 24
referenced JS/CSS requests returned 200, and Android Chrome visibly rendered
the Command Center. The migration ledger remained unchanged. This controlled
change supports the fixture as the cause of the previous 500; no application
or package correction was needed. The isolated managed supervisor stopped
successfully. Production remained `39032f8`, HTTP 200, SQLite integrity ok.

The retained signed package still matched
`075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c`.
No extraction, signature/inventory rehearsal, activation, interruption or
restoration of production occurred during this retry. The isolated completed
transaction is not a production transaction and cannot be adopted by the
production driver.

### Current storage and activation gates

Moto free space was 9,289,285,632 bytes before and 9,285,144,576 after the
retry (8.647 GiB). The 4,141,056-byte change includes normal device activity;
no new release was extracted. Mac Data had 34,900,048 KiB free and microSD
53,520,896 KiB free at closeout. Moto remains below the 20 GiB warning and
10 GiB large-operation threshold.

Fresh production preparation still needs a private package copy, payload
scratch, expanded release and paired preparation/final checkpoints. The
previous component estimate is approximately 1.29 GiB, including two envelope
copies, one payload scratch, 745,197,568 bytes of expanded allocation, two
approximately 47.8 MB checkpoints and 80 MiB margin. Retain the conservative
1.80 GiB allowance and signed storage guard. At the latest reading this leaves
approximately 6.85 GiB free under that allowance. Recheck free space, database
and configuration sizes, identity, trust, backup and external assignments
immediately before activation. Stop if the budget or any gate fails.

GO denotes technical readiness for a separately authorized controlled
production activation of this exact envelope. Obtain explicit authorization
for the maintenance window, fresh paired checkpoints and the revised free-space
projection before starting. No automatic rollback or restoration is authorized.

[Sanitized retry evidence](evidence/offgrid-v1-fixture-revalidation.json) and
[focused retry helper](../scripts/termux_v1_fixture_revalidation.py).

## Previous physical managed-upgrade validation — initial NO-GO

The exact signed `39032f8` → `3a9bd83` envelope
(`075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c`)
was exercised on the Moto in an isolated synthetic runtime. Production remained
on `39032f8`, HTTP 200, SQLite integrity ok, schema 0 and 33 ledger rows.
No production activation or service interruption occurred.

The production trust binding passed read-only against the live runtime.
The isolated run authenticated the production signature, bootstrapped five
signed tools, verified sequential extraction and the full staged inventory,
loaded the native SQLite addon, rejected an invalid transaction ID, and
verified the paired checkpoints. Preparation took 101.146 seconds. Isolated
managed activation took 45.519 seconds including verification and startup,
returned HTTP 200, preserved the schema, ledger, APP_KEY and synthetic content,
and retained the previous release. The isolated supervisor was stopped.

The final page check failed with HTTP 500 after `/login` redirected to
`/home`. The isolated baseline inherited a synthetic custom-card fixture with
integer millisecond timestamps. Lucid rejects the integer
`CustomServiceCard.created_at` with `E_INVALID_DATE_COLUMN_VALUE`. Both the
baseline and target contained the same integer fields. The model is unchanged
between the two revisions, and the live production card uses text timestamps.
A local focused Lucid check rejected the integer and accepted SQL datetime
text. This supports a fixture error, but the final Home page and frontend
asset still require a successful physical check. No package change was made.

The local validation harness now normalizes only the newly copied synthetic
fixture. Its two focused tests passed. The separately authorized physical retry above resolved the fixture failure.
The production data and original retained fixture were not modified.

### Storage and retained artifacts

- Initial internal free: 10,705,502,208 bytes (9.970 GiB).
- Lowest sampled free: 9,250,361,344 bytes (8.615 GiB).
- Peak observed free-space reduction: 1,455,140,864 bytes (1.355 GiB),
  within the authorized 1,932,735,283-byte allowance.
- Final free: approximately 9,409,941,504 bytes (8.764 GiB).
  The free-space delta includes any unrelated device activity.
- The isolated root allocated 1,028,943 KiB; the target release allocated
  727,941 KiB. The signed transport archive remains on microSD at
  `/storage/FF72-BBDE/Download/offgrid-v1-075f633b.tar.gz`.
- The stopped isolated runtime is
  `$HOME/offgrid-update-v1-validation-20261225-c24d996`. Its completed
  transaction is `f4a5c1018b4948fa85b1ffef95359990`; the target release,
  signed package, paired checkpoints and source references remain intact.
  It is not a production prepared transaction and cannot be adopted by the
  production driver. No retained artifacts were deleted.
- Production requires a fresh private preparation and fresh paired checkpoints.
  The current production SQLite page count represents 47,775,744 bytes and
  configuration files total 31,306 bytes. Recheck these, free space and
  external assignments before any authorized activation. The 1.80 GiB guard
  remains conservative. No new production staging was created.

See the [sanitized physical evidence](evidence/offgrid-v1-physical-validation.json)
and [validation harness](../scripts/termux_v1_managed_validation.py).

## Prior local managed-upgrade envelope readiness

**Physical execution and production activation remain NO-GO pending authorization.**
The feature freeze remains in effect. Production was last accepted at
`39032f8` in `fb0bdbb`. The intended application release is
`3a9bd838cfa97c404f3c8becd44e483dbbc8450c`. No Moto staging,
service interruption, migration, restoration, rollback or retained-artifact
cleanup occurred in this preparation.

### Exact artifact and provenance

- Signed envelope [local artifact](../dist/6b-final/offgrid-managed-39032f8-to-3a9bd83.tar.gz), 152,900,965 bytes.
- SHA-256 `075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c`.
- Production Ed25519 SPKI SHA-256 `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
- Signed manifest SHA-256 `6702bb985e41ce7add1bdd6f0c5d7b9d6a9ae214e53f592eba4c39db4096d9d4`.
- Tooling revision `c24d99674a3b88246b15ba7be86bc694913ce44c`.
  The application revision and tooling revision are distinct. The compiled
  assets came from the verified `a48a287` Android archive. Runtime application
  sources, migrations and dependency declarations are unchanged from that
  build to `3a9bd83`. The package records this provenance. The application
  package version remains `0.0.0`, with release designation `1.0.0`.
- The signing key was used in place inside the verified encrypted Mac vault.
  No private key was transferred or written outside it. The previous candidate,
  application archive and recovery artifacts remain preserved.

### Driver and verification

The new owner-confirmed Termux driver binds the managed `39032f8` source
pointer, running Node working directory, pinned source supervisor, private
runtime and installed production public-key fingerprint. It requires the exact
signed source/target pair, Node 24 / ABI 137 and the unchanged schema and
migration ledger. It verifies the staged inventory and native SQLite addon,
retains the previous release, creates paired checkpoints, uses the shared
exclusive update lock, and records transaction phases. Failures after
quiescence require explicit recovery. Browser production activation stays disabled.

The signed envelope includes the sequential extractor, signed-symlink staged
verifier, managed driver, legacy helpers and a narrow authenticated tool
bootstrap. The bootstrap extracts only the five signed tools into a new private
directory. Its independently pinned source SHA-256 is
`23c2990ea0519cdcc81c98a700ff0c3178caec7ad8a6a34d1112d7769ffeaa9d`.
The bootstrap must itself be obtained from the pinned trusted source and
verified before execution. It does not activate a release.

Fourteen focused synthetic tests passed, including real untrusted/tampered
signature rejection, signed-link and staged-file tampering, lock symlink
rejection, key continuity, native-probe failure, transaction cancellation and
failure without automatic rollback. The final production signature, complete
58,277-file / 59-symlink inventory, checksum list, five AArch64 ELF addons,
and bundled tool provenance passed local verification. The authenticated
bootstrap independently extracted the five tools from the exact envelope.
Android native loading and managed startup remain unverified for this release.
See the [verification utility](../scripts/verify-offgrid-managed-envelope.py)
and [sanitized artifact summary](evidence/offgrid-v1-managed-envelope-summary.json).

### Storage and safety gates

Read-only ADB showed Moto internal free space of 10,456,948 KiB before and
10,456,776 KiB after the local work (9.97 GiB), and microSD free space of
53,670,272 KiB. Mac Data free space was approximately 34 GiB before and
after. The local verification used disposable task-owned scratch, removed
after verification. No Moto artifacts were created or removed. The Moto is
below the 10 GiB large-operation approval threshold.

The payload is 150,384,102 bytes and expands to 554,693,716 logical bytes.
A 4 KiB block model for files, directories and links estimates 745,197,568
bytes on Android. Mac extraction allocated 710,556 KiB. Allowing two
envelope copies, one payload scratch, the expanded release, two historical
47,805,284-byte checkpoint estimates, and 80 MiB margin gives approximately
1.29 GiB incremental peak. This assumes no extra internal transport copy and
must be refreshed against actual database/configuration sizes and filesystem
allocation. The implemented signed guard is deliberately more conservative.
Including the incoming envelope and verification scratch, it requires about
1.80 GiB free at the start, projecting approximately 8.17 GiB remaining.
The guard checks 1,536 MiB plus 16 MiB after opening the package. Do not stage
or run without fresh explicit storage and device authorization.

### Remaining approvals and checks

1. Authorize transfer and isolated physical validation, including the storage
   budget. Verify the pinned bootstrap hash and envelope SHA-256 before use.
   A fresh read-only production identity, storage, health, database integrity,
   key/trust and external assignment check is still needed at execution time.
   ADB loopback health returned HTTP 200 in this preparation. The old LAN
   address timed out and the Moto currently reports `192.168.1.66`; LAN
   reachability was not established from this Mac. Private runtime identity
   and database integrity were not revalidated over ADB.
2. Validate the Android native addon, private tool bootstrap, exact-pair
   preparation, managed startup and state preservation in a genuinely isolated
   runtime. No browser production activation. Do not use production data for
   rehearsal. The production CLI is intentionally bound to `nomad-m2b`;
   an isolated harness must keep that binding intact.
3. Obtain separate explicit production migration authorization after physical
   validation. Revalidate the independently encrypted backup and its currency,
   all 13 authorized roots, existing content assignments and optional services.
   The Mac encrypted copy is on a different device from the Moto but shares
   the Mac's disk failure domain. Preserve the external HDD copy requirement
   when available. Fresh paired DB/config checkpoints are required after
   managed quiescence. Retain the legacy installation, active release and both
   prior checkpoints. Stop on any failed gate; no automatic rollback.

The intended sequence is `39032f8` → `3a9bd83`. Do not rerun the legacy
migration. The prior 29.419-second downtime is historical evidence only;
final upgrade downtime has not been measured.

### Earlier preparation and migration evidence

The following sections preserve the earlier preparation and acceptance record.
Their unsigned-package and unimplemented-driver observations are historical
and superseded by the current section above.


## Final v1.0.0 upgrade preparation — NO-GO for deployment

Milestone 6B is closed for the completed `a35452f` → `39032f8` migration
accepted at `fb0bdbb`. Production remains on
`39032f83a24bffdc21ccaec3dfd79b0011860a84`. The proposed final release is
`3a9bd838cfa97c404f3c8becd44e483dbbc8450c`. The feature freeze remains in force.
No production activation, restart, restoration, rollback or cleanup occurred.

### Candidate and compatibility

The existing unsigned archive
`dist/8-final/offgrid-android-arm64-a48a287.tar.gz` is 153,020,121 bytes,
SHA-256 `fcdd93812fd6f60e1596abb7277eebde119f79a2864d705fbdc4b0d5ac1b7a79`.
Its metadata identifies `a48a28772a42ed5e1b2bd6f8f46a98a5436ea4e1`, not
`3a9bd83`. The latter adds documentation and a focused test plus a Compose
change outside the packaged runtime. The existing compiled application can
be reused after validating this source equivalence and recording provenance.
The archive's applicationVersion field is `0.0.0`; v1.0.0 is the release
designation. Do not silently relabel it as an already signed production update.

The archive contains 58,275 regular files and 59 symlinks, with 554,659,989
logical extracted bytes. It targets Android ARM64/Bionic, Node 24 / ABI 137.
The lockfile and dependency declarations match `39032f8`; database migration
sources and update resources are unchanged between the two revisions.
The previous build, typecheck and archive checks remain valid evidence for the
existing archive. Final managed-upgrade startup has not been physically tested.
Session defaults change from two to 24 hours and the final release adds the
persistent session registry and runtime identity guard. Verify session behavior,
configuration, APP_KEY continuity, LAN/loopback listeners, Kolibri gateway and
all storage assignments in the targeted isolated rehearsal.

### Tooling and signing

The sequential extractor and staged-link verifier are host-side operations.
They do not require rebuilding application JavaScript or native dependencies.
The existing archive nevertheless bundles the old updater
(`783d256f…`) and first-migration driver (`da27038d…`). Refresh the bundled
installation tools from the corrected source when repackaging, recording their
hashes and provenance. The verified driver at `343d644` is pinned to the
legacy `a35452f` → `39032f8` transition. Its identity check requires a
legacy checkout with no managed pointer. The production trust adapter likewise
binds the supervisor to that checkout. The browser adapter explicitly marks
managed production releases ineligible. None may be bypassed or used unchanged
for this managed-to-managed upgrade.

Prepare and review a narrowly scoped managed `39032f8` → `3a9bd83` driver
and trust binding, including source pointer and process identity, exact
signed target, safe sequential extraction, signed staged-link verification,
paired checkpoints, transaction locking and failure handling. Keep browser
activation disabled. Produce a production-format signed envelope with
`supportedFrom` bound to the actual managed source and validated schema,
exact release identity, file/link inventory, storage bounds and native ABI.
The existing fresh-install archive is not that envelope. Record the new archive
and signature hashes only after it is built and verified.

The mounted vault's public Ed25519 SPKI fingerprint matches the established
production key `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
Reuse that key in the encrypted vault only after the manifest and driver are
reviewed. No private key was read or copied and no new signature was created.
Confirm the installed public trust and fingerprint at the managed preflight;
no new key or trust installation is proposed.

### Recovery and storage

The completed migration retained the legacy release and verified paired
checkpoints. Its final checkpoint is a pre-activation snapshot, and the
independent encrypted backup predates this release. Establish backup currency
and recoverability for the active managed runtime before deployment. Capture
and verify a fresh paired database/configuration checkpoint after quiescence,
preserve APP_KEY, the active release and all external assignments, and retain
a current independently encrypted backup. Do not restore or downgrade
automatically. External libraries remain separately protected.

Read-only ADB storage measured 10,459,412 KiB (9.97 GiB) free on the Moto
internal volume and 53,670,272 KiB on microSD. Mac Data had 35,799,164 KiB
free. The Moto is below the 10 GiB large-install threshold. No large install
was started. Plan conservatively for **1.5 GiB incremental**, leaving about
**8.47 GiB**, subject to fresh approval and measurement. This is an estimate:
two private package copies up to 220 MiB each, up to two verification
scratch allocations of 210 MiB each, 529 MiB expanded release, two roughly
46 MiB checkpoints and 16 MiB margin total about 1,497 MiB. The existing
release and recovery artifacts are already present and retained. An additional
transport copy on internal storage would add its full size. Recalculate from
the signed manifest, actual checkpoint size and allocation before transfer.
Mac repackaging should reuse compiled assets and dependencies; budget a
separate task-owned temporary workspace and final package, and recheck space.

### Decision and remaining approvals

**NO-GO for activation.** The final application payload is a suitable
candidate for a separately validated managed upgrade. The host-side managed
driver/trust integration, corrected tooling repack, signed exact-pair envelope,
current recovery protection and targeted isolated managed-upgrade validation
remain outstanding. Reuse the accepted first migration and existing build
evidence. Do not repeat the legacy migration.

Obtain approval for any physical isolated rehearsal and its storage, then
explicit authorization for the exact signed package, storage reduction below
10 GiB, managed interruption, fresh final checkpoint and activation. Confirm
health, revision, SQLite/ledger, user state, configuration, all authorized
roots, optional services, LAN and private listeners after startup. Stop on
failure and request separate recovery authorization. No production operation
is authorized by this report.

## Controlled production migration — complete

**PASS for the authorized `a35452f` → `39032f8` migration.**
Transaction `528cc824-c19e-4fe6-b19e-8ce819847ac7` completed using
the existing reconciled stage and the corrected driver at `343d644`.
The signed package SHA-256 remained
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`.
No second extraction or release copy was made. The legacy installation,
backups and both paired checkpoints remain preserved.

Activation took 60.449 s including signature and staged-file verification.
The measured stop-to-HTTP-200 upper bound was **29.419 s**. The activation
transaction completed, the managed pointer and live Node working directory
matched the full `39032f83a24bffdc21ccaec3dfd79b0011860a84` revision,
and health returned HTTP 200. SQLite integrity passed, schema remained 0,
and the migration ledger remained at 33 rows.

All 13 authorized storage roots remained accessible with unchanged assignments.
Persistent configuration matched, and optional-service presence and observed
process availability were unchanged. Comparison against the final paired
checkpoint covered 28 tables. Only `installed_resources` differed, with
five rows before and after, no additions or removals, and only
`installed_at` changed on those rows. The existing map/ZIM inventory
synchronizers write this timestamp on update. No critical user-data tables
changed. The checkpoint checksums and SQLite integrity passed.

Moto free space was 10.019 GiB before activation, with a sampled minimum
of 9.87 GiB and 9.98 GiB at verification. A follow-up read-only check
reported 10,710,413,312 bytes (9.98 GiB). MicroSD had 53,670,272 KiB
free; Mac Data had 35,967,472 KiB free. The 213.8 MiB incremental budget
was not breached. No cleanup, rollback, restoration or deployment of
`3a9bd83` occurred. The separate final-release deployment remains
unauthorized.

## Staged-release verifier correction — GO for reuse

The original verifier used `os.walk`'s directory list to recognize links,
but classified links to files in the file list as special files. It now scans
without following links, checks each exact signed link target, rejects
escaping or chained targets, resolves each link to its signed in-release
target, and hashes all regular files. Missing, extra, hard-linked and special
files are rejected.

The 59-link fixture comes from the authenticated `39032f8` manifest.
Five focused verifier tests and two reconciliation tests passed. The original
Ed25519 manifest signature and package SHA-256 were independently checked;
the package remains
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`.
The corrected driver SHA-256 is
`6081692d61cb44c04ec1de5c16d60cc51f82685c2410e4dc97e3267f65d7ca66`.

The existing transaction `528cc824-c19e-4fe6-b19e-8ce819847ac7` was
`failed-preparation` with no pointer switch, service interruption or final
checkpoint. The supported `reconcile` command revalidated the production
identity, trusted package, paired checkpoint and entire existing staged
inventory under the update lock. It recorded the prior failure and returned
the transaction to `prepared` without activation. All 58,241 files and
59 links verified on the Moto. Reconciliation took 48.906 s. The existing
stage is reusable without extraction or a second release copy.

The activation path independently rechecks the signed package and staged
inventory, validates the live schema and ledger, then creates and verifies
a fresh paired checkpoint after managed quiescence. Its supervisor and
runtime paths remain bound to the verified legacy checkout. No other
pre-activation incompatibility was found in the checked paths. Actual
activation and post-start acceptance remain untested and require separate
authorization. Production remains `a35452f`, HTTP 200, SQLite `ok`,
schema 0 and ledger 33. Downtime was zero.

Moto free space was 10,757,185,536 bytes before reconciliation and
10,757,656,576 bytes afterward. The conservative incremental estimate for
a future activation is 224,169,920 bytes (213.8 MiB), comprising up to
159,587,420 bytes of package-verification scratch, approximately 47,805,284
bytes for the fresh paired checkpoint and a 16 MiB margin. These allocations
normally occur sequentially. Allow for database/configuration growth and
recheck capacity immediately before activation. No second staged release
or package copy was created. No cleanup or service interruption occurred.

## Controlled migration attempt — NO-GO after staged verification

The authorized `a35452f` → `39032f8` attempt stopped before service
interruption or pointer activation. Production remains `a35452f`, HTTP 200,
SQLite integrity `ok`, schema 0, ledger 33. No database migration,
restoration, rollback or cleanup occurred. Downtime was zero.

The corrected sequential extractor completed on the Moto in **63.885 s**.
Preparation took **75.772 s**, including the verified paired checkpoint.
The activation attempt stopped after approximately 22.6 s of staged-release
verification. There was no completed migration duration. Transaction
`528cc824-c19e-4fe6-b19e-8ce819847ac7` is `failed-preparation`,
with its stage, package and checkpoint retained. No current pointer exists.

Read-only diagnosis found 58,241 signed regular files and 59 file symlinks.
All symlinks matched the signed inventory and there were zero inventory
mismatches. The driver's `verify_staged_release` handles directory
symlinks in `os.walk`'s directory list but rejects file symlinks in its
file list as unexpected special files. The verifier failed closed before
the supervisor stop. A targeted correction must validate file symlinks
against the signed link inventory without following them, with focused tests
for valid and invalid links. The failed transaction requires explicit
supported handling before another attempt. No change or retry was made
after this verification failure.

The signed package remains
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`.
The checkpoint verified. Final post-activation user-data, optional-service
and storage-root comparisons could not be completed because activation did
not occur. Preflight verified 13 authorized roots and unchanged persistent
configuration. No candidate package was rebuilt.

Moto free space was 11,908,468,736 bytes before preparation, with a sampled
minimum of 10,559,746,048 bytes during preparation and 10,772,054,016 bytes
(10.03 GiB) at closeout. The 3.03 GiB estimated peak remained within the
approved budget. Mac Data had 34,141,964 KiB free at closeout. Retained
staging and recovery artifacts remain in place.

The runner initially stopped on an overly exact byte comparison and a
start-only 10 GiB threshold. Read-only checks also identified two new
framework session files; the persistent configuration files matched the
checkpoint. These wrapper checks were corrected before the activation
attempt. The staged-release verifier failure above is the remaining blocker.

## Sequential extraction correction — GO for renewed migration authorization

The corrected host-side driver and extractor passed focused tests and a
non-activating Moto preflight. Production remains `a35452f`, HTTP 200,
SQLite integrity `ok`, schema 0 and ledger 33. No production service was
interrupted, no database migration or pointer switch occurred, and downtime
was zero. Actual activation still requires renewed owner authorization.

The seekable gzip reader extracted in signed-manifest order rather than tar
order, causing 28,789 backward seeks and an estimated 6.86 TiB of repeated
decompression. The replacement streams tar members in archive order, validates
the signed inventory and each file hash, rejects unsafe links and paths, and
retains the existing signature and native-module checks. The outer container
also streams once per verification invocation. The driver records interrupted
preparation and releases the lock. The isolated overlay packager's duplicate
per-file reads were also replaced with hashing during the copy. The fixed-size
AI recovery archive has five members in archive order and no equivalent
per-file rewind pattern.

On the Mac, the exact signed `39032f8` package
(`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`)
verified and extracted in 17.942 s, including 0.821 s for the outer container
and 17.121 s for the payload. One outer and one inner gzip pass were measured.
The full driver performs additional bounded outer verification passes.
58,241 regular files and 59 symlinks were validated, totaling 554,146,580
logical file bytes. The retained benchmark tree occupied 886,571,008 allocated
bytes (845.5 MiB), an observed upper estimate for this extraction run.
Mac native Android module loading was not tested in that benchmark.

The supported cancellation mechanism marked transaction
`dbc1a2b8-6e18-47b1-856d-9ce4cc91aacd` cancelled. Before cancellation,
identity, package copies, absence of checkpoints and pointer switch, and
no service interruption were verified. The lock was released, no active
transaction remains, and the 3,718-file partial stage (51,045,124 logical
bytes) and transaction evidence remain intact. No manual deletion occurred.
A synthetic reverse-order single-pass extraction also passed on Termux.

The non-activating preflight verified the exact signed package, production
identity, trusted key, supervisor path, manifest paths, configuration and
storage checks. The managed pointer and candidate release remain absent.
Focused tests passed 5/5 sequential extraction, 10/10 migration driver,
and the synthetic Android overlay regression. No candidate rebuild or
re-signing was performed. Host-side extractor SHA-256
`b1b235a50391d89e79da58e90ffb49e22a5608b13fceff227b8a7fee647ed8d9`;
driver SHA-256 `7713f7458599eb1ecfa37c6cba444663751f870c6b1b42cc780ac4ea11eb7d52`.
These changes are migration infrastructure and do not alter the signed package.

The fresh calculated peak is 3,253,851,260 bytes (3.03 GiB), with the
signed 4 GiB requirement still enforced. Moto private free space was
11,908,710,400 bytes (11.09 GiB), projecting 8,654,859,140 bytes
(8.06 GiB) after the estimated peak. This is below the earlier approved
8.53 GiB projected floor, so renewed storage and migration authorization
are required. Moto shared microSD had 53,670,272 KiB free. Mac Data had
34,196,812 KiB free after the benchmark, versus 35,157,848 KiB before
the task; the benchmark directory remains at
`/private/tmp/offgrid-6b-sequential-benchmark-1`. The production vault
had 146,608 KiB free. APFS free-space changes can include unrelated
allocation. No retained artifacts were removed.

Before a new attempt, recheck live identity, trust, backup, storage and
transaction state. Use the corrected driver only under fresh authorization.
Production browser activation remains disabled. No restoration, rollback,
service restart or cleanup is authorized by this result.

## Authorized migration — stopped during preparation

**NO-GO. Production remains on `a35452f`.** The authorized `1c36f88`
driver passed the live identity, signature, backup, configuration, 13-root
storage and capacity checks. The estimated peak was 3,253,850,168 bytes.
Private staging began, but preparation was interrupted before activation.

The existing extractor iterates manifest order while seeking in a gzip tar
whose member order differs. Analysis of the unchanged signed payload found
28,789 backward seeks among nonempty files. Replaying the uncompressed
stream in that order would require approximately 6.86 TiB of decompression.
After about 931 seconds, only 3,718 files had been staged. Preparation was
interrupted to avoid an unbounded multi-day CPU workload. This is an
estimated total, not a measured completed extraction.

The retained transaction is `dbc1a2b8-6e18-47b1-856d-9ce4cc91aacd`,
phase `extracting`. Its private incoming package, transaction package and
partial staging tree remain. The partial tree contained 51,045,124 logical
bytes and 61,644,800 allocated bytes. No paired checkpoint was recorded,
the pointer did not switch, and no production service stop or startup ran.
No rollback, restoration or manual cleanup was performed. The incomplete
transaction blocks another preparation until separately authorized handling.

Read-only closeout found one legacy process, HTTP 200, SQLite integrity
`ok`, schema 0 and 33 migration rows. Production downtime was zero.
Moto free space was 12,022,890,496 bytes (11.20 GiB), versus
12,409,380,864 bytes at preflight. MicroSD had 51.18 GiB free and Mac Data
had 24.87 GiB free. The signed package and encrypted backup remain unchanged.

Before another attempt, authorize a narrowly scoped sequential-stream
extraction correction with signed-manifest, path, link, size and hash
validation, plus focused archive-order regression tests. The signed
candidate need not be rebuilt. Separately authorize cancellation of this
exact pre-activation transaction through the supported driver, retaining its
artifacts. Recheck storage and live gates, then obtain renewed migration
authorization. No automatic cleanup or rollback is authorized.

## Earlier supervisor-path correction


## Supervisor-path correction — GO for renewed authorization

The migration driver now resolves `install/termux_core.sh` from the canonical
legacy checkout root, one level above `admin`. It checks the checkout and
script ownership and permissions, rejects aliases, and pins the supervisor
SHA-256 to `ce86fd4b45694afe50cb23c0e559750f79f2c33fc43f85f3fdc08b661779bddd`
from `a35452f`. The same check runs in production context validation and
immediately before each managed lifecycle invocation.

Nine focused disposable tests passed, including the real checkout layout,
a misleading `admin/install` fallback, missing and tampered scripts,
symlink and unsafe-permission rejection. The corrected driver SHA-256 is
`929b4109f769d67e3f0cac1e8aa706a199abdcb6a2f04e0979e64ccadcdb3dbc`.

The corrected driver passed the non-activating Moto preflight. It accepted
the live source, production trust and signed candidate, the canonical
supervisor and its default environment binding. The database was `ok`,
schema 0, ledger 33, health HTTP 200. No active transaction, managed pointer,
target release or config symlink was found. Signed manifest paths were
validated. The candidate SHA-256 remains
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`.
The encrypted vault backup hash still matches the shared microSD copy.
The documented frontend build discrepancy remains unchanged.

The private `update/incoming` directory is absent. This is an expected
preparation prerequisite. Under renewed migration authorization, create the
private directory with mode 0700 and stage the verified package as a
Termux-owned 0600 file there before invoking `prepare`. The existing
`update/preflight-39032f8.tar.gz` is outside `incoming` and cannot be passed
directly to `prepare`. Recheck capacity and all live gates before staging.
The driver and candidate were not installed or activated during this task.

Moto private free space at preflight was 12,409,810,944 bytes. At closeout
shared internal space was 12,118,920 KiB (11.56 GiB), microSD was
53,670,272 KiB (51.18 GiB), and Mac Data was 26,128,864 KiB (24.91 GiB).
No production staging, checkpoint, migration or restart was performed.
The prior 3.03 GiB peak estimate still applies subject to fresh measurements.
No cleanup or permission changes were made.

**Renewed authorization required** — “I authorize the controlled
`a35452f499538117374483e21d0d40764a9324a6` →
`39032f83a24bffdc21ccaec3dfd79b0011860a84` production migration using the
corrected driver SHA-256 above and signed package SHA-256
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`.
I authorize private incoming staging, fresh paired checkpoints, the managed
OFFGRID interruption, activation and startup. Preserve external content and
recovery artifacts. Stop on failure and request approval before restoration
or rollback.”

## Earlier stopped migration attempt


## Authorized migration attempt — stopped at preflight

**NO-GO. No migration was started.** The owner authorized the exact
`a35452f` → `39032f8` migration, with a stop on any failed safety gate.
The live production driver context and signed package verified, health was
HTTP 200, SQLite integrity was `ok`, schema 0 and the ledger 33 rows. The
backup hash matched and no active transaction or managed pointer existed.

The final supervisor-path gate failed. The pinned driver calls
`<source-admin>/install/termux_core.sh`. That path does not exist on the
Moto. The actual verified script is
`<source-admin>/../install/termux_core.sh`, SHA-256
`ce86fd4b45694afe50cb23c0e559750f79f2c33fc43f85f3fdc08b661779bddd`,
matching the `a35452f` Git tree. The driver's test fixtures create the
supervisor under the source-admin directory and therefore did not catch
this real checkout layout. Do not invoke activation with this driver.

No prepare or activate command ran. No checkpoint, transaction, pointer or
release was created, and no service was stopped or restarted. Active
production remains the legacy `a35452f` source installation. Downtime was
zero from this task. Post-migration checks are not applicable.

The read-only gate measured 12,409,008,128 bytes free on the Moto. At
closeout internal storage reported 12,118,132 KiB (11.56 GiB), microSD
53,670,272 KiB (51.18 GiB), and Mac Data 26,201,852 KiB (24.99 GiB).
The authorized 3.03 GiB peak was not consumed. No cleanup was performed.
The encrypted vault backup and signed package hashes still matched.

A narrowly scoped driver correction needs separate approval after this
stop. Bind the supervisor to the verified legacy checkout root and its
expected script hash, reject missing or aliased paths, and test the real
checkout layout with disposable fixtures. Revalidate the live driver gate
and request renewed authorization before any migration. Do not copy a
supervisor into the application source tree to work around the mismatch.
The previously documented generated-frontend discrepancy remains open;
no byte-identical legacy build provenance is claimed.

## Previous successful non-activating preflight

**GO for a separately authorized controlled migration from `a35452f` to
`39032f8`.** The non-activating preflight passed after the authorized legacy
identity correction and public trust installation. Production has not been
migrated. Browser-based production activation remains disabled. The final
release `3a9bd83` remains a separate, separately validated second step.

## Legacy identity and trust

The live supervisor resolves to the source checkout
`nomad-src-ai-a35452f/admin`, with persistent runtime `$HOME/nomad-m2b` and
`$HOME/.nomad_env`. The checkout lacked `release.json`. All 906 tracked
admin files matched the Git tree of
`a35452f499538117374483e21d0d40764a9324a6`. All 677 non-public build files
in the source-matched recovery package matched the live build. Generated
frontend assets differ between independent builds. Of 87 reference JS/CSS
assets, 29 matched after normalizing asset-name hashes and 58 differed.
Exact frontend build provenance was not established.

The authorized `admin/release.json` records the verified **source-tree**
revision, `installType: source`, and explicit legacy evidence and limitations.
It does not claim a signed or managed release. The existing driver accepted
the complete production context, identity, signed manifest, schema 0 and
33-row migration ledger. No application code,
database, pointer or service was changed.

The approved Ed25519 public key is installed only under the private production
trust namespace, mode 0600. Its SPKI SHA-256 fingerprint is
`43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.
The production adapter accepted the exact signed `39032f8` package, SHA-256
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`.
The driver accepted its source/target binding and migration-free manifest.
Unsigned, untrusted and tampered test inputs were rejected. The signed
package was copied into the private update directory for adapter verification
and retained as `preflight-39032f8.tar.gz`. No private key was transferred.
No activation, restart, restore or rollback was performed.

## Backup, state and storage

The encrypted Mac vault and shared microSD backup each match 56,915,659 bytes
and SHA-256
`80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`.
The interim vault is independent of the Moto but shares the Mac's internal
disk failure domain. The external HDD copy remains desirable when available.
The backup is application state and references external content; it does not
copy those libraries. Preserve all existing copies and external assignments.

The Moto returned HTTP 200, SQLite integrity `ok`, schema 0 and 33 ledger
rows. The persisted APP_KEY passed its minimum-length check. No configured
or process-environment key override was present; the application loads the
persisted key. Read-only path checks resolved four assigned references and
13 authorized roots as writable, including dynamically discovered removable
storage. These checks do not exercise file writes or service playback.

Before this task, Mac Data available space was 26,249,896 KiB and Moto
internal space was 12,279,680 KiB. At closeout Mac Data had 26,267,888 KiB,
Moto internal had 12,121,312 KiB (11.56 GiB), and microSD had 53,670,272 KiB
(51.18 GiB). Moto free space is below the 20 GiB warning threshold. The
retained private signed-package copy occupies 153,096,810 bytes plus small
identity/trust metadata. No cleanup was performed. The non-sensitive preflight helpers and their
results remain in the task’s shared Download directory. Mac free-space
changes can include unrelated filesystem allocation and are not attributed
to this task.

Paired database/configuration/environment size was 47,804,010 bytes. The
driver's conservative calculation was 2,699,702,678 bytes including its
2 GiB margin. Adding the expanded release gives a 3,253,849,258-byte peak
allowance, leaving approximately 8.53 GiB from the preflight free space.
The signed 4 GiB requirement exceeds the driver minimum. Recheck storage
immediately before the maintenance window. The isolated rehearsal measured
63 seconds preparation and 17 seconds for the activation command; actual
production downtime remains unmeasured.

## Authorized sequence and remaining gates

1. Obtain explicit approval for the exact first-stage migration and its
   managed maintenance window. Revalidate identity, trust, health, storage,
   external assignments and backup hashes immediately before preparation.
2. Use the pinned Termux driver to prepare the exact signed package and
   create its paired checkpoint. Under the authorized maintenance window,
   quiesce through the managed supervisor, create and verify the final paired
   database/configuration checkpoint, and activate the candidate.
3. Verify health, SQLite integrity and ledger, APP_KEY/configuration pairing,
   managed pointer, service and LAN boundaries, and unchanged external
   assignments. Preserve the legacy source and checkpoints. On failure stop
   and request separate recovery approval. Do not automatically roll back or
   downgrade the database.
4. Separately validate and authorize the managed upgrade from `39032f8` to
   `3a9bd83`. Do not substitute the final package for the approved first stage.
   The final package is separately identified as `a48a287` application code
   in the `3a9bd83` release documentation. A direct `a35452f` → `3a9bd83`
   path has no exact-pair driver or physical rehearsal and requires separate
   validation. Budget the second stage separately while retaining both
   releases and their paired checkpoints.

**Authorization for the stopped attempt** — “I authorize the controlled Termux production
migration of `$HOME/nomad-m2b` from
`a35452f499538117374483e21d0d40764a9324a6` to
`39032f83a24bffdc21ccaec3dfd79b0011860a84`, using signed package SHA-256
`01aee39b24c889cc1cd729e6029a22a5ed54793121fe6ee0727a18285dee6016`.
I authorize the necessary managed OFFGRID service interruption, fresh paired
database/configuration checkpoints, activation and managed startup for this
migration window. Preserve external content and all recovery artifacts.
Stop on failure and request my approval before any restoration or rollback.”

The owner granted this authorization for the stopped attempt. No production
migration was executed. A corrected driver requires renewed authorization.
