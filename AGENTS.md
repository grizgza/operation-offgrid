# Repository-wide working instructions

## Storage management

Follow the reusable [milestone acceptance procedure](docs/MILESTONE_ACCEPTANCE_PROCEDURE.md) for every deployment and major milestone. Storage checks and cleanup are part of milestone closeout.

- Measure available space on both the Mac development volume and the Moto before and after every deployment or major milestone. Report the measurements, task-attributable storage growth, temporary artifacts removed, and any unresolved storage impact.
- Warn when Moto shared storage has less than **20 GiB** available. Do not begin a large installation, build, or content download below **10 GiB** available without explicit user approval. Estimate peak storage first, including archive, extraction, staging, active and rollback copies.
- Reuse project-specific build, package, test, and temporary directories when practical. Avoid duplicate build trees and retain only final acceptance evidence and deliverables.
- After successful installation and acceptance, remove task-created transferred archives and extracted staging directories only when a verified distributable copy exists elsewhere. Remove isolated test runtimes only after acceptance evidence is preserved and they are no longer needed for recovery or a follow-on milestone.
- Maintain documented retention policies for logs, backups, temporary files, and superseded runtime versions. Recheck references, ownership, links, and recovery dependencies before proposing removal.
- Never automatically delete production databases, user files, credentials, Plex media, offline maps, Kiwix libraries, educational content, AI models, or other intentional offline resources. Never interrupt production, modify removable storage, or perform destructive cleanup without appropriate authorization.
- For cleanup of retained artifacts, first produce an exact-path inventory with sizes, purpose, dependencies, recovery role, and estimated reclaimable space. Obtain approval for the specific destructive manifest, then revalidate each approved path immediately before acting. Fail closed on unknown ownership or dependencies.
- Preserve source, Git history, user data, credentials, live databases, simulator/device data, unique deliverables, and unrelated-project artifacts. Temporary cleanup must be limited to artifacts created by the current task.

## External OFFGRID archive

- The preferred destination for accepted, inactive OFFGRID packages, historical builds, QA evidence, screenshots/recordings, and encrypted backups is `/Volumes/5TB HDD/Operation OFFGRID/Offgrid-Archive-Vault.sparsebundle`, mounted as `/Volumes/OFFGRID Archive`.
- Before writing, verify the physical HDD is mounted at `/Volumes/5TB HDD`, the sparsebundle exists, the APFS vault is mounted at `/Volumes/OFFGRID Archive`, and `hdiutil info` reports it encrypted and writable. Confirm expected filesystem identities with `mount`/`df`; fail closed if any check fails. Never create archive output under an unmounted `/Volumes/OFFGRID Archive` path, which could silently consume internal SSD space.
- The external HDD is HFS+ and unencrypted. Put sensitive archives only inside the encrypted APFS vault. Never put the passphrase in command arguments, source files, logs, Git, or beside the sparsebundle. Enter it only through a secure OS prompt and keep it in the owner's approved credential manager.
- Keep active source, dependencies, builds and performance-sensitive work on the internal SSD. Archive only completed/inactive artifacts. Stream archive creation directly into the mounted encrypted vault; use temporary verification extracts on that external APFS volume, not the internal SSD.
- Record source path/revision, archive path/format, logical and allocated sizes, SHA-256, dependency/recovery notes, and verification results in the vault index plus a sanitized project-side report. Verify hashes, inventories, relevant modes/symlinks/hardlinks, and representative restoration before proposing any source removal.
- A verified external archive does not authorize deleting or relocating its source. Obtain separate approval for an exact removal manifest, then revalidate source and archive checksums, active references, open handles, and recovery dependencies immediately before removal.
- If the vault is unavailable, do not silently fall back to plaintext storage on the external HFS+ volume or temporary/internal storage. Report the blocker and stop archival writes.

