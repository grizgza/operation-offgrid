# Milestone 5H.5C — Production Remote Content Compatibility

## Deployment result

The version-pinned Kolibri remote content URL correction is deployed on the Moto G Power. The active OFFGRID source revision is `6b9fe2c50cb75cdd065584d5fbdedfcf0875731b`, which includes approved correction `8a0dfb5` plus the necessary same-version runtime-cloning integration. Production Kolibri remains `0.20.0-beta1`.

The deployment preserved the original beta1 runtime and the verified Kolibri 0.19.5 rollback runtime. It cloned the installed beta1 environment, applied the source-fingerprint-pinned patch to the clone and launched the clone through the managed service. The expected unpatched source fingerprint was `920b38087920a3ac5553f39a391062cbfab5f913fff82d5bfe3a87d1c684e083`. The production clone produces canonical Studio URLs without the local `/kolibri/` prefix. No Kolibri version upgrade, content re-import or database migration was performed. The normal managed startup migration check ran; the Kolibri database hash remained unchanged and integrity returned `ok`.

The new application release passed build and Android TypeScript preflight before activation. A dedicated staging directory and validated archive were used. The release pointer changed only after staging checks passed. Automatic rollback was disabled; no rollback was executed. Production health returned HTTP 200, the Kolibri managed status was healthy/operational, OFFGRID and Kolibri SQLite integrity checks returned `ok`, and exactly one foreground Kolibri process was observed. Kolibri and ZIP-content listeners remained on `127.0.0.2`; direct LAN connection to the native Kolibri port was refused. The existing microSD content assignment, passwordless LAN preference, user content, accounts, progress and databases were preserved. The verified pre-upgrade snapshot, original beta1 runtime and 0.19.5 runtime remain intact.

## Remote content verification

Focused HTTP range checks against the managed native Kolibri backend returned 206 with correct content types for representative remote resources:

| Content | Result |
|---|---|
| Thumbnail PNG | 206, `image/png` |
| Listen MP3 | 206, `audio/mpeg` |
| Watch MP4 | 206, `video/mp4` |
| Read PDF | 206, `application/pdf` |
| Practice exercise resource | 206, `application/octet-stream` |

The requests confirmed the prefixed local route maps to canonical upstream checksum URLs. Browser verification is the acceptance evidence for actual rendering: the user tested production Education Platform content in Mac Chrome over LAN and reported **PASS** for My Juffrou, Listen, Watch, Practice and Create. These are user-reported rendering/playback results; HTTP responses alone are not counted as browser playback.

The user also reported Chif 5 playback from Library as **PASS** and playback from Downloads as **FAIL**. Downloads remains a separate unresolved defect; the remote URL correction did not resolve it and no speculative change was made. Individual upstream asset omissions remain possible: the previously tested `993ce0c1396351e42304404e469b4ccb.jpg` is absent upstream and returns 404 at its canonical Studio URL. This is distinct from the corrected local prefix construction.

| Requirement | Status |
|---|---|
| Mac Chrome, Read / illustrated book | Pass (user confirmed My Juffrou) |
| Mac Chrome, Listen | Pass (user-reported) |
| Mac Chrome, Watch | Pass (user-reported) |
| Mac Chrome, Practice | Pass (user-reported) |
| Mac Chrome, Create | Pass (user-reported) |
| Chif 5 from Library | Pass (user-reported) |
| Chif 5 from Downloads | Fail; separate defect remains |
| Moto Android browser playback and touch | Not verified |
| Cold-cache offline My Juffrou and Digital Discovery 2 | Pending |
| Downloaded content regression and one new small download | Backend checks only; browser/offline playback pending |

The Moto was connected over ADB and Wi-Fi/mobile data were temporarily
disabled for the requested offline check. The available computer-control
inventory did not expose an Android screen or Android Chrome session, so no
offline page interaction is claimed. Both radio preferences were restored to
their original enabled state (`airplane_mode_on=0`). Offline acceptance still
requires an on-device browser interaction.

## Security, lifecycle and retained state

The patch is limited to checksum-addressed streaming paths and preserves the Kolibri trusted remote origin. It does not introduce an OFFGRID remote proxy, broaden host/origin validation, forward OFFGRID credentials, change CSRF behavior, alter GET/HEAD restrictions, or weaken the isolated ZIP/H5P content origin. A request lacking browser provenance remained rejected with 403 in focused verification. The managed runtime remains loopback-only. The browser reported the Education Platform operational after the update.

Session invalidation for the previously exposed session remains unverified. Authenticated/unauthorized LAN behavior, explicit CSRF and Host/Origin checks, LAN disable/re-enable, OFFGRID-initiated restart, learner progress persistence after this deployment, physical Android rendering and actual radio-disabled offline playback are not claimed as passed. Existing user access preferences were not changed. No credentials or session values were recorded.

## Recovery and staging preservation

The verified snapshot and prior release/runtime were retained. The release procedure had automatic rollback disabled, in accordance with the user's instruction. The 1,317-member accidental staging inventory and its paths were not modified. No production content, archive, account, storage assignment or rollback file was deleted or moved.

## Recommendation and remaining work

The remote URL correction is deployed and accepted for the user-tested Mac Chrome content categories. Overall 5H.5C acceptance is **partial** until physical Android playback and touch testing, the requested cold-cache offline checks, one small download/playback regression, and outstanding security checks are completed. Retain the current release and beta1 runtime; do not roll back without explicit user approval. Continue investigating Chif 5's Downloads route independently.
