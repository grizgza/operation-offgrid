# Milestone 5H.4F — Kolibri 0.20 Beta Physical Compatibility Evaluation

**Assessment date:** 2026-12-15  
**Device:** Moto G Power (2026), Android 16, Termux Python 3.14.10, ARM64  
**Production application:** `a92ceb4`  
**Production Kolibri:** 0.19.5 (left running and unchanged)  
**Beta tested:** official Kolibri 0.20.0-beta1, isolated from production

## Conclusion

Beta1 is a promising native Termux candidate. It installed and ran on the Moto, accepted one actual schema 6 Global Digital Library item, wrote its complete H5P resource to the assigned microSD test directory, and rendered that book with Wi-Fi and mobile data off and Chrome's cache disabled. Beta1 also streamed two previously problematic remote media items successfully.

This assessment **does not meet the 5H.4F production adoption acceptance criteria**. Only one of the six requested channels had a resource imported and read end-to-end. Offline verification covered that illustrated book, not a video, exercise, HTML5 simulation, or learner progress. The existing three-origin OFFGRID embedding, LAN browser, authentication/security routes, and theme synchronization were not retested against beta1. Most importantly, a 0.19.5 runtime could boot against a disposable beta-imported database, but a content-node query failed because the beta schema has `content_localfile.file_size_bigint` where the old runtime expects `file_size`. An in-place downgrade is therefore unsafe. Keep production on 0.19.5; do not adopt this prerelease without a preserved pre-upgrade database/content backup and completion of the outstanding checks.

## Artifact and isolated setup

