# Milestone 5H.4H — Controlled Kolibri Production Upgrade

> **State update (2026-12-16):** The user later resumed the production trial
> and explicitly prohibited rollback without approval. Accordingly, this
> report's original closeout below is historical, not the current device
> state. Kolibri 0.20.0-beta1 is again active through OFFGRID on the Moto,
> with the verified pre-upgrade snapshot and 0.19.5 runtime retained. The
> latest content rendering work is incomplete; see
> [5H.4H.1](MILESTONE_5H4H1_KOLIBRI_PRODUCTION_ADOPTION.md). No rollback has
> occurred since the user resumed the trial.

**Date:** 2026-12-16  
**Production baseline:** OFFGRID `a92ceb4`, Kolibri 0.19.5  
**Candidate:** Kolibri 0.20.0-beta1  
**Outcome:** Beta trial rolled back; production remains on the verified baseline.

## Outcome and decision

The controlled beta deployment reached a running Kolibri 0.20.0-beta1 through
the actual OFFGRID service manager. Focused checks passed for the active
production runtime root, the application and Kolibri databases, the assigned
SD content directory, managed Kolibri restart, application restart, and
Android and Mac Chrome access to the embedded sign-in page over LAN.

The beta is **not left active**. The saved access settings are
`authEnabled=false`, `lanEnabled=true`, and
`unauthenticatedLanConfirmed=true`. The required authenticated-LAN and
unauthorized-authenticated-LAN cases could not be tested without changing the
user's existing access preference or credentials. The user's explicit
rollback condition says not to leave beta1 active when mandatory security
verification is blocked. The complete verified pre-upgrade snapshot was
therefore restored as a set. No authentication or LAN setting was changed.

Production is again running OFFGRID `a92ceb4` and Kolibri 0.19.5 from
`~/nomad-m2b`. Milestone 5H.4H is **incomplete and held for review**; this
document does not authorize another upgrade attempt.

## Upgrade preparation and correction

The active persistent environment was confirmed as `~/nomad-m2b`, sourced from
the mode-600 `~/.nomad_env`. The active application and the snapshot's rollback
manager both resolved that same root. The empty default `~/nomad` directory was
not used or modified. The verified Kolibri beta wheel was staged locally and
checksum-pinned. The first install attempt failed because the official beta
wheel is not published as a PyPI prerelease candidate. Commit `78633cd`
corrected installation to use only the locally staged artifact, verify its
SHA-256, and install using the pinned lock with network access disabled. Eight
focused Kolibri integration tests, TypeScript typecheck, and production build
passed for that correction.

The corrective app release was deployed behind the existing rollback wrapper.
The actual Settings → Education Platform manager installed beta1 into a new
environment while retaining the 0.19.5 environment. Settings reported
`0.20.0-beta1` and `Operational`. Subsequent migration and service checks ran
against the real OFFGRID app and gateways.

## Pre-upgrade backup and data preservation

Before migration, the consistent snapshot was created at:

`~/nomad-m2b/backups/kolibri-5h4h-preupgrade-20261216T164843Z`

The snapshot is approximately 531 MiB and contains roughly 21,718 files. It
includes the `a92ceb4` app release; Kolibri 0.19.5 runtime, database and
configuration; OFFGRID SQLite database, config and Redis state; the persistent
`.nomad_env`; and the assigned removable-storage `OFFGRID-Education` content
directory. The snapshot's `MANIFEST.sha256` was verified before restoration.
Available storage was sufficient for the snapshot and the separate retained
trial files.

Before the upgrade, the assigned storage
`~/storage/external-1/OFFGRID-Education` was available, writable and readable.
The production Kolibri database had no content nodes, channels or local
content files, and the assigned content directory was empty. The existing
database contained one facility user and dataset, two attempt logs, ten user
session logs, and eighteen content session logs. After the beta migration,
those database records were retained and both SQLite databases passed
integrity checks. There was no installed production lesson to open during this
upgrade; earlier disposable offline book/video/exercise results remain in
5H.4G evidence and are not presented as production-content acceptance.

No ROM paths, ROM files, ZIM archives, notes, AI models, storage assignments,
credentials, authentication preferences, or other application data were
modified. The unused default `~/nomad` runtime was left untouched.

## Focused acceptance results

