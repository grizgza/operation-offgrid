# Milestone 6C.2C.1 — Runtime Identification and Isolated Recovery Drill

**Result: CONDITIONAL PASS.** Runtime identities are confirmed. The encrypted OFFGRID core bundle and the same-version isolated Kolibri database backup/restore both passed with synthetic data. Production remained healthy and unchanged. Production backup readiness remains conditional because Redis is not snapshotted and the production Copyparty configuration was not included in a full backup; Qdrant is not installed in this native Termux deployment.

**Starting repository checkpoint:** `4878185830a147370fc69688aaaa51296fb59a33`

**Production application revision:** `a35452f499538117374483e21d0d40764a9324a6`
**Production changes:** none; no production service was stopped or restarted.

## Runtime identity and isolation

| Component | Confirmed identity |
| --- | --- |
| Runtime selector | `$HOME/.nomad_env` selects `$HOME/nomad-m2b`. Node is `v24.23.0`. |
| Active OFFGRID | Source working directory `$HOME/nomad-src-ai-a35452f/admin`; production DB `$HOME/nomad-m2b/data/nomad.db`; config `$HOME/nomad-m2b/config`; `HOST=127.0.0.1`, `PORT=8080`, `NODE_ENV=production`. Two active Node processes were mapped to this source and runtime. The source directory identifies `a35452f`; the full revision is recorded above from production release metadata. |
| Production Redis | PID 3587, working directory `$HOME/nomad-m2b/redis`, loopback port 6379, AOF enabled. |
| Retained isolated Redis | PID 30776, working directory `$HOME/offgrid-5j4a-isolated-f41bb00/redis`, separate port 16379. It belongs to the pre-existing isolated runtime and was not changed. |
| Active Kolibri | PID 4009 uses `$HOME/nomad-m2b/kolibri/venv-c47d85ef-3e88-463f-a44c-7f5be92624a8/bin/python`; package version `0.20.0b1`; `KOLIBRI_HOME=$HOME/nomad-m2b/kolibri/data`; URL prefix `/kolibri/`. This was read from the active process, not inferred from other installed environments. |
| Copyparty | PID 3726, working directory `$HOME/nomad-m2b/run/copyparty`. Its effective config is `$HOME/nomad-m2b/config/file-sharing.json`; it contains `enabled` and `storagePath` fields. The path value is deliberately not recorded. |
| Qdrant | Not installed or applicable to the observed native Termux deployment: no executable, process, or listener on 6333/6334. The Docker service definition is not used by this Android backend. |

The application, restored test runtime, Redis directories, configuration, APP_KEYs, DBs, runtime directories, and ports were distinct. The restored app used a synthetic APP_KEY, DB and config, loopback port 18100, and test Redis port 16400 with the worker disabled. The test reused the retained isolated release and its dependencies read-only; it did not share writable production state. Storage assignments were restored byte-for-byte. No external content was copied.

## Physical OFFGRID core backup and restore

The existing 5J.4A isolated runtime was identified as the test baseline (release `f41bb001bf52d0323294116a832ebfe74887face`). A synthetic source was created under its dedicated `tmp/6c2c1-*` paths. A new destination was restored under `$HOME/offgrid-6c2c1-restores-*`, not over the source or production. The test used the existing Node 24 dependencies and an ephemeral in-memory passphrase; the value was never written or reported.

| Check | Result |
| --- | --- |
| Encrypted `.ogb` | 277,707 bytes; SHA-256 `cedf8ca4afdf1a540a3f14a5881592dd36dc1a5143e6721c8e6413596993e5ae`; stored on the Termux-owned microSD path. |
| Archive and DB checks | Authenticated archive verification passed; SQLite `integrity_check=ok`; migration ledger 33 rows. |
| Restored state | SQLite integrity `ok`; ledger 33; synthetic note/tag, custom service card, and KV setting each present; runtime environment, APP_KEY pairing, storage registry, synthetic share config and fixture checksums matched. APP_KEY was confirmed preserved without revealing it. |
| Content assignments | Registry bytes matched. Assignment paths were retained as references; no user content was copied or redirected. |
| Isolated startup | Managed start succeeded; `/api/health` and root route returned HTTP 200 on `127.0.0.1:18100`; worker remained disabled; managed stop succeeded. No isolated test process remained at final scan. |
| Production boundary | Production health was HTTP 200 before and after. Production DB integrity was `ok`; the 33-row Adonis migration ledger and aggregate note/tag/card/KV counts were unchanged. No production path was used as a restore target. |

The report is based on drill `1797796447684-792a7e46`. The bundle estimated 258,218 bytes of payload, 323,754 bytes archive and 840,190 bytes private scratch at peak. Actual encrypted bundle size was 277,707 bytes. The paired restore journal recorded completion. Existing 25/25 focused automated tests from 6C.2B were reused; no broad suite or build was repeated.

## Isolated Kolibri 0.20.0-beta1 backup/restore

The active production venv and exact package were reused as immutable code, with independent Kolibri homes and DBs. The source and restore homes were private Termux paths under `offgrid-6c2c1-kolibri-*`; no production `KOLIBRI_HOME`, database or content store was opened by the fixture commands. No channel content was downloaded or duplicated.