The official [Kolibri 0.20.0-beta1 release](https://github.com/learningequality/kolibri/releases/tag/v0.20.0-beta1) wheel was used:

| Measurement | Result |
| --- | ---: |
| Wheel | `kolibri-0.20.0b1-py3-none-any.whl` |
| Compressed download | 63,252,498 bytes (about 60.3 MiB) |
| SHA-256 | `d11b0839a882be02c69529d774493d190d1f406e821c3357ca6ca9bb2792bb9c` |
| Expanded isolated virtual environment | `du` reported about 183 MB (about 175,266 KiB / 171 MiB) |
| Beta home before content | About 7.2–7.6 MiB |
| Dedicated microSD test content | About 20–47 MiB during test copies; removed at closeout |
| First startup | About 15 seconds |
| Idle RSS | Samples ranged from about 114 MiB shortly after start to 167 MiB later; not a controlled benchmark |

The expanded venv measurement includes Kolibri and its installed dependencies; the dependency-exclusive portion was not separated. Peak temporary installation/scratch storage was also not instrumented, so those requested measurements remain open.

The venv was created under `~/tmp/kolibri-5h4f-beta1`; its `KOLIBRI_HOME` was `~/tmp/kolibri-5h4f-kolibri-home`. Beta bound to loopback only on ports 49251/49252. Content was assigned to the app-specific Termux SD path `/storage/FF72-BBDE/Android/data/com.termux/files/NOMAD-Shared/kolibri-5h4f-content`. The microSD is exFAT and had approximately 53 GiB available at assessment time. Production used separate homes and ports and was not modified.

The prior 0.19.5 assessment recorded a 103,738,893-byte wheel, approximately 366 MiB venv, 2.7 MiB initial home, 3.69-second warm start and about 109 MiB RSS. These are historical, non-controlled measurements from different runs; they indicate beta1's observed venv was smaller, but do not establish a fair performance comparison. Peak temporary installation storage was not instrumented, so no peak figure is claimed. The beta emitted an Android distro-identification warning and Python 3.14 syntax warnings. No system package or Python upgrade was performed.

The beta source schema registry supports versions 5–7 (current 7), including the Studio schema 6 that the pinned 0.19.5 importer rejected. See the [beta1 schema registry](https://github.com/learningequality/kolibri/blob/v0.20.0-beta1/kolibri/core/content/constants/schema_versions.py) and [deployment options](https://github.com/learningequality/kolibri/blob/v0.20.0-beta1/kolibri/utils/options.py).

## Content and playback results

| Requested source | Result on beta1 | Scope of evidence |
| --- | --- | --- |
| Global Digital Library | **Pass, one item.** `My Juffrou` (2.25 MB) imported from schema 6; request reached `COMPLETED`; database showed one channel, four nodes and two LocalFiles; `available=1`. The `.h5p` resource was 2,245,516 bytes and stored on the dedicated SD assignment. | Android Chrome opened the item, rendered its cover/title and Read action, then showed page 1/10 and page 2. With Wi-Fi and mobile data disabled, active network `none`, and Chrome cache disabled, the same locally stored book reopened and rendered. The reader's required requests returned HTTP 200. |
| Free English with Hello Channel | **Remote streaming pass for one previously problematic video.** | `Lesson 1` loaded with `readyState=4`, `networkState=1`, duration 430 seconds and no media error; Play displayed a video frame. This was remote streaming, not a downloaded/offline test or schema import. |
| Stanford Digital MEdIC Coronavirus Toolkit | **Remote streaming pass for one previously problematic clip.** | `Hand Washing 20 Seconds` loaded with `readyState=4`, duration about 6.006 seconds and no media error; the animated educational player rendered. This was not an offline download test. |
| Touchable Earth (en) | **Partial catalog/navigation pass.** | English catalog folder navigation reached China and listed items. No leaf resource import or playback was completed. |
| Pratham Books' StoryWeaver | **Catalog presence only.** | Visible in catalog; no resource-level result established. |
| PhET Interactive Simulations | **Catalog presence only.** | Visible in catalog; no simulation launch/import result established. |

The beta restart check passed: after stopping and restarting the isolated beta, its loopback health endpoint returned HTTP 200, the assigned SD content path and 2,245,516-byte test resource remained present, `manage check --deploy` completed with the same Django security warning, and the content database still reported four nodes and one channel. A helper attempted the unsupported `kolibri version` CLI subcommand; this only produced a usage message and did not affect the health or content checks.

Download progress reached a completed state for the GDL item. A separate size-accuracy comparison between UI estimates and all imported resources was not performed. No test covered video download/offline playback, an interactive exercise, a PhET simulation, StoryWeaver content, or learner progress persistence.

## Offline, storage, and network restoration

The SD assignment was directly confirmed in the beta settings and persisted through the normal beta restart. The complete GDL H5P file and cover were on the app-specific SD path; no ROM, production content, or user document was used. The test book rendered with Android radios off, no active network, and browser cache disabled. Original device settings were restored afterward: Wi-Fi enabled, mobile-data setting enabled, airplane mode off, and active default network restored.

This demonstrates offline rendering for that imported illustrated book and SD path. It does not establish offline playback for videos, exercises, interactive HTML5 content, or all external assets. No physical card eject/reinsert was part of this milestone.

## Runtime, integration, theme, and security

Native ARM64 execution and loopback binding were confirmed. The beta's isolated browser page could browse the catalog and use its native content reader. Existing production ports, configuration, accounts, data and OFFGRID gateways were not changed.

Because the requested six-channel content acceptance was incomplete, the assessment did not proceed to full three-origin OFFGRID integration verification. Consequently, beta compatibility with the production iframe, Android Chrome and Mac Chrome over LAN, OFFGRID authentication, gateway route allowlists, learner/admin flow, cookie forwarding, host/Origin/CSRF checks, ZIP content-origin isolation, fullscreen controls and live light/dark theme synchronization remains **unverified**. No security policy was weakened. Beta loopback binding is confirmed, but it is not a substitute for testing the complete proxy boundary.

Beta1 successfully rendered Kolibri's own catalog and imported H5P book UI. No beta OFFGRID theme hook or visual integration prototype was exercised, so theme parity is unverified.

## Database migration and rollback

An online backup of the production 0.19.5 SQLite database was made into disposable test homes only. The source integrity check returned `ok`. The snapshot contained one facility user and five existing content-request rows, but zero channel metadata, content nodes, LocalFiles, files, memberships or learner-progress records. Therefore, this dataset could not prove preservation of real learner progress or downloaded production content.

Beta1 `manage migrate --noinput` against the 0.19.5 clone reported no migrations to apply; SQLite integrity remained `ok`, and the observed user/request counts remained unchanged. A disposable 0.19.5 runtime also started successfully against an untouched copy of that database on separate loopback ports.

For the in-place downgrade test, the beta-imported disposable database and SD resource were copied into another test home. The old 0.19.5 runtime started and its content-channel endpoint returned HTTP 200. However, a content-node query returned HTTP 500 with `sqlite3.OperationalError: no such column: content_localfile.file_size`. Beta1 uses `file_size_bigint` in that schema. The old runtime could serve the raw H5P bytes in the test but could not correctly query imported metadata. This confirms **no safe in-place downgrade** for a beta-mutated database.

Rollback must restore the complete pre-upgrade 0.19.5 database backup and matching content store/configuration, then start the preserved 0.19.5 application. Merely replacing the application code while retaining a beta-migrated database is insufficient. Account/progress/content preservation through a real populated upgrade was not tested; never run the beta migration against production as part of this assessment.

## Recommendation and remaining work

Keep Kolibri 0.19.5 in production. Beta1 resolves the tested schema 6 import path and demonstrates SD-backed offline reading for one item, while improving two previously failing remote media cases. The evidence is encouraging but too narrow to approve production adoption.

Before reconsidering a stable release, complete resource-level imports and rendering from all requested sources, representative video/exercise/HTML5 offline tests with cache disabled, accurate size/progress checks, learner progress persistence on a populated disposable database, restart recovery, Android and Mac LAN integration/security/theme checks, and an explicit snapshot-based upgrade/rollback rehearsal. Account for the downgrade schema incompatibility in the operational upgrade procedure.

All beta and cloned 0.19.5 instances were stopped after testing. Their temporary venvs, homes, copied databases/content, SD fixtures, task staging files, and ADB forwards were removed. Production Kolibri process and data were preserved. The original device network state was restored. `PUBLIC_DOMAIN_EBOOKS_REPORT.md` was preserved.
