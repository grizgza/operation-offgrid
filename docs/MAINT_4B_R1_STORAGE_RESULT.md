# MAINT.4B.R1 — Cleanup result

**BLOCKED / NO-GO.** The approved cleanup could not recover enough space under the stated conditions. No packaging, signing, qualification, deployment or publication was performed.

## Approved paths

- `.android-toolchain/gradle/caches` (1,109,408 KiB) was skipped. Running Gradle and Kotlin daemons referenced it, and it contained 975 generated Kotlin source files.
- `android-companion/app/build/intermediates` (74,212 KiB) was skipped. It contained copied shell source assets.
- `android-companion/app/build/tmp` (4,404 KiB) was removed after checking its exact path, 440 generated class/scratch files, absence of links and tracked files, and open handles.
- `admin/build` (31,532 KiB) was skipped. It contained compiled application code and copied shell scripts.

No other files were removed. The retained SDK and Gradle wrapper remain in place. Full toolchain execution was not tested because Android builds are out of scope.

## Storage and next decision

Mac available space was 10,018,096 KiB before and 10,018,192 KiB immediately after cleanup, approximately 9.55 GiB. Filesystem activity and shared blocks mean the measured change does not establish the exact reclaimed allocation. The 10 GiB minimum and 5 GiB projected operational reserve gate were not met.

To continue, the owner can free additional internal space independently, or authorize a revised cleanup after the idle Gradle/Kotlin daemons have stopped and generated cache source files have been explicitly accepted as disposable. A separate archival and removal manifest for inactive historical artifacts is another option. Preserve signed releases, migration inputs, signing identities and evidence. No further cleanup is authorized here.
