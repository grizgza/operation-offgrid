# 5B.4C.6 — Books storage correction

## Cause and physical findings

The populated collection is on **Android internal shared storage**, at
`/storage/emulated/0/Books`. The Moto's microSD mounts at
`/storage/FF72-BBDE`. Its configured app-managed
`Android/data/com.termux/files/NOMAD-Shared/Books` was empty. A read-only
search of accessible SD directories found no other Books directory, and
there was no Books directory at the card root. The working SD ROM directory
was accessible through the existing scoped ROM assignment.

Termux could enumerate the internal Books directory through
`~/storage/shared/Books`. Android's scoped storage limits enumeration of
the SD root from Termux, while the app-specific SD directory is accessible.
The existing picker restricted selection to the app-managed shared tree and
did not make the distinct Android shared Books directory clear. The saved
assignment therefore pointed at a different, empty directory. No permissions
were changed.

Before correction, the populated directory contained 296 immediate author
folders, 2,957 directories recursively (including the root), and 2,756 EPUB
files. No PDFs were found. The configured SD Books folder contained zero
directories and files.

## Correction

With the user's explicit approval, assigned the populated Android shared
Books directory to Books & Documents and separately authorized that directory
in File Manager for LAN access. LAN access is enabled without authentication,
so clients with access to OFFGRID can browse the authorized folder. Existing
assignments remain in place. No books were moved, renamed, copied or deleted.

The picker now distinguishes Android Shared Storage / Books from OFFGRID
Shared / Books and offers an explicit Books selection. Explicitly authorized
directories retain their own source classification in the centralized
snapshot, preventing an unintended Copyparty mount. File Manager labels the
selected directory by its actual name and location. Listing requests encode
commas in folder names, which the server's query parser otherwise interpreted
as arrays.

## Physical verification

- File Manager displayed 296 author folders, and nested navigation showed an
  EPUB under the correct Books breadcrumb on Moto Chrome and Mac Chrome over
  LAN. Comma-containing Unicode author names opened successfully.
- Books & Documents recursively indexed 2,753 EPUBs. Three were skipped
  because the archive was malformed, used an unsupported ZIP feature, or
  exceeded safe inspection limits. An incremental rescan reported 2,753
  unchanged records and the same three skips.
- An existing EPUB opened in the Moto reader and displayed its content and
  chapter navigation. It was read directly from internal shared storage.
- A normal browser-initiated application restart preserved the Books
  assignment and File Manager authorization. Health returned HTTP 200 and
  SQLite integrity was `ok`.
- The deployed source revision was `bca67654a5ee422c96625374e358485e8e9c4a79`.
  The checksum-verified deployment reused existing Android dependencies and
  retained a rollback backup.

## Focused checks and limitations

Focused storage, documents and Copyparty tests passed 17/17 before the final
label and navigation corrections. File Manager tests passed 8/8 after the
navigation correction. Typecheck and production build passed. Tests cover
explicit authorization scope, Copyparty exclusion, Unicode and comma paths,
and filesystem isolation.

The physical EPUB-opening test used the actual populated **internal** folder.
No EPUB collection was present in the configured SD Books folder to test
reading from that location. The exact reasons for the three skipped archives
were not individually established. No unrelated service smoke checks,
permission changes or full-device reboot were performed.
