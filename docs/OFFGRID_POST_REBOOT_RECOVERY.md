# OFFGRID Post-Reboot Recovery

**Date:** 2026-12-16

**Device:** Moto G Power (2026), Termux ARM64

**Production app release identifier:** `a92ceb4` (`~/nomad-src-5h4c-a92ceb4`)

**Production Kolibri:** 0.19.5

The deployed source directory does not contain Git metadata; `a92ceb4` is the
release identifier in its directory name and matches the previously recorded
production revision.

## Symptoms and confirmed cause

After the Android security-update reboot, the standard launcher ran from
`~/nomad-src-5h4c-a92ceb4/install/start_termux.sh`. The expected
`~/.nomad_env` file was absent, so `install/termux_core.sh` used its documented
default, `NOMAD_HOME=~/nomad`, instead of the existing production runtime at
`~/nomad-m2b`.

This created a new 4 KiB SQLite database at `~/nomad/data/nomad.db` with only
two tables and no `kv_store`. The `/api/health` route requires a successful
`kv_store` read and Redis `PING`; the Node log recorded SQLite errors for
`kv_store`, and readiness returned HTTP 503. Redis was reachable and returned
`PONG`, so Redis and the post-update native SQLite addon were not the cause.
The production database at `~/nomad-m2b/data/nomad.db` was 47,775,744 bytes,
had 29 tables including `kv_store`, and passed `PRAGMA integrity_check`.

Kolibri detection uses the same runtime root. The service adapter looked for
`~/nomad/kolibri/service.json`, which did not exist, and reported
`installed:false`. The existing installation was intact at
`~/nomad-m2b/kolibri`: its saved `service.json` points to the existing
`venv-3939321d-cc41-46b2-9d14-1db04ce22cbf` environment, whose package metadata
and CLI both identify Kolibri 0.19.5 under Termux Python 3.14.10. Its existing
SQLite database passed integrity checks. No marker was fabricated and no
Kolibri installation or database migration to beta1 was performed.

## Recovery

The missing environment file was restored with the existing production root:

```sh
cat > ~/.nomad_env <<'EOF'
NOMAD_HOME=/data/data/com.termux/files/home/nomad-m2b
EOF
chmod 600 ~/.nomad_env
```

The currently running mistaken-root processes were stopped with the managed
core script, then the existing release was started through its normal launcher:

```sh
bash ~/nomad-src-5h4c-a92ceb4/install/termux_core.sh stop
bash ~/nomad-src-5h4c-a92ceb4/install/start_termux.sh
```

`start_termux.sh` is a start-only convenience wrapper; use `termux_core.sh`
for `stop` and `status` actions. The accidental `~/nomad` directory and its
small database were left untouched. No application source, dependencies,
credentials, storage assignments, user data, or system packages were changed.

## Verification results

| Check | Result |
| --- | --- |
| Managed core startup | Redis, Node web server, and download worker started; one process for each. |
| Health/readiness | `/api/health` returned HTTP 200 with `{"status":"ok"}`. |
| Kolibri detection | `installed:true`, `version:0.19.5`, `running:true`, `healthy:true`; saved removable-volume assignment remained `removable-FF72-BBDE`. |
| Kolibri runtime | Existing environment imported as Kolibri 0.19.5; the existing learner database passed integrity checks. |
| OFFGRID database | Existing production database passed integrity checks; its `kv_store` table remained populated. |
| Storage | Internal shared storage, Termux’s removable-volume root, and the assigned `OFFGRID-Education` directory were accessible. The expected `/ROMS` child was not present in that app-specific SD root during this check; no ROM files or assignments were changed. |
| LAN UI | Mac Chrome loaded the Command Center and the Education Platform after recovery. The embedded Kolibri sign-in page rendered through the configured gateway on port 39251. |
| Listener isolation | Redis remained bound to `127.0.0.1:6379`; Kolibri’s backend used `KOLIBRI_LISTEN_ADDRESS=127.0.0.2`. A request to backend port 39253 on the LAN address failed, while the gateway on 39251 responded and served the embedded page through the configured OFFGRID gateway. |
| Duplicate processes | Exactly one Redis, Node server, download worker, and Kolibri process remained after the final restart. |
| Network settings | Wi-Fi and mobile data were disabled for the controlled restart and restored afterward; Wi-Fi and mobile-data settings were `1`, airplane mode was `0`. |

For the offline restart check, both radios were disabled, then the managed core
was stopped and started. Local health returned HTTP 200, Kolibri 0.19.5
reached `healthy:true`, and all four managed services had one process each,
without package installation or internet access. With Wi-Fi disabled, the
Kolibri gateway bound only to loopback because no LAN interface was available.
After radios were restored, the Command Center was reachable over LAN but the
Kolibri gateway did not dynamically bind to the restored interface. A normal
managed restart with Wi-Fi back up restored the LAN gateway; Mac Chrome then
rendered the embedded Kolibri sign-in page. This is a lifecycle limitation to
address separately if Kolibri must become LAN-accessible immediately when
network connectivity returns after an offline start. Authentication settings
were not changed; this recovery did not repeat the separate authentication or
CSRF acceptance checks outstanding from 5H.4G.1.

## Remaining status

Production is running from `~/nomad-m2b` with app release identifier
`a92ceb4` and Kolibri 0.19.5. The saved `~/.nomad_env` now makes that root
persistent across future Termux launches. The 0.20.0-beta1 artifact has not
been installed, no production migration has occurred, and Milestone 5H.4H
remains paused pending user review. The learner sign-in page was verified; no
account was used and no lesson was opened. The configured SD `/ROMS` child
path was not found in the inspected Termux app-specific volume and may merit a
separate storage check if Retro Gaming reports a problem.
