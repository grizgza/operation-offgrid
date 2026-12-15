# 5B.4C.6 — Unified storage mapping and Quick Access

## Physical findings

The Moto was running `bca67654a5ee422c96625374e358485e8e9c4a79` before this
correction. The live File Manager JavaScript and CSS responses matched the
installed build byte for byte. The live API returned the associations audited
below. Browser cache or an incomplete deployment did not explain the labels.

The populated `/storage/emulated/0/Books` contained 296 immediate author
folders and 2,756 EPUB files. Its filesystem device ID was 157, matching
Android shared storage. The removable card mounted at
`/storage/FF72-BBDE` had device ID 1048693. Its app-managed
`Android/data/com.termux/files/NOMAD-Shared/Books` was empty, and no
`/storage/FF72-BBDE/Books` existed. The accessible SD `ROMS` directory
had the removable device ID. Termux's `shared` alias resolved to
`/storage/emulated/0`, and `external-1` resolved to the card's Termux
app-specific directory. Android restricts Termux's access to the SD root.

These observations do not establish a populated SD Books directory. The
previous Internal Storage label was accurate for the folder actually selected.
The physical SD Books acceptance criteria remain open until a populated,
supported SD directory is identified and explicitly authorized. No storage
permissions or assignments were changed to make the label appear different.

## Cause and correction

Quick Access rendered one entry per authorized root. The authorized internal
Books directory had a generic Documents category even though Books & Documents
was assigned to that same path. Several distinct managed and user-selected
directories therefore appeared as repeated Books and ROMs entries. Some
logical roots also shared one physical volume.

The registry now associates canonical paths with verified removable mount
boundaries and exposes the physical volume ID to consumers. Internal logical
areas share the internal physical volume. File Manager matches authorized roots
to existing service categories by canonical path, deduplicates canonical
aliases, and groups distinct roots under one category. A single location opens
directly, and multiple locations expand with their volume and, where needed,
logical area and relative path. Breadcrumbs distinguish logical areas under the
physical volume. Storage Settings uses the same physical volume metadata.
These changes do not grant new authorization, alter Copyparty scope or change
stored assignments.

## Registered directory audit

The following read-only audit combines service assignments and File Manager
authorization by canonical path. Device IDs distinguish the private app
filesystem and Android shared storage, both part of internal storage, from
the removable card. Logical identifiers are retained for reference. All listed
directories were readable at inspection time.

| Display name | Canonical path | Physical volume / device ID | Logical identifiers | File Manager authorized | Service assignment | Availability |
|---|---|---|---|---|---|---|
| Books | `/data/data/com.termux/files/home/nomad-shared/Books` | Internal Storage / 65095 | `books:internal-shared` | Yes | books | Available |
| Documents | `/data/data/com.termux/files/home/nomad-shared/Documents` | Internal Storage / 65095 | `documents:internal-shared` | Yes | documents | Available |
| Downloads | `/data/data/com.termux/files/home/nomad-shared/Downloads` | Internal Storage / 65095 | `downloads:internal-shared` | Yes | downloads | Available |
| Music | `/data/data/com.termux/files/home/nomad-shared/Music` | Internal Storage / 65095 | `music:internal-shared` | Yes | music | Available |
| Notes | `/data/data/com.termux/files/home/nomad-shared/Notes` | Internal Storage / 65095 | `notes:internal-shared` | No | notes | Available |
| Photos | `/data/data/com.termux/files/home/nomad-shared/Photos` | Internal Storage / 65095 | `photos:internal-shared` | Yes | photos | Available |
| ROMs | `/data/data/com.termux/files/home/nomad-shared/ROMs` | Internal Storage / 65095 | `roms:internal-shared` | Yes | roms | Available |
| Software | `/data/data/com.termux/files/home/nomad-shared/Software` | Internal Storage / 65095 | `software:internal-shared` | Yes | software | Available |
| Videos | `/data/data/com.termux/files/home/nomad-shared/Videos` | Internal Storage / 65095 | `videos:internal-shared` | Yes | videos | Available |
| Books | `/storage/FF72-BBDE/Android/data/com.termux/files/NOMAD-Shared/Books` | microSD Card / 1048693 | `books:removable-FF72-BBDE` | Yes | books | Available |
| Translation Models | `/storage/FF72-BBDE/Android/data/com.termux/files/NOMAD-Shared/Translation Models` | microSD Card / 1048693 | `translation_models:removable-FF72-BBDE` | No | translation_models | Available |
| ROMS | `/storage/FF72-BBDE/ROMS` | microSD Card / 1048693 | `roms:removable-FF72-BBDE-existing-roms-1a92d2b8` | Yes | roms | Available |
| Books | `/storage/emulated/0/Books` | Internal Storage / 157 | `shared:authorized-a5fd5df3f05633610573012d`, `books:directory-332ae2fa720ee80a06cb2835` | Yes | books | Available |
| Books | `/storage/emulated/0/NOMAD-Shared/Books` | Internal Storage / 157 | `books:android-shared` | Yes | books | Available |
| ROMs | `/storage/emulated/0/NOMAD-Shared/ROMs` | Internal Storage / 157 | `roms:android-shared` | Yes | roms | Available |

## Deployment and verification

The final deployed revision was
`eb2503f129b2c0c6adadebb75db3f1d145b61c5d`. The checksum-verified
deployment passed its health and SQLite checks. All 32 served JavaScript
and CSS asset responses matched the installed build files. The focused
storage and File Manager tests passed 18/18, and typecheck and production
build passed.

Mac Chrome over LAN and Moto Chrome showed one top-level Books and one
top-level ROMs shortcut. Expanded groups retained four distinct Books
directories and three ROMs directories. The internal shared Books folder
showed 296 entries; the SD's managed Books folder was empty. SD ROM browsing,
nested refresh, and the File Manager back/forward controls passed on Mac
Chrome. Both themes had no horizontal page overflow in the checked desktop
view. The Books & Documents library retained 2,753 indexed EPUBs. The earlier
physical reader test opened an EPUB directly from the populated internal
folder. Three of the 2,756 files were skipped during safe inspection.

A normal browser-initiated restart preserved the storage configuration
(SHA-256 unchanged), all 13 authorized roots, and the library count. Health
returned HTTP 200 and SQLite integrity returned `ok` before and after restart.

### Screenshots

These are cropped screenshots of the live LAN interface. The SD breadcrumb
shows the empty managed directory, and the internal breadcrumb shows the
populated directory.

- [Quick Access before, dark](images/5b4c6/before-dark.png) · [light](images/5b4c6/before-light.png)
- [Expanded groups after, dark](images/5b4c6/after-dark.png) · [light](images/5b4c6/after-light.png)
- [Populated internal Books breadcrumb](images/5b4c6/breadcrumb-internal.png)
- [Empty microSD Books breadcrumb](images/5b4c6/breadcrumb-sd.png)
- [Storage Settings Books assignments](images/5b4c6/settings.png)
- [Books & Documents result count](images/5b4c6/library.png)

## Remaining acceptance

The requested populated microSD Books breadcrumb, SD EPUB scan and direct
SD EPUB opening could not be verified because no populated Books directory
was found on the mounted card. A read-only search of the card outside Android
application directories, plus Termux's app-specific directory, found only
the empty managed Books folder. The Android shell can inspect those names
without entering other applications' private directories. If another folder
is visible in Android's file picker, its exact storage location is needed to
compare it with the supported Termux access boundaries. No SD contents,
permissions, LAN settings, authentication settings or assignments were
changed by this correction.
