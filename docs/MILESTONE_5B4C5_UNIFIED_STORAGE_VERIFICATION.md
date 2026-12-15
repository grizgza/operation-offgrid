# Milestone 5B.4C.5 — Unified storage physical verification

## Result

Focused acceptance passed on the Moto G Power (2026), Android 16, ARM64. The deployed application revision is `30a377a0313ebe3d182278b8f893f8f3e35e0877`. The previous working build is retained in the Termux rollback backup `offgrid-5b4c5.l5wcz5`. The deployment used the existing Android Node 24 and native dependencies.

The first release archive omitted a changed test fixture. Android's production TypeScript compilation included that fixture and failed. The rollback restored the previous build and health. Repackaging the changed source and test files resolved the build failure. Subsequent focused fixes corrected the directory picker's constrained-height layout, filtered private entries, and clarified the legacy ROM labels. The final build started successfully, returned HTTP 200 from health and passed SQLite integrity.

## Physical inventory and migration

- Internal storage reported 106.7 GiB total and approximately 63.0 GiB available. Android shared storage and OFFGRID shared storage are logical areas of this one device.
- The removable exFAT volume reported 461.2 GiB total and approximately 55.1 GiB available. Capacity is shown once per physical volume.
- The original two ROM assignments became three when the existing microSD `/ROMS` directory received an explicit persistent assignment. Other category assignment counts were unchanged. No files were moved or copied as part of migration.
- The library retained 552 records, 0 favorites, 21 recently played records and 337 artwork references. The available collection included 150 NES, 201 Genesis and 200 SNES records. The migration preserved game identifiers and existing artwork references before the test launch. Launching a game can update its recent-play timestamp.
- Twelve authorized File Manager roots remained available. Service assignment and File Manager authorization remain separate. The Copyparty exposure configuration was unchanged.
- LAN remained enabled, authentication disabled with the existing passwordless-LAN confirmation, and the saved theme remained light. Wi-Fi and mobile data were restored, with airplane mode off.

## Browsing and permissions

Android exposed the existing `/ROMS` directory through the Termux-accessible removable volume. The File Manager shows its authorized logical root under microSD Card, with the breadcrumb microSD Card / ROMS / SNES. Back and forward navigation passed in Mac Chrome. The internal and Android shared areas remain distinct logical roots under Internal Storage. Quick Access uses readable category and volume labels.

Termux's supported removable access is through its app-specific external-storage alias. The application does not grant arbitrary SD-root access. The general picker restricts removable selections to the OFFGRID shared area, while the explicitly migrated legacy ROM directory is resolved under the validated volume identity. Android private app directories remain outside the authorized scope. This test did not change Android storage permissions or enumerate other apps' private content. Missing or disconnected storage remains visible as unavailable and is never redirected to internal storage. Physical eject/reinsert was not performed.

Storage Settings displayed the migrated ROM assignment and category locations. Add Folder opened the constrained picker and selection and cancellation were exercised. Additional File Manager authorization required confirmation and displayed the passwordless LAN warning. A disposable folder became browsable after authorization, and revocation removed access without deleting it. A service assignment alone did not authorize browsing. The disposable assignment and authorization were removed and the migrated configuration fingerprint was restored. Existing authorization and assignment fingerprints remained stable across the browser restart.

## File operations and security

On authorized internal Downloads and microSD Books roots, disposable folders and a 32 MiB file were used for upload, download, copy, rename, cross-volume move and deletion. SHA-256 matched after upload/download, copy and move. A destination collision returned HTTP 409. The source was removed only after the verified move. Disposable files and directories were removed.

The live API rejected unauthorized CSRF mutations and traversal attempts. Focused automated tests cover path and symlink isolation, private entries, unavailable volumes and assignment boundaries. The picker no longer lists hidden history files. No actual credentials or private file contents were read for these checks. The existing LAN and authentication policy was preserved.

Copyparty's gateway returned the expected redirect, its loopback endpoint returned HTTP 200, and its direct port was unreachable over LAN. One Copyparty process remained after restart. Native File Manager access did not expand Copyparty's configured mappings.

## Browser and offline verification

Mac Chrome accessed the physical app over LAN at 390, 768 and 1440 CSS pixels. Light and dark storage views, the file navigation, picker and authorization confirmation rendered without document overflow. Android Chrome on the Moto opened the LAN File Manager and localhost Storage Settings. Screenshots show [light storage](screenshots/offgrid-5b4c5-storage-light.png), [dark storage](screenshots/offgrid-5b4c5-storage-dark.png), [file navigation](screenshots/offgrid-5b4c5-files-dark.png), [mobile layout](screenshots/offgrid-5b4c5-files-mobile.png), [picker](screenshots/offgrid-5b4c5-picker.png), [confirmation](screenshots/offgrid-5b4c5-authorization.png), [microSD browsing](screenshots/offgrid-5b4c5-breadcrumb.png), [Android Storage](screenshots/offgrid-5b4c5-android-storage.png) and [Android navigation](screenshots/offgrid-5b4c5-android-navigation.png).

With Wi-Fi and mobile data disabled and no active default network, fresh localhost navigation opened File Manager and Storage Settings. Both storage volumes remained browsable, a disposable upload/download passed and was removed, and the migrated ROM assignment remained visible. An existing SD-hosted SNES game launched and displayed its publisher frame. The first attempt encountered Chrome's wake-lock restriction on a background tab; the foreground retry rendered the game. The integrated player and Start Game behavior were retained. Radio settings were restored afterward.

A normal restart was initiated from System Settings in Mac Chrome over LAN. Health returned HTTP 200, SQLite integrity was `ok`, the deployed revision and migrated assignment fingerprint persisted, and Copyparty remained a single process. No full device reboot or physical card removal was performed.

## Automated checks and cleanup

The focused storage tests passed 17/17 and TypeScript checking passed on macOS. The final production build passed on the Moto with its existing dependencies. The previous deployment remains available for rollback. Disposable test content, temporary assignments and authorizations were removed. Temporary deployment files and ADB forwards were removed after verification. Full-device reboot and card eject/reinsert remain deferred to Milestone 7. No physical iPhone verification was performed.
