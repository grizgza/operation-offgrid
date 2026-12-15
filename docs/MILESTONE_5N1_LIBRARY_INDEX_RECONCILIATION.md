# Milestone 5N.1 — Library Index Reconciliation

## Cause and correction

Books & Documents queried every retained SQLite index row, even when its
category/location pair was no longer present in the unified storage registry.
The registry removed the assignment correctly. The library merely rendered the
orphaned rows as unavailable, including in Continue Reading. Retro Gaming also
queried retained rows without consistently restricting them to assigned roots.

Library queries now use the current registry assignments before counting,
filtering, sorting and paging. Removing an assignment hides its records
immediately. The database retains document metadata, covers, reading positions,
game favorites, recent activity and artwork references. Reassigning the same
source restores the same identifiers and state after discovery.

An inaccessible or disconnected directory retains its indexed documents as
unavailable. A successful complete scan marks individually missing documents
as absent from the visible library. Scan errors, inspection limits and malformed
archives prevent absence reconciliation for that source. No physical content
is deleted. Retro Gaming retains its existing behavior of hiding unavailable
games until the source can be scanned again.

## Verification

Implementation commits `d712eb0` and `6c4b8a1` passed TypeScript,
the production build and 32 focused document, ROM and storage tests.
Two outdated Retro Gaming test assertions were updated to reflect the
existing storage label and OFFGRID theme tokens.

The Moto deployed `d712eb0` and then final revision `6c4b8a1`.
Both deployments passed HTTP health and SQLite integrity checks with
rollback available. On the first revision, disposable SD documents
verified assignment removal, refresh, reassignment with reading progress,
an unavailable directory and recovery, and removal of a missing file
after a complete scan. The final revision also passed the physical
Retro Gaming assignment and favorite restoration check.

The final revision avoids rescanning unchanged ROM roots when an assignment
is removed within the scan-cache window. New or reconnected roots still
trigger discovery. Physical checks used disposable fixtures, restored the
original storage configuration and removed their index rows and files.
Health returned HTTP 200 and SQLite integrity returned `ok` after cleanup.

## Limits

The unavailable-directory test temporarily renamed only the disposable
fixture directory. Physical card ejection and device reboot were not tested.
Reading progress is restored for the same source identity and unchanged
file; moving a file to a different source or changing its contents can
produce a new identity or reset progress under the existing reader rules.
