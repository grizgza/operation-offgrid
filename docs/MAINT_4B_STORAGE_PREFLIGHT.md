# MAINT.4B — Storage preflight blocked

**BLOCKED / NO-GO.** The Mac development volume has less than the required 10 GiB available. No release build, signing, qualification, deployment, publication or cleanup was performed.

## Measurements

The preflight measured 9,994,556 KiB available on the Mac, approximately 9.53 GiB. The Moto reported 68,437,484 KiB shared and 55,426,688 KiB removable available. Only read-only device storage measurements were made.

## Proposed cleanup for owner approval

Paths below are relative to the Android Companion worktree. Sizes are allocated `du` estimates, not guaranteed reclaimable space.

| Exact path | KiB | Role and disposition |
| --- | ---: | --- |
| `.android-toolchain/gradle/caches` | 1,109,408 | Regenerable Gradle dependency/build cache. Not needed for the proposed server-only release. Removing it can require network downloads for later Companion builds. Archive first if offline rebuilding must be preserved. |
| `android-companion/app/build/intermediates` | 74,212 | Regenerable Android intermediate output. Not needed for the frozen APK; preserve signed APKs and reports. |
| `android-companion/app/build/tmp` | 4,404 | Regenerable Android build scratch. Preserve release outputs separately. |
| `admin/build` | 31,532 | Generated server build output. Regenerate from source before packaging; preserve prior signed packages and qualification evidence. |

The four paths total 1,219,556 KiB (about 1.16 GiB). If fully reclaimed, available space would be approximately 10.69 GiB. The Gradle cache alone would bring it to about 10.59 GiB. APFS sharing and concurrent disk activity may reduce actual recovery. Prefer the cache first, then the smaller outputs only if needed. Before any removal, revalidate exact paths, links, active build processes, dependencies and recovery requirements. No process-level deletion preflight was completed here.

The encrypted OFFGRID vault was mounted and reported encrypted and writable during the read-only audit. If archival is requested, recheck its identity and encryption before writing, verify the archive and representative restoration, then obtain separate approval for source removal. No archive was created.

## Protected material

The retained SDK, emulator images and AVD state, permanent signing identities, frozen signed artifacts, original migration distributions, acceptance evidence and recovery checkpoints remain protected. The Gradle cache is distinct from the Gradle wrapper and SDK. Historical packages in `dist` occupy about 3.98 GiB, including signed releases and qualification material; do not bulk-delete them. In particular, `dist/maint3b`, `dist/maint1b` and `dist/apk6c/closeout2-v107` contain source-version artifacts needed for the proposed update paths. The historical `dist/apk6b` packages also need individual dependency and recovery review before any archival/removal proposal.

## Packaging estimate and next gate

Allow roughly 3–5 GiB of additional peak space for sequential packaging and qualification, including four roughly 150 MiB signed archives, a portable package, extracted source/target trees, dependency installation and temporary qualification copies. This is a planning estimate, not a measured packaging peak. At 10.69 GiB free, a 5 GiB peak would leave roughly 5.69 GiB. Recheck free space and actual staging size before every substantial stage and stop if the safety reserve cannot be maintained.

Obtain explicit approval for an exact cleanup manifest or additional free space, then remeasure. Signing, three independent managed-path qualifications, physical deployment, and publication preparation remain outstanding. Companion 1.0.16 and all frozen server artifacts remain unchanged.
