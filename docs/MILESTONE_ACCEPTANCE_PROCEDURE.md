# Milestone Acceptance Procedure

Use this checklist for every deployment and major milestone. Storage management is a required part of acceptance, not a separate optional task.

## Before work

1. Record the repository revision and working-tree state. Identify pre-existing untracked files and do not absorb them into cleanup or commits unintentionally.
2. Record available space on the Mac development volume and Moto Android storage. On the Mac, measure the filesystem containing the checkout and any dedicated build volume. On Android, distinguish shared storage, Termux private storage, and accessible removable storage; record mount/access failures rather than treating inaccessible storage as empty.
3. For builds, installs, migrations, or downloads, estimate peak additional storage: package/archive, extracted files, staging, active release, rollback copy, temporary build outputs, and logs. Do not start a large operation if Moto free space is below 10 GiB unless explicitly approved. Warn if it is below 20 GiB.
4. Reuse project-specific temporary and build directories. Record paths created or materially enlarged by the task so closeout can identify its own disposable artifacts.

## Before destructive cleanup

1. Run a non-destructive inventory before proposing deletion. Include Android shared and Termux private storage, accessible removable storage, and all relevant OFFGRID directories. Report exact paths, sizes, ownership/purpose, production references, dependencies, recovery role, unique contents, and estimated reclaimable bytes.
2. Separate production/user content, rollback and recovery material, required acceptance evidence, confirmed disposable task artifacts, and unknown items. Never infer that something is disposable solely from age, filename, duplication, or a newer version being active.
3. Present an exact-path cleanup manifest with expected savings and consequences. Obtain approval for that specific manifest before deleting, moving, or modifying retained artifacts. Unknown ownership or dependencies remain protected.
4. Immediately before approved cleanup, recheck each path, size, checksums where applicable, links, active references, and recovery dependencies. Stop if the path or evidence differs from the approved manifest.

## Closeout

1. Preserve final reports, required screenshots, test summaries, checksums, and essential result bundles. Remove only task-created temporary packaging/extraction trees, transferred installer copies, redundant retries/browser profiles, synthetic data, or isolated test runtimes after their evidence is preserved and any recovery need has ended.
2. Keep production and user data protected, including databases, credentials, Plex media, offline maps, Kiwix libraries, educational content/progress, AI models, books, ROMs, artwork, notes, and removable-storage contents. Do not interrupt production or alter removable storage without appropriate authorization.
3. Recheck Mac and Moto storage and report before/after free space, task-attributable storage consumed where measurable, exact temporary artifacts removed, remaining available space, and any limits in measurement. Explain if a cleanup was blocked or if an artifact was intentionally retained.
4. If Moto shared storage is below 20 GiB, include a clear warning and account for storage before additional installations or downloads. Below 10 GiB, defer large operations pending explicit approval.
5. Record storage impact and cleanup disposition in the milestone acceptance report. If the milestone has no report, include the section in its closeout documentation.

## External archival

Use this procedure when moving accepted, inactive OFFGRID artifacts to the external archive:

1. Check the external drive identity, mount point, filesystem, free capacity, and destination existence. The target is `/Volumes/5TB HDD/Operation OFFGRID/Offgrid-Archive-Vault.sparsebundle`, mounted as `/Volumes/OFFGRID Archive`.
2. Confirm the mounted destination is APFS, writable, and encrypted (`hdiutil info` must report the intended image as encrypted). The external HDD is unencrypted HFS+; never store sensitive archive payloads outside the encrypted vault.
3. Fail closed if the HDD or encrypted vault is not mounted. Verify both mountpoints before every batch so an absent volume cannot turn an intended external write into an internal `/Volumes` directory.
4. Write archives directly to the mounted vault. Preserve existing signed/checksummed archives byte-for-byte. Record exact source and destination paths, revision, size, checksum, format, dependencies, and restore instructions in the encrypted archive index and a sanitized project report.
5. Verify every checksum and archive inventory, inspect required modes and link metadata, and perform representative restoration inside the external vault. Remove only the task-created verification extracts after preserving results.
6. Keep source artifacts until a separate exact-path removal proposal has been approved. Archiving alone never authorizes deletion or relocation.

## Android measurement notes

- Prefer read-only `df` and targeted `du`/file inventories. Measure shared storage and Termux private storage separately where access allows. Use foreground Termux capture for private paths when ADB shell cannot see them; do not bypass Android access controls.
- Inspect removable storage only when mounted and accessible. Do not unmount, remount, format, or change assignments as part of an audit.
- Report measured values with units and distinguish inaccessible paths, estimates, logical size, and allocated size. Avoid double-counting aliases, hard links, shared dependencies, or nested directory totals.

