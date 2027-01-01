# MAINT.1A — Fresh installation storage initialization

## Finding

The fresh installation uses OFFGRID's isolated shared root for default category assignments. The root exists, but category directories are not initialized. The previous resolver reports a missing directory as unavailable and read-only. Termux's Android shared alias is resolved from the Termux home independently of the private runtime HOME. Existing removable ROM discovery remains separate. An accessible alias alone does not prove a category folder exists or is writable.

## Correction

Storage settings distinguish OFFGRID private storage, Android internal shared storage and detected microSD storage. The initialization panel recommends Android shared storage when available. The user selects a location and one category or all categories, explicitly confirms creation and may add those folders to service assignments. Existing folders and files are reused. Saved assignments are retained. A missing implicit private default can be replaced only when no saved assignment exists and the private folder is absent. No content is moved. File Manager access requires its separate authorization workflow.

The server validates detected locations, rejects links in managed paths, creates components individually and checks read/write access with an exclusively created temporary file. It removes only its own probe. Missing, disconnected, permission-denied and read-only states are reported separately. Filesystem access checks cannot guarantee a later write will succeed. A failed batch may leave already-created folders in place.

When the Termux shared alias is unavailable, the page explains the supported `termux-setup-storage` workflow. Android grants to Companion and Termux are separate. The existing Companion RUN_COMMAND integration uses a fixed command allowlist. A separately reviewed fixed setup command could request Termux storage setup with explicit consent, but foreground interaction and Android permission prompts may still be necessary. This change adds no command or permission.

## Qualification

Local typecheck passed. The focused storage, read-only and ROM library suites passed 34 tests. Synthetic filesystem fixtures cover missing categories, explicit authorization, existing content and assignments, private HOME with separate aliases, internal and removable locations, disconnection, permission denial, read-only directories, symlink rejection, write probes, persistence across service instances, and explicit File Manager authorization. Existing ROM discovery and encrypted backup fixture tests passed. Android filesystem behavior and the new UI have not been physically qualified.

Targeted ESLint reports extensive existing formatting and import-rule violations in these files. Typecheck and focused tests pass. No broad formatting changes were made.

## Candidate and deployment plan

Propose server 1.0.8 fresh installer and signed managed 1.0.7-to-1.0.8 update after separate release qualification using the permanent signing identity. Preserve prior artifacts and Companion 1.0.15. The existing Companion's fresh installer policy pins 1.0.7. A new installation can use that supported installer and then a qualified managed update once available. Direct fresh installation of 1.0.8 would require a separately approved Companion policy update and signed APK. Managed discovery still requires compatible signed manifests and source identity checks.

After owner approval, preflight storage, health, SQLite, managed identity, signing trust and recovery checkpoints. Verify candidate checksums and source compatibility. Use the supported managed update, retaining settings, keys, databases, content and assignments. Verify health and integrity, then open Storage settings. Confirm the three location choices and statuses, authorize a dedicated test folder on accessible shared storage, verify the write check, and confirm persistence after restart. Separately authorize that folder in File Manager and verify access. Check existing microSD ROM discovery and reject an inaccessible location. Do not move content, change permissions without consent, or activate a restore. Stop on unexpected failure. Physical update activation requires separate owner approval.

## Storage accounting

Mac available at start 12,206,284 KiB and at close 11,767,232 KiB. Shared and data storage on Moto were 71,659,900 KiB and 71,659,908 KiB respectively at start and close. Mac volume changes cannot be attributed solely to this task. No large build or package was created. Local test fixtures were removed by the tests. No Moto changes, releases or signing operations were performed.