An isolated facility, synthetic learner account, one video-progress row (`progress=0.625`, `time_spent=17`), one channel root and one `ChannelMetadata` row were created using the installed Kolibri models. Kolibri `manage dbbackup` produced a 118,437-byte `.dump` (SHA-256 `44a3326982fdf979864a5754a98e0ff016ebcf4b53c4a2e368506eb9bbe108aa`). The same-device `manage dbrestore` command restored it into a distinct fresh Kolibri home. Both source and restored DBs returned SQLite `integrity_check=ok`, with 226 Django migration rows and matching counts: one facility learner, one progress record, one content node and one channel metadata row. The synthetic progress values matched. The isolated `options.ini` SHA-256 matched after explicit sidecar copy. No migrations were pending or applied during restore.

This verifies Kolibri's installed native dump and same-device restore commands for a small offline synthetic database. It does not prove production backup consistency under a running service, encrypt the dump as an `.ogb` optional-service payload, restore educational files, or exercise Kolibri service start. Production Kolibri remained running and unmodified. The package emitted an `Unknown distro type 'Android'` warning while otherwise completing; record this as a runtime warning, not a restore failure.

## Redis, Copyparty, Qdrant and external content

- **Redis:** production AOF is enabled; last AOF write status was `ok`; current AOF file size was 7,357,497 bytes; Redis reported five keys. Read-only counts for the six known BullMQ queues (`downloads`, `model-downloads`, `service-updates`, `system`, `file-embeddings`, `benchmarks`) showed no nonempty wait/active/delayed/failed/completed/paused/waiting-children/prioritized structures. This is a point-in-time job check, not a snapshot. Redis AOF can contain authoritative queue metadata and remains outside the backup; do not label Redis transient or recovered. A quiesced, versioned AOF/RDB restore adapter and job-reference reconciliation remain required before complete production backup.
- **Copyparty:** production config was inspected without printing its `storagePath`; SHA-256 `3042952a00e4d1be8eee443b529ae55b29d1aef410ff54ba095a9aafd37fca3c`, `enabled=true`. The core drill's explicit synthetic `file-sharing.json` generic state file restored with a matching hash. The real production config was not included in a backup. For an approved production capture, select this exact file explicitly as `--state-file file-sharing-config=...`; verify the storage registry and shares reconnect to the same authorized locations. Copyparty remains partial in the adapter registry until that path is covered.
- **Qdrant:** not present/applicable on this native Android installation. No engine was installed for the drill.
- **Content:** channel assets, books, models, maps, ZIMs, ROMs and other user content remained external and were not copied, moved or modified. The synthetic Kolibri channel metadata test did not require content assets.

## Storage and cleanup

| Measurement | Before core drill | After core drill | Final before temporary cleanup |
| --- | ---: | ---: | ---: |
| Moto internal shared storage available | 14,579,089,408 B (13.58 GiB) | 14,578,118,656 B (13.58 GiB) | 14,570,754,048 B (13.57 GiB) |
| Moto microSD available | 55,073,701,888 B (51.29 GiB) | 55,073,177,600 B (51.29 GiB) | 55,073,177,600 B (51.29 GiB) |
| Mac root available | About 15 GiB at task start | No build or large download | 11.74 GiB (12,315,420 KiB) at final local check |

Moto shared storage and Mac space are below the 20 GiB monitoring threshold; Moto remains above the 10 GiB large-operation floor. Kolibri reused its existing installed code; no content or package downloads occurred. The core bundle peak estimate was under 1 MiB; Kolibri's native dump was about 116 KiB and isolated DB homes about 1.8 MiB each. The measured Moto shared-storage free-space reduction from the pre-drill reading to the final check was about 7.95 MiB; test fixtures explain some, but not necessarily all, of the difference. Peak allocation was not continuously sampled. No build was run. The microSD reduction was about 0.5 MiB for the encrypted test bundle.

The final read-only preflight reconfirmed production health HTTP 200 and SQLite integrity `ok`. It found 22 task-created fixture directories with no process references: 11,821 KiB under Termux private storage and 512 KiB in the microSD test-bundle directory. They are limited to five synthetic source fixtures, two temporary scratch directories, the copied recovery-tool directory, two restored synthetic destinations and the Kolibri probe/restore homes listed in the captured preflight output. The verified encrypted test `.ogb` remains on microSD. Existing retained releases, the 5J.4A isolated runtime, production data/config, user files and shared Downloads reports are excluded.

Removal of those exact temporary directories was blocked by the automatic approval reviewer because the conversation did not contain explicit authorization for destructive cleanup. No cleanup was performed; all fixtures and the test bundle remain intact. Current free space is therefore the final pre-cleanup measurement above, with no cleanup recovery claimed. The exact disposable path inventory is:

