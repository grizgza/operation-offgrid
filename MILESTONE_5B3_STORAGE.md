# Milestone 5B.3 — External SD Card and Multi-Storage Support

**Status:** Implementation and targeted verification complete on macOS and the physical Moto G Power (2026). The milestone is awaiting user review; do not begin 5C.3 until that review. Physical card removal/reinsertion and a full device reboot were not performed.

## Physical Android storage assessment

Assessed December 10, 2026 using USB ADB and foreground Termux, with no root, `run-as`, permission bypass, format, migration, or package installation.

| Item | Observed result |
| --- | --- |
| Removable volume | Mounted exFAT microSD, UUID/label `FF72-BBDE`, `/storage/FF72-BBDE`; Android volume state `public:179,1 mounted`. |
| Capacity | 461.2 GiB total, 405.6 GiB used, about 55.6 GiB available (88% used). `statfs` and `/proc/mounts` report the scoped volume and underlying exFAT filesystem. |
| Internal/shared storage | 106.7 GiB total and 70.6 GiB available. Existing Termux shared-storage links and grants were present. |
| Termux access | Termux 0.118.3 has the existing `~/storage/external-1` alias, resolving to `/storage/FF72-BBDE/Android/data/com.termux/files`; read/write probes succeeded. A disposable write/read/delete probe at the card root also succeeded during assessment and cleaned itself. |
| Scoped storage boundary | Termux cannot list `/storage` directly. Android exposes the removable volume through Termux's app-specific external path; the integration uses that grant and does not request `MANAGE_EXTERNAL_STORAGE`. The general card root and unrelated app directories are not shared with Copyparty. |
| Setup and persistence | `termux-setup-storage` was not rerun because the supported `~/storage/shared` and `~/storage/external-1` aliases and permissions already existed. The configured ROM location survived a browser-initiated N.O.M.A.D. restart. Full device reboot and physical card eject/reinsert were not tested. |

## Implementation

- `admin/app/services/storage_locations.ts` centralizes internal shared, Android shared, and removable volumes. On Android it discovers Termux `external-N` aliases, derives the volume UUID, validates the expected `Android/data/com.termux/files` boundary, and reports availability, read/write status, filesystem, and total/used/available capacity. Changing cards behind an existing alias reports the old assignment as disconnected instead of redirecting it.
- Storage assignments are persisted atomically in the internal N.O.M.A.D. config directory. Databases, credentials, runtime files, maps, Kiwix archives, and AI models remain where they were. No files move when assignments change.
- Settings → Storage independently configures ROMs, Music, Videos, Books, Photos, Documents, Downloads, and Software. The user may assign multiple locations per category. Category folders are created only below selected roots; unavailable storage is not replaced with internal storage. Only the ROM category was assigned to the test card, in addition to its existing internal location.
- Copyparty mounts each configured available category at `/External/<category>`, with read-only or read/write permissions derived from the storage status. It received only the SD `NOMAD-Shared/ROMs` directory, not the card root.
- EmulatorJS discovers ROMs from each configured ROM directory, reports a volume ID and label, and streams the original file through its existing range endpoint. It makes no full-ROM copy. Kiwix, PMTiles, and AI model storage were not relocated.

The usable removable root on this device is the Termux app-specific external directory. Android's scoped-storage rules do not give this web application an arbitrary-folder SAF picker, so users cannot select general-purpose card-root folders in this implementation. Multiple Termux-granted `external-N` volumes are supported when Android exposes them.

## macOS verification

| Check | Result |
| --- | --- |
| Production build | Passed (`admin/npm run build`). Existing large-chunk advisory remains. |
| Typecheck | Passed (`admin/npm run typecheck`). |
| Storage registry tests | Passed 2/2: removable discovery/capacity, persisted multi-location assignment, disconnected and replaced-card behavior without fallback. |
| Copyparty tests | Passed 2/2, including existing service lifecycle, loopback listener, access policy, and filesystem isolation. |
| EmulatorJS tests | Passed 2/2, including local player Start Game behavior. |
| Coverage | No existing assertions were removed or weakened. The broader application suite was intentionally not rerun for this targeted milestone. |

## Physical Android verification

| Check | Result |
| --- | --- |
| Deployment | The implementation was built in the existing Android checkout, reusing the installed dependency tree. No package upgrade or dependency installation occurred. The existing `NOMAD_HOME`, `NOMAD_ENV_FILE` path, DB, credentials, base assets, and installed content were preserved; the original deployment verified unchanged hashes for 1,511 installed/shared files. |
| Storage settings | Mac Chrome over LAN displayed internal, Android shared, and removable `FF72-BBDE` volumes. The removable volume reported exFAT, read/write, 461.2 GiB total and 55.6 GiB available. Saving ROMs to internal plus SD created only the selected SD category folder. |
| Copyparty transfer | Copyparty exposed the SD category at `/file-manager/External/roms/`. A disposable 64 MiB file uploaded through the LAN gateway and streamed back. SHA-256 matched exactly: `eeeea29f19e99097aff081c75a85115c7732967d5824201ddba0d2d1f6202723`. The gateway rejected an initial mismatched-origin request with HTTP 403; the matching same-origin transfer passed. |
| ROM integrity and range | The MIT-licensed VOID LANCER NES homebrew ROM was uploaded to the SD folder. Its SHA-256 matched `5eb801aca68131a3d17fa82d8901d46f6098b878d1e00cd1c47d00c001c2405a`. EmulatorJS listed it with location ID `removable-FF72-BBDE`; a 16-byte ROM range request returned HTTP 206 directly through the ROM endpoint. No copy was placed in internal storage. |
| Offline gameplay | With Wi-Fi and mobile data disabled, Android Chrome accessed N.O.M.A.D. at `127.0.0.1`; `navigator.onLine` was false. The user-supplied test ROM loaded from the SD location. The local EmulatorJS core became ready, a Start Game gesture activated it, and pressing the on-screen NES Start control displayed the active game scene. |
| Restart persistence | Android Chrome initiated a normal browser-controlled N.O.M.A.D. restart. Health recovered in about 1.2 seconds. After restart the SD assignment remained selected, storage was available, Copyparty remained enabled/running, and EmulatorJS rediscovered the SD ROM. |
| Health and data | `/api/health` returned HTTP 200. Read-only SQLite `PRAGMA integrity_check` returned `ok` both before and after the browser restart. |
| Process and final state | Exactly one managed web server and one Copyparty process remained after restart; no duplicate service process was present. Disposable SD files, named Downloads artifacts, and temporary ADB forwards were removed. Wi-Fi/mobile data are on, airplane mode is off, LAN remains enabled, and authentication remains disabled as previously authorized. |

The changed-volume/no-fallback behavior is verified in isolated storage tests. The card was not physically ejected, and the device was not rebooted, so physical eject/reinsert and reboot persistence remain unverified. A read-only card was not present. Peak memory during the 64 MiB transfer was not sampled. No test ROM, synthetic transfer file, or diagnostic artifact remains on the device.

## Closeout

Milestone 5B.3 provides the reusable shared-storage foundation needed by the future 5C.3 library while preserving offline direct-from-card playback. The storage report and project roadmap record the Android scoped-storage boundary and the untested reboot/eject cases. Review this milestone before starting 5C.3.
