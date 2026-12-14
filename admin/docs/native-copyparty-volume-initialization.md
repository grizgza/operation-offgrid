# Copyparty multi-storage startup correction

## Root cause

On the Moto G Power (2026), native File Sharing was enabled with its existing primary storage root at `/data/data/com.termux/files/home/nomad-shared`. The saved Books category assignment included both `android-shared` and the removable exFAT volume `removable-FF72-BBDE`. Their configured Books directories were:

- `/storage/emulated/0/NOMAD-Shared/Books`
- `/storage/FF72-BBDE/Android/data/com.termux/files/NOMAD-Shared/Books`

Both directories existed and were readable and writable. Neither was a missing, inaccessible, or read-only mount. The generated Copyparty arguments mounted both at the same virtual destination, `/External/books`, with `rwmd` permissions. The invalid part was this duplicate destination; there was no permission declaration, escaping, or syntax error.

Inspection of the installed Copyparty v1.20.29 implementation at `AuthSrv._map_volume()` confirmed the precise rejection. When a destination already exists in the mount map, it logs `multiple filesystem-paths mounted at [/{}]` and raises `Exception(BAD_CFG)`. The captured startup output was:

```text
auth CRIT: multiple filesystem-paths mounted at [/External/books]:
  [/storage/emulated/0/NOMAD-Shared/Books]
  [/storage/FF72-BBDE/Android/data/com.termux/files/NOMAD-Shared/Books]
Exception: invalid config; see log for details
```

N.O.M.A.D.'s external-volume planner had assigned a category-only mount path to every external location. The service also discarded Copyparty stdout, where this specific diagnostic is emitted, so the visible traceback omitted the decisive message.

## Correction

Commit `d21d736` changes only the native Copyparty volume planner, its Settings diagnostics, and focused tests. When more than one external storage location is assigned to a category, each gets a stable location-qualified mount destination. The Moto's Books mounts are now `/External/books-android-shared` and `/External/books-removable-ff72-bbde`. A single external location keeps the existing `/External/<category>` route.

Unavailable or disconnected assignments are reported as unavailable and omitted from the Copyparty launch arguments. Their saved assignments remain intact, and no internal-storage fallback is made. The planner validates each resolved directory remains within its registered storage root and selects read-only permissions for read-only directories. Copyparty stdout and stderr are both captured in the bounded service error detail so future configuration errors retain their useful diagnostics.

## Verification and deployment

- Focused Copyparty unit suite: 3/3 passed, including multi-location duplicate-destination regression and disconnected-assignment preservation.
- TypeScript typecheck and production build passed. No Python, Termux package, Copyparty, or system dependency was installed or upgraded; the pinned Copyparty 1.20.29 executable was retained.
- Release archive SHA-256: `fda6d7c82f51401437a3174a2c6a1815b693877dc694850237585eff39f17eeb`.
- The rollback-protected Termux update deployed `d21d736` (based on `db39caf`). N.O.M.A.D. health returned HTTP 200, SQLite `integrity_check` returned `ok`, File Sharing reported enabled/running at version 1.20.29, and the status API reported zero unavailable volumes.
- Android shared Books, SD Books, internal ROMs, and SD Translation Models responded through the same-origin File Sharing gateway. Mac Chrome opened the LAN-hosted Copyparty interface and showed the shared root folders.
- A uniquely named disposable text file uploaded through the LAN gateway to SD Books (HTTP 201), downloaded with matching SHA-256 (HTTP 200), then deleted (HTTP 200).
- Mac access to port 39241 directly was refused; Termux process inspection found exactly one `copyparty-sfx.py` process with bind argument `127.0.0.1`.
- The user-facing Settings → File Sharing diagnostics page loaded. A browser-initiated N.O.M.A.D. restart completed; Chrome reconnected, and the post-restart File Sharing API again reported `running`, `enabled`, Copyparty 1.20.29, and no unavailable volumes.
- SHA-256 hashes of the saved `file-sharing.json` and `storage-locations.json` were unchanged across deployment. No existing file was moved or removed; the only transfer test file was deleted after its integrity check.

LAN remained enabled and the pre-existing authentication setting was preserved. No unrelated services were exercised.