```text
$HOME/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796335647-e60ebd7a (314 KiB)
$HOME/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796362906-42de8047 (314 KiB)
$HOME/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796392204-f7607ec7 (314 KiB)
$HOME/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796419559-a8793bc9 (314 KiB)
$HOME/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796447684-792a7e46 (314 KiB)
$HOME/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-scratch-1797796419559-a8793bc9 (4 KiB)
$HOME/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-scratch-1797796447684-792a7e46 (4 KiB)
$HOME/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-recovery-tool (108 KiB; node_modules is a symlink to the retained release)
$HOME/offgrid-6c2c1-restores-1797796419559-a8793bc9 (341 KiB)
$HOME/offgrid-6c2c1-restores-1797796447684-792a7e46 (448 KiB)
$HOME/offgrid-6c2c1-kolibri-probe (1,786 KiB)
$HOME/offgrid-6c2c1-kolibri-probe2 (1,798 KiB)
$HOME/offgrid-6c2c1-kolibri-probe3 (2,134 KiB)
$HOME/offgrid-6c2c1-kolibri-restore-probe (4 KiB)
$HOME/offgrid-6c2c1-kolibri-restore-probe-2 (4 KiB)
$HOME/offgrid-6c2c1-kolibri-restore-probe-3 (4 KiB)
$HOME/offgrid-6c2c1-kolibri-restore-probe-4 (4 KiB)
$HOME/offgrid-6c2c1-kolibri-restore-probe-5 (4 KiB)
$HOME/offgrid-6c2c1-kolibri-restore-probe-6 (4 KiB)
$HOME/offgrid-6c2c1-kolibri-restore-probe-7 (1,786 KiB)
$HOME/offgrid-6c2c1-kolibri-restore-probe-8 (1,818 KiB)
/storage/FF72-BBDE/Android/data/com.termux/files/offgrid-6c2c1-1797796447684-792a7e46 (512 KiB)
```

The preflight inventory has 12,333 KiB total allocation, of which 11,821 KiB is in Termux-private paths and 512 KiB is on microSD. It found no process references. The verified encrypted test `.ogb` remains on microSD. The complete captured inventory is also retained as `offgrid-6c2c1-cleanup-preflight.txt` in Android Downloads.

## Acceptance and remaining limits

- **Passed:** production and retained isolated runtime identities; application-key separation; physical encrypted OFFGRID backup/restore; synthetic DB/config/file restoration; isolated HTTP start/stop; same-version Kolibri native DB dump/restore with account, progress and channel metadata; production health and DB integrity unchanged.
- **Reused:** 6C.2B focused automated tests, 25/25.
- **Not applicable:** Qdrant in native Android Termux.
- **Still conditional:** production Redis queue backup/restore; production Copyparty config inclusion and share reconnection; `.ogb` optional-service packaging of Kolibri dump and config; backup of actual educational content/metadata together with its files; authenticated Kolibri LAN browser check. An unauthenticated direct gateway probe returned HTTP 403, consistent with the auth boundary; no credentials were used.
- **Production backup readiness:** conditional, not fully accepted. Core app-state backup/restore has physical evidence, but a production recovery set must include a consistent Redis procedure and explicitly selected Copyparty configuration. Optional-service encryption/restore activation remains a follow-up.

No production restart, restore, migration, content write or credential change occurred. The isolated recovery drill was stopped through its managed supervisor; no task-created test process, ADB forward or temporary service listener remained active at final verification. Temporary-fixture deletion was not performed, as documented above.

## 6C.2C.2 final service coverage addendum (2026-12-20)

The previous cleanup-deferred statements above describe the 6C.2C.1 checkpoint and are superseded by this approved follow-up. Owner authorization covered only the 21 private synthetic fixture directories listed in [6C.2C.2](MILESTONE_6C2C2_FINAL_SERVICE_COVERAGE.md). All 21 were revalidated and removed; the encrypted microSD bundle checksum and captured evidence remained intact. No other artifact or production state was removed.

The follow-up also inspected production Redis/Copyparty state without changing either service. It established an empty BullMQ recovery gate and an exact private Copyparty configuration component. `admin/scripts/service-state-adapters.mjs` now validates those descriptors; `admin/scripts/backup-engine.mjs` stages Copyparty config inactive. The focused backup/restore suites pass 27/27. An isolated loopback Redis test on 16401 detected and removed a synthetic pending job, then verified every managed queue state returned to zero; the fixture process stopped. Production health remained HTTP 200. Existing production OFFGRID/Kolibri recovery evidence was reused.

The immediately pre-cleanup Moto shared volume had 14,229,116 KiB available; after removal 14,241,660 KiB; final read-only check 14,232,980 KiB. The encrypted microSD volume remained at 53,782,400 KiB available. Mac free space moved from 15,268,472 KiB at milestone start to 15,197,732 KiB at closeout; the decrease was not caused by a large build or download and is unattributed. The device remains below the 20 GiB warning threshold. Task-created diagnostic script/output files and the small isolated Redis test directory remain because the cleanup authorization was limited to the exact 21 fixture directories.

Production backup readiness now has a defined Redis and Copyparty path, but no production backup was made. See the 6C.2C.2 report for the strict queue-empty stop gate, Copyparty encrypted config adapter, physical fixture results, size allowance and proposed 6C.2D procedure.