| Check | Result |
| --- | --- |
| Correct runtime root and persistent environment | **Passed.** Upgrade and rollback targeted `~/nomad-m2b`; `.nomad_env` was included in the snapshot. |
| SD content storage before upgrade | **Passed.** Assigned path was available, readable and writable; no production content was present. |
| Backup sufficiency and consistency | **Passed.** 531 MiB snapshot, verified manifest and full runtime/config/data set; snapshot remained intact after use. |
| Beta installation and version detection | **Passed.** Settings reported Kolibri 0.20.0-beta1 Operational. |
| Application and Kolibri database integrity | **Passed during beta trial and after rollback.** Both databases returned `integrity_check=ok`. |
| Education Platform gateway / LAN | **Passed for the configured passwordless profile.** Mac Chrome over LAN displayed the beta sign-in page. Android Chrome displayed the restored 0.19.5 sign-in page after rollback. |
| Kolibri loopback isolation | **Passed.** The Kolibri backend remained loopback-bound; direct LAN access to the backend was refused while the gateway served the embedded reader. |
| Gateway host and cross-origin rejection | **Passed.** Invalid Host and cross-origin POST attempts returned 403 through the gateway. |
| OFFGRID credentials forwarded to Kolibri | **Source and prior integration verified; no credentials were entered in this milestone.** The browser test stopped at sign-in. |
| Kolibri managed start/restart | **Passed.** The beta trial's managed restart completed; after snapshot restoration the 0.19.5 Settings Start action completed and reported Operational. |
| OFFGRID managed restart | **Passed.** N.O.M.A.D. was restarted through its managed action and Kolibri returned healthy; Mac and Android Chrome LAN pages loaded. |
| LAN disable/re-enable | **Not run.** It would change the saved access setting and was not needed to decide the blocked authentication acceptance. |
| Passwordless LAN | **Passed.** It is the saved production access mode; the LAN page loaded in both browser environments. |
| Authenticated LAN / rejection of unauthenticated remote users | **Blocked.** Authentication is disabled by the saved user preference. No password or access preference was created or changed. |
| Actual production lessons and media playback | **Not applicable to the production dataset.** The assigned library had zero channels and local content files. 5H.4G disposable content results are documented separately. |
| Duplicate/orphan Kolibri processes | **Passed after rollback.** Exactly one Kolibri process remained; active manager status reported Redis, web and worker running. |

No external package download was needed after beta artifacts were staged. The
final deployed state does not contain beta1 as the active runtime.

## Rollback performed

The rollback restored the complete pre-upgrade snapshot rather than downgrading
the migrated beta database in place. Beta trial release/runtime/config/Redis
and its database were retained separately under:

`~/nomad-m2b/backups/kolibri-5h4h-beta1-trial-20261216T`

The trial's assigned content directory was retained at:

`~/storage/external-1/OFFGRID-Education.beta1-rollback-archive`

The original assigned directory was restored from the snapshot. The final
focused report confirmed: HTTP 200 health, Kolibri 0.19.5 installed/running/
healthy, the active and snapshot core managers resolving the production root,
SQLite integrity `ok` for both databases, matching snapshot hashes for both
databases and `.nomad_env`, a passing complete snapshot manifest, readable and
writable assigned content path, and exactly one Kolibri process. Mac Chrome
rendered the embedded Kolibri 0.19.5 sign-in page over LAN; Android Chrome
showed the Education Platform as Operational and the Kolibri 0.19.5 sign-in
page. The original Wi-Fi and mobile-data settings were not changed during this
upgrade attempt.

## Existing network behavior and deferred reliability work

The recovery milestone documented that a restart performed while Wi-Fi was
disabled leaves the Kolibri gateway loopback-only after Wi-Fi returns. A
supported managed restart with Wi-Fi active restores LAN access. This is an
existing baseline behavior, not a beta regression; no automatic network
monitor was added.

Track these separately from this upgrade attempt:

- Persistent production runtime discovery.
- Missing environment configuration detection and prevention of accidental
  empty runtime initialization.
- Automatic LAN listener recovery after network changes.
- Removable-storage discovery after device reboot.
- Read-only investigation of the missing ROM directory.

## Artifacts and verification record

- Application correction commit: `78633cd` (verified local beta wheel install).
- Final active app revision: `a92ceb4`.
- Final active Kolibri: `0.19.5`.
- Verified snapshot: `~/nomad-m2b/backups/kolibri-5h4h-preupgrade-20261216T164843Z`.
- Focused device report: `kolibri-5h4h-final-rollback-result.txt` in Termux Downloads.
- Android LAN screenshot: captured at the final restored Education Platform sign-in page.
- Existing 5H.4F/G/G.1 reports retain prior beta compatibility and isolation evidence.

**Recommendation:** retain the restored 0.19.5 production installation. Review
the required authenticated-LAN verification approach without changing the
current saved access profile before authorizing another production beta trial.
