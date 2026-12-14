# Milestone 5B.4C.1 — File Manager Storage Navigation and microSD Access

## Result

The storage navigation corrections were deployed and verified on the Moto G Power at revision `155b11572fd086653053a60fac5ebd3eb2c16036`. The Android update reused the existing rollback-capable deployment workflow. The app remained healthy, File Sharing remained available, SQLite integrity passed, and the storage assignment file retained its original SHA-256.

The issue was in the File Manager's view of authorized roots, not Android permissions. It used the configured category-root snapshot but did not include the separately verified ROM directory provided by the existing storage resolver. The card's user-created `/ROMS` directory was therefore absent from the File Manager even though the resolver used by Retro Gaming could read it. The fix adds only that verified directory; it does not expose the SD root or broaden scoped-storage access.

## Storage diagnosis

The actual device has internal storage and removable microSD volume `FF72-BBDE`, mounted at `/storage/FF72-BBDE`. Termux accesses its app-specific external area through `~/storage/external-1`; the ROM resolver also authorizes the card's existing `/ROMS` directory. The File Manager now presents 12 permitted roots in three storage groups:

| Storage group | Roots | Capacity |
| --- | ---: | --- |
| Internal Storage | 8 configured category roots | 106.7 GiB total, 63.3 GiB free |
| Android Shared Storage | 2 configured roots (`ROMs`, `Books`) | Same internal filesystem as Internal Storage; capacity shown once |
| microSD Card | 2 permitted roots (`Books`, verified `/ROMS`) | 461.2 GiB total, 55.1 GiB free |

The repeated `ROMs` and `Books` labels refer to distinct category assignments on different locations, so they remain present under their own groups. Canonically identical paths are deduplicated. The `nomad-shared` and Android shared roots are separate logical roots on the same internal filesystem; displaying their free-space values as independent capacities was misleading, so shared capacity is now identified and displayed once.

The File Manager and Retro Gaming now consume the existing central storage snapshot and safe ROM resolver. Copyparty retains its own existing configured-volume behavior. No assignment or service configuration was changed.

## Corrections and boundaries

- Replaced the flat shortcut list with expandable groups for Internal Storage, Android Shared Storage, and microSD Card. Folder shortcuts remain tied to their actual configured roots and identify their location.
- Selecting a permitted category root or descendant selects and expands its storage group. Breadcrumbs include the storage group and folder. Mobile navigation remains collapsible.
- Added actual per-volume capacity and a subtle usage bar. Shared internal capacity is not double-counted.
- The removable ROM shortcut is accepted only for a verified removable volume ID and the exact authorized `/ROMS` direct child. The SD root itself is never exposed. Symlinks, mismatched mount identifiers, invalid paths, and paths escaping the assigned root remain rejected.
- Filesystem errors now distinguish inaccessible/disconnected storage, permission errors, missing directories, invalid assignments, and listing failures from a valid empty folder. The page provides retry while technical paths remain server-side.
- No broad Android permissions, root access, storage reassignment, fallback to internal storage, Copyparty changes, or user-file changes were made.

## Physical verification

- Deployment reported `DEPLOY_PASS` for revision `155b11572fd086653053a60fac5ebd3eb2c16036`; the application health endpoint returned HTTP 200 and SQLite `integrity_check` returned `ok`.
- The deployed API reported 12 configured roots, 12 available, and 0 unavailable/disconnected. The user-visible File Sharing dashboard destination remained `/files`; Copyparty state remained running.
- On the Moto, the storage hierarchy and capacity information rendered at mobile width. The microSD ROM directory was browsed and showed `NES`, `Sega Genesis`, and `SNES`; entering SNES listed 378 existing entries across four pages. No ROM or artwork was changed.
- Mac Chrome over the Moto's LAN showed the same storage groups and could browse the removable ROM hierarchy. Storage-aware breadcrumbs and category distinctions were visible.
- A disposable 188,416-byte file was uploaded to the configured, initially empty removable Books location and downloaded again. Both SHA-256 values were `56df8222d1cda4cec37b34149522285cba556f8db6924579b59df013c85fdc24`. The fixture was removed and the Books directory returned to empty. Existing configured Books folders were accessible but contained no EPUB documents to open.
- The stored storage-assignments hash was unchanged before and after deployment: `fa3241392f8a84b00306b15bdd34cd4a1ec3fcbea8d19284c227294c5356d0a5`.
- Production build and typecheck passed on macOS before deployment. No unrelated service checks were run.

![Moto File Manager storage groups and capacity](screenshots/nomad-5b4c1-storage-groups.png)

## Limits

The removable volume's filesystem root remains intentionally inaccessible through this interface; users navigate only through authorized category directories. The Books locations were empty, so document opening could not be exercised with existing EPUBs. The attached verification covered ordinary device connectivity and LAN browsing; it did not test a full radio-off session, card removal/reinsertion, or a full Android reboot.
