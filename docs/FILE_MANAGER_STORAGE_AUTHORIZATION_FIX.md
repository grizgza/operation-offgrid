# File Manager authorized storage access

## Confirmed cause

On the Moto, the saved additional authorization had category `books`,
relative path `Books`, and a unique `shared:authorized-…` identity on the
removable volume. The original listing returned HTTP 403 with the ROM folder
error. The registry's `externalVolumeChild` flag describes any direct or nested
card folder. File Manager treated that flag as a ROM-only marker, displayed
ROMs as its label, and required the canonical directory name to be `roms`.
This made the selected Books entry look like a highlighted ROMs entry in
Physical Storage. The selected identity itself was the Books authorization.

## Correction

File Manager now displays the actual relative folder name and validates
removable children against the verified Termux card alias, the configured
relative path and the canonical card boundary. It rejects unsafe segments,
symlinks and mismatched roots. Authorization remains separate from service
assignments. Storage Settings also displays the actual folder name. Pending
listing responses are discarded when navigation changes, preventing an older
request from replacing the current folder's contents.

The existing root IDs continue to drive selection in both sidebars. The
observed ROM roots were distinct locations: internal `ROMs`, Android shared
`NOMAD-Shared/ROMs`, and the card's `ROMS`. No roots were removed or recreated.

## Verification

Application revision `7cf393189cc2f16fed24bf0a72bb5e0e3c6b42ad` was deployed
to the Moto using the checksum-verified Termux workflow with rollback.
Health returned HTTP 200 and SQLite integrity returned `ok`.

The existing card Books listing returned HTTP 200 with 296 top-level
directories. Physical Android Chrome and Mac Chrome over LAN displayed the
Books selection in Physical Storage and Quick Access, opened a nested folder,
and retained its contents and selection after refresh. These checks were
read-only.

The focused File Manager suite passed 10/10, including disposable simulated
card folders in multiple categories, nested and same-name folders, internal
and OFFGRID Shared folders, authorization without service assignment,
persistence in a fresh service instance, revocation, traversal and symlink
rejection. Typecheck and production build passed. The physical restart during
deployment also preserved the existing Books authorization. No existing
content or assignments were changed. No unrelated service smoke checks ran.

Android filesystem permissions still govern access. A disconnected card or
permission denial remains unavailable until the underlying access is restored.
