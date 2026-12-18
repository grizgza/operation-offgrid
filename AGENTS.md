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

