# Map archive deletion correction

## Cause

The Moto was running `6c4b8a1`. The reported `firenze copy.pmtiles` existed
as a writable regular file and was classified as Legacy N.O.M.A.D. The
managed map directory was writable. Its contents were left untouched.

The browser correctly opened the confirmation dialog and sent the encoded
filename. Adonis supplied the encoded route parameter to the controller.
The deletion service looked for the literal `%20` filename and returned
404. A standard filename deleted successfully on the same device. The
uncaught rejected promise left the confirmation open and gave no error
message. Both legacy and v4 fixtures reproduced the filename problem.

## Correction

The controller decodes the route parameter once, then validates the exact
filename. The deletion helper only unlinks regular files within the managed
PMTiles directory and rejects symlinks, traversal and inaccessible storage.
It reports missing files and permission failures with actionable messages.
The confirmation displays failures in place, closes on success, and refreshes
the inventory and map filesystem capacity. The Maps workspace refreshes its
inventory on same-browser notifications and window focus, selecting a remaining
archive or showing its existing empty state when the selected archive is gone.

## Verification

Application revision `8ceb5db` was deployed with checksum verification,
existing dependencies, a database backup and automatic rollback. Typecheck,
production build and two focused tests passed.

On the Moto, isolated Chrome sessions exercised confirmation, cancellation,
and successful deletion of standard, spaced and parenthesized filenames
with legacy and v4 metadata. A blocked request produced an actionable error
and allowed retry. The inventory and capacity refreshed, and deleting the
selected disposable archive in another tab recovered the Maps workspace.
CSRF rejection returned 403 and traversal returned 400; disposable sentinel
files remained intact. The original archive's size and modification time
were unchanged. Health returned 200 and SQLite integrity returned `ok`.
Disposable files and the temporary ADB forward were removed.

## Scope and limits

Physical verification used small synthetic PMTiles headers and metadata.
The original archive was never deleted. Cross-device map inventory changes
are picked up on window focus; same-browser tabs also receive an immediate
notification. The user can verify deletion of the original archive manually.
