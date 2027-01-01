# APK.6B.CLOSEOUT.6 — Backup storage discovery

**CONDITIONAL PASS for isolated qualification. Public distribution NO-GO.** Physical update and backup UI acceptance require separate owner approval. Feature freeze remains in effect.

## Root cause and correction

The previous physical acceptance established that Termux file permission was granted and its shared and removable aliases existed. OFFGRID runs with a private HOME, so the shared storage service looked for aliases under that private directory. The private OFFGRID shared directory is intentionally ineligible for independent backups. The failure was discovery, with permission and alias availability still independent prerequisites.

The shared storage service now resolves the standard Termux home from the independently checked, supported Termux prefix. It leaves the runtime HOME unchanged and fails closed for an unrecognized Termux prefix. File Manager and backup discovery continue to use the same registry and picker. Existing canonical path checks, removable volume identity, protected paths, explicit authorization and write verification remain in force. Backup protection also includes the actual Termux home. The empty picker explains the supported permission and storage setup workflow.

## Qualification

- Storage unit suite passed 11/11, including private HOME, internal and removable aliases, missing and disconnected storage, symlink and protected-path rejection, and existing storage assignments.
- A selected synthetic shared folder was used for encrypted creation, authentication, SQLite verification and read-only recovery planning. Existing backup destination and workspace tests passed 9/9, including wrong-passphrase rejection and cancellation.
- Typecheck and production build passed.
- Full Android payload managed-chain qualification passed with an authenticated retained 1.0.5 source envelope, ephemeral test keys and simulated service control. The 58,288 files and 59 symlinks were checked. Android native execution was simulated.
- Both production-signed candidates independently passed signature and payload verification. The managed package accepts only the enrolled 1.0.5 revision. No physical update, backup creation or restore was performed in this milestone.

## Signed candidates

Server source `5085b6178b0b3122e3567f1c6da51c0745bbc122`. Production signing SPKI SHA-256 `43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af`.

| Artifact | SHA-256 |
| --- | --- |
| `offgrid-v1.0.6-android-arm64.tar.gz` | `012fd734fed2ef23f7880a827aa2848e1efbd52ae7add71d50d1e23e4ad63bc9` |
| `offgrid-managed-de6a0135f25e-to-5085b6178b0b-v1.0.6.tar.gz` | `157f83ccfbf47fce453f5ddf94bbebb7cc452c012ec34a704c40372ecd6346be` |

Companion 1.0.14 remains unchanged. Its signed APK SHA-256 is `0a7bdf34370b4a2f49b8e6b3ae02b14f84b6ff19318fa0965b3a826a0b7e5811`. Previous artifacts remain retained. The unsigned Android payload and qualification report are retained with the candidates for verification.

## Proposed physical deployment

After owner approval, verify installed Companion 1.0.14 and managed server 1.0.5, the pinned signing identity, package checksum, healthy database and configuration, available locks, and at least 3 GiB free plus the required reserve. Stop on any failed preflight. Select the signed 1.0.6 managed package in the Companion, verify source compatibility, prepare its recovery checkpoint and activate through the supported managed update workflow. No legacy enrollment is required. Verify the new runtime identity, HTTP health, SQLite integrity, application keys, settings, storage assignments and update history.

Open Backup & Recovery and configure a new dedicated accessible shared folder through the picker. Verify write access, save, create a small encrypted backup, authenticate it and inspect recovery compatibility. Reopen the workspace to verify destination persistence. Preserve existing backups and do not restore over the installation. If Termux access is unavailable, follow its supported Android permission workflow. Companion permission alone does not grant Termux access. Stop and preserve evidence on unexpected failure without automatic rollback.

## Storage and cleanup

Mac available space measured 8,737,404 KiB before work and 26,631,292 KiB after qualification. A sample during qualification showed 6,888,664 KiB available and 3.4 GiB in the task-created isolated runtime. macOS volume reclamation changed the final reading, so net free space is not a reliable measure of task growth. The three retained archive files total 457,472,861 bytes before sidecars. Temporary build, qualification and verification directories were removed by their scoped temporary-directory cleanup. No retained source or recovery artifacts were removed.

Moto internal/shared availability was 70,247,360 KiB before and 70,247,488 KiB after. Mounted removable storage showed 53,664,640 KiB available at closeout. Measurements used read-only ADB queries. No device writes were performed.

## Remaining limitations

Physical managed update and first-time backup destination acceptance remain pending. Native Android execution and behavior with an absent permission or disconnected card require physical confirmation where practical. Hotspot testing remains deferred. Public distribution requires separate owner approval.
