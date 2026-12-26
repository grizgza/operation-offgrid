# v1.0.0 release checkpoint and retention review

## Subsequent Termux storage retirement

The six exact extracted installer directories approved in the
[Termux storage audit](OFFGRID_TERMUX_STORAGE_AUDIT.md) were retired after
fresh archive, inventory, link, process and transaction checks. Their retained
archives were verified again. Production health and SQLite integrity passed.
The two large historical recovery environments and all production and
recovery assets remain protected. Package caches were assessed only and
remain in place pending complete offline recovery verification.


## Published release

Annotated tag `v1.0.0` points to the accepted closeout commit
`d04be0e8a80a10f6b61d992ea33150387258b429`. It was pushed and its remote
peeled target verified. The tag records application `3a9bd83`, tooling
`c24d996`, deployment checkpoint `430c83c` and signed envelope SHA-256
`075f633b0b9d5ac35d0d47d93ec9a944e48dbadda2e9fa78839458d66e01ea9c`.
See the [provenance manifest](releases/offgrid-v1.0.0-provenance.json).

Production deployment **PASS** and operational acceptance **CONDITIONAL**
remain distinct. The [acceptance matrix](OFFGRID_CONSOLIDATED_ACCEPTANCE_MATRIX.md)
retains the outstanding backup first-use, authenticated session, boot,
battery, network, SD reconnection and independent offline recovery checks.
The feature freeze remains in force.

Mac Data free space changed from 34,823,412 to 34,818,768 KiB during
the review. Moto internal free space was 7,761,024 KiB at the first scan
and 7,759,908 KiB at closeout. The microSD remained at 53,520,896 KiB.
Small free-space changes include normal device and filesystem activity.
Only small read-only helper and result files were staged in shared Downloads.

## Read-only review

Two exact historical roots were inspected on the Moto. Both resolve to
themselves, are Termux-owned, and have matching isolated markers and
production-targeting-disabled descriptors. The scan found no hardlinked
regular files, no inbound symlinks in the inspected trees, and only same-root
outbound links. It checked production release, update, config, run and
supervisor trees, retained isolated update roots and source trees without
following symlinks. The scan skipped Git internals and user content.
Production control-file search found no direct path references in 66,159
files. No matching process cwd, command line, open descriptor or memory map
was observed. One process access attempt failed, so visibility is incomplete.
These checks cannot prove absence of all external or future references.

| Exact proposed archival/retirement path | Allocated KiB | Identity and retention |
|---|---:|---|
| `$HOME/offgrid-update-6b3a-20261218-6b3d-44ac931` | 5,942,663 | 6B.3D/6B.4C isolated update runtime; current pointer `e380522`. Four completed and one failed-preparation journal. Nine paired checkpoint manifests, database hashes, SQLite integrity and config hashes verified locally. |
| `$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e` | 4,112,973 | 6B.3C paired recovery drill; current pointer `6b3b-test-a9c10d2`. Completed, cancelled, failed-preparation and recovered journals. Five paired checkpoint manifests, database hashes, SQLite integrity and config hashes verified locally. |

The two roots total **10,055,636 KiB, approximately 9.59 GiB gross**.
This is the maximum estimated recovery if both entire trees can later be
retired. Actual free-space gain can differ. Neither is directly removable
under current authorization. The [sanitized scan](evidence/offgrid-v1-retention-review.json)
contains exact transaction and checkpoint paths and the scan limitations.

## Proposed single operation, subject to approval

1. Preserve both roots and all unique paired checkpoints, journals, previous
   releases, configurations and accepted test evidence. Source and test
   packages can be reconstructed only to the extent their exact artifacts
   remain available; paired state and historical journals are unique.
2. The external encrypted archive vault was not mounted. No independently
   verified full archive of either root was established. The mounted Mac
   production vault is a separate, small vault and is not an approved
   substitute for these archives. Do not put private state on plaintext HDD
   storage or in a temporary internal directory.
3. After separate authorization, verify the physical HDD and encrypted
   writable APFS archive vault, then stream each complete root into it.
   Record checksums, inventories, permissions, links and recovery roles.
   Verify archive readability and representative restoration on that vault.
   Preserve the production vault, offline kit and signing materials.
4. Obtain approval for the exact retirement manifest after archival. Recheck
   canonical paths, source/archive integrity, links, process references and
   recovery dependencies immediately before any removal. If any check is
   ambiguous, retain the path. Measure actual free space before and after.

Protect `$HOME/nomad-m2b`, its active `3a9bd83` and previous
`39032f8` releases, the legacy installation, all production dependencies,
external content, optional services, backups and checkpoints. The completed
v1 isolated validation root and its dependencies remain protected as well.

No archive creation, deletion, permission changes, restart, rollback or
restoration occurred. The 9.59 GiB is a conditional estimate, not approved
or guaranteed reclaimable space.
