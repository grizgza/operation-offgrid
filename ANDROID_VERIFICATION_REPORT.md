# Milestone 2B Android verification

December 8, 2026. Physical runtime was observed at `e79fd43` on `modernize-termux`. Earlier checkpoints follow in order.

## Device and source transfer

| Check | Observation |
| --- | --- |
| Phone | Motorola Moto G Power (2026), Android 16, API 36 |
| Architecture | Android ABI `arm64-v8a`, kernel architecture `aarch64` |
| Memory | 7,842,348 KiB total and 3,511,132 KiB available at discovery |
| Storage | Android reported approximately 82 GiB available on the shared data volume. Termux-private free space still needs measurement inside the app. |
| ADB | Authorized USB device. The ADB shell could not enter the Termux app environment at discovery. |
| Source | Git archive of `f34b803` copied to `Download/nomad-termux-m2b-f34b803.tar.gz`; the Mac and phone produced the same SHA-256. The archive was generated from the committed tree. |
| Termux | Installed and opened F-Droid stable 0.118.3 (version code 1002) through ADB. Android denied `run-as` because the release is non-debuggable. Package candidates and toolchain versions need confirmation inside the app. |

Archive SHA-256: `db70d0a9dce5de5231a807e92946431e6212c97e7e7f8ba194ce95354259f5c5`.

## Initial checklist

- Clean Termux installation, native toolchain and production build. SQLite's better-sqlite3 addon is required. SWC and the matching esbuild, Rollup and CSS tooling belong to the build. Sharp and Node libzim are optional runtime features and should be probed independently.
- SQLite migration, seed, integrity and persistence. Node-gyp failures need the compiler output and installed Node header path before changing the lockfile. Redis and production HTTP startup must also pass.
- Administrator enrollment, login, dashboard rendering, local assets, API authorization and unavailable-service status.
- Offline startup and restart, loopback-only default, explicit LAN access after enrollment, and restoration of loopback. Keep USB ADB attached throughout; plan any connectivity changes separately.
- Source tree and application state sizes, elapsed startup to HTTP readiness, idle CPU and RSS per owned process, Redis used memory, and process count. The discovery memory and storage samples are device capacity observations.

The [device procedure](ANDROID_TESTING.md) and [core installation guide](CORE_INSTALLATION.md) are the current runbooks. The compiler correction described below still needs a fresh on-device run. Milestone 2B remains open.


## Physical compiler failure and correction

The tester confirmed that a Termux package refresh and full upgrade resolved the system-library errors and Node.js 24.23.0 started. The original production build then failed loading the SWC 1.16.30 Android ARM64 binding. npm returned `ETARGET` for that artifact. The last matching stable Android pair in npm is 1.3.11.

The installed AdonisJS base tsconfig enabled `ts-node.swc`. This caused the ts-node-maintained ESM loader to load SWC when entering Ace, before the Assembler production compiler could run. Assembler 7.8.2 uses TypeScript and lists SWC only as its own development dependency. The project now explicitly disables SWC in its ts-node config and uses TypeScript transpile-only for the ESM loader. The production compiler and separate typecheck retain full TypeScript validation. Decorator and metadata flags remain inherited from AdonisJS, and the preflight verifies the actual emitted constructor metadata for an `@inject()` class. The matching `@swc/wasm@1.16.30` is published and supported by the loader's SWC adapter. The existing TypeScript dependency covers both required stages without an additional compiler.

A clean macOS npm 12 install passed the compiler metadata preflight, typecheck, production build, four Japa tests and four production tests. The installer now performs a full Termux package upgrade and explicitly checks the Node headers and SQLite addon. The fixed physical build, optional native probes and runtime acceptance remain pending. [Assembler compiler design](https://github.com/adonisjs/assembler#bundler)

## Native build passed; credential publication failed

The physical ARM64 Android run of `8738e9e` completed Vite and TypeScript production builds. During application initialization, the test device could create a temporary credential in the app-private Termux home but returned `EACCES` on the subsequent hard link. Both application-key generation and administrator enrollment used this operation. The denied syscall is confirmed from the on-device stack. A matching SELinux audit entry was unavailable through ADB, so the specific filesystem or policy rule behind the denial remains unconfirmed.

The correction uses the already-required SQLite driver to reserve the credential writer across processes. Under the reservation it verifies that the final path is absent, exclusively opens a same-directory staging file with mode `0600`, syncs and closes it, and publishes it with an atomic rename. The database used for that reservation contains no credential material. The operating system releases the reservation when a writer exits. A later writer can discard an unpublished staging file and retry. Existing final files retain their original contents and permissions.

The filesystem review found no remaining hard-link operations in application or installer source. Download publication and Kiwix library updates use same-directory rename, and native storage metrics use `statfs`. These are candidates for on-device verification, along with SQLite locking and the installer's reads from `/proc/<pid>/stat` for its own processes. Docker socket operations stay in the legacy backend. Keep the credential directory and the main SQLite database on Termux-private storage rather than shared Android storage.

The physical production **build gate passed**. Migration, enrollment, HTTP startup, offline and LAN checks, restart, persistence and resource measurements still require the credential-fixed on-device run.

On macOS, the TypeScript metadata preflight, typecheck and production build passed. All four Japa tests and six production tests passed. The new production regressions deny hard links with `EACCES`, race independent credential writers, check file modes and unchanged credentials, and interrupt a writer before publication to prove the next attempt can recover.


## Optional access controls

Fresh installs now open the Command Center directly on loopback. Administrator enrollment is optional. Prior credentials continue to require sign-in. Settings can persist authentication, password changes and LAN access independently. Passwordless LAN access requires explicit confirmation. The macOS suite passed eleven tests including credential crash recovery, localhost defaults, state persistence, session invalidation and confirmed passwordless LAN access. The native device must still verify the updated settings and full runtime lifecycle.

## Final physical runtime result for e79fd43

**Milestone 2B passed on the Motorola Moto G Power (2026)** with Android 16 API 36, ARM64, and native Termux 0.118.3. The production source was built on the phone. The operator verified that the Android browser rendered the Command Center. The stable Termux main mirror supplied Node.js 24.23.0, npm 12.2.3, Redis 8.12.1, Clang 21.1.8-3, libc++ 30 and OpenSSL 3.6.5. The better-sqlite3 addon opened the physical database and reported SQLite 3.54.1.

| Check | Physical result |
| --- | --- |
| HTTP and dashboard | The browser rendered the dashboard. USB and on-device requests returned HTTP 200 and `{"status":"ok"}`. |
| SQLite | `PRAGMA integrity_check` returned `ok` before and after restarts. The DB retained 26 migrations, six seeded service records, and the same service-record digest. The SQLite check used the actual profile database in read-only mode. |
| Redis | The managed server listened on loopback and returned PONG before and after restart. Core readiness also checked Redis. A temporary Redis key was written, read back and removed during the offline test. |
| Authentication disabled | Direct dashboard and anonymous services API access passed. `/login` redirected to the dashboard. A forged settings write without a CSRF token was rejected. |
| Optional authentication | A temporary password enabled sign-in. Anonymous API requests and an incorrect password were rejected, and a correct sign-in restored access. The same sign-in workflow passed again with no active Android network. The tests removed their temporary passwords and returned to the original access mode. |
| Graceful shutdown and restart | The managed worker, server and Redis stopped successfully. HTTP and Redis probes failed while stopped, then passed after restart. Three starts took 5.843, 7.124 and 9.046 seconds through readiness. |
| Offline | Wi-Fi and mobile data were disabled while USB ADB stayed connected. Android reported no active default network. The core restarted, SQLite integrity and Redis PING passed, and a fresh dashboard request and its 18 local assets returned HTTP 200. |
| LAN | The Mac's direct Wi-Fi request failed with loopback binding. Unconfirmed passwordless LAN was rejected. After explicit confirmation and restart, direct Wi-Fi health and anonymous API requests returned HTTP 200. Turning LAN off and restarting returned the listener to loopback. Wi-Fi then refused direct requests again. |
| Assets and unsupported services | All 17 online dashboard assets and all 18 referenced during the offline run loaded from the device. The Apps page labeled the five visible optional services as unsupported in native mode. |
| Configuration | The app-key digest matched the baseline through every restart. LAN opt-in remained active across its restart, then the saved loopback setting remained in effect across subsequent restarts. The original authentication-disabled policy and both radio settings were restored. |

The TypeScript decorator metadata preflight passed inside Termux. Optional Sharp could not load for Android ARM64 and the Node libzim wrapper could not locate a native binding. The core remained healthy.

### Resource baseline

| Measurement | Observed |
| --- | --- |
| Managed processes | Three. Redis, HTTP Node process, and download worker. |
| CPU | Each showed 0.0% in the second 2-second idle `top` sample. This is a short baseline rather than a sustained load measurement. |
| Idle resident memory | `top` showed about 5 MiB Redis, 51 MiB web, and 28 MiB worker. Direct `/proc` readings varied with time after restart and included shared pages. |
| Redis internal memory | 1,521,546 bytes used and 5,083,136 bytes RSS at baseline. The offline post-restart sample reported 1,007,667 bytes used and 12,578,816 bytes RSS. |
| Installed footprint | Checkout including build 22,381 KiB, reused Android node_modules 734,900 KiB, and verification runtime profile 22,186 KiB after the offline restart. `du -sk` measured allocated space separately for each directory. |
| Device capacity | About 77 GiB free during verification, with 7,842,348 KiB physical RAM reported by Android. |

A transient USB transport loss was resolved by restarting the Mac ADB daemon. The remaining verification ran over the authorized USB connection and required no application changes. The macOS compiler preflight, typecheck, production build and all 11 regression tests passed against an archive of `e79fd43`.

### Milestone 3 handoff

Start with the native service adapter and a small offline Kiwix fixture. Then verify local PMTiles, fonts and glyphs, HTTP range handling, and archive safety. Add other services independently and measure incremental process, memory and storage use against this baseline. Keep authentication and LAN settings intact. Implementation requires approval. [Plan](MODERNIZATION_PLAN.md)

## Milestone 3B physical Android verification

December 8, 2026. The Motorola Moto G Power (2026), Android 16 API 36 and ARM64, built and ran `e0d9b37` with the LAN fix in `3ef0191` and PMTiles schema detection in `ac84308`. Termux used Node 24.23.0, npm 12.2.3, Redis 8.12.1 and the existing Android-built dependencies.

The Mac exported the committed source and verified the same SHA-256 on the phone. All four package manifests and lockfiles matched the previous checkout. The lightweight update linked the existing dependency tree, stopped the managed core, ran the compiler preflight and Vite/TypeScript production build, and started the core against the existing `~/nomad-m2b` profile. The running process already pointed `NOMAD_ENV_FILE` at `~/nomad-m2b/verification.env`, which was absent. The update retained that path and left the file absent. Startup after the build took 11.605 seconds. The later restarts took 10.396–10.486 seconds.

Archive SHA-256 `c21ca712c26c16ec4a236d97e8d1414f9ea287815cbdab367f5e197660a086f7`.

| Check | Physical result |
| --- | --- |
| Startup and HTTP health | The web server, Redis and download worker reached readiness. The USB-forwarded `/api/health` returned HTTP 200 and `{"status":"ok"}`. |
| Protomaps v4 Florence | Android Chrome rendered roads, buildings, the Arno and Mugnone, parks, geographic labels and POIs with icons. Examples included Firenze Santa Maria Novella, Ponte Vecchio and Boboli Gardens. |
| Legacy Florence | Android Chrome rendered the legacy roads, buildings, Arno, parks and geographic labels from `firenze.pmtiles`. |
| Automatic style and viewport | The default archive selected the v4 style. Switching to the legacy archive and back changed the style and tile source. Both opened inside the Florence bounds near 11.25434° E, 43.76722° N. The zoom control and panning worked. The legacy archive stopped at zoom 15 and the v4 archive at zoom 14. |
| Local rendering and radios | With Wi-Fi and mobile data disabled and no active default network, both maps rendered with browser caching disabled. Chrome recorded 23 HTTP 206 PMTiles requests and HTTP 200 responses for the fonts, sprite JSON and image. The MapLibre worker used the local production URL and returned HTTP 200. The browser requested no external map resources. Both radios were restored to enabled. |
| Map, asset and Kiwix persistence | SHA-256 inventories matched after the deployment and restarts across 1,073 map and base asset files and one ZIM. The existing Kiwix reader returned its Wikipedia 100 catalog, search results and the Thierry Henry article offline. Kiwix 3.8.2 remained on `127.0.0.1:8081`. |
| SQLite integrity | The active database returned `ok` from read-only `PRAGMA integrity_check` before and after deployment and restarts. SQLite 3.54.1 reported 26 migrations and six service records. The app key matched byte-for-byte. |
| Passwordless Wi-Fi | Settings rejected LAN opt-in without confirmation. After confirmation and restart, the phone listened on `0.0.0.0:8080`. Direct Mac requests returned HTTP 200 for health and the anonymous services API and HTTP 206 for a PMTiles byte range. Mac Chrome rendered the v4 archive directly over Wi-Fi with local fonts, sprites and worker. |
| Authenticated Wi-Fi | A temporary administrator password enabled authentication through Command Center. After restart, the socket remained on `0.0.0.0:8080`. The anonymous services API and an incorrect login returned HTTP 401. A valid sign-in received HTTP 200 for the services API and HTTP 206 for a map range. |
| Localhost-only verification | Saving LAN off blocked the Mac's direct API request with HTTP 403 while the socket was still on all interfaces. After restart, `ss` showed `127.0.0.1:8080`, `activeLan` was false, and the Mac connection was refused. |
| Final access policy | The temporary password was removed and the original administrator settings were restored after the test. The updated build honored the original saved LAN opt-in, even though the prior build had listened on localhost. After the operator approved 3B and explicitly authorized disabling LAN, the preference was saved as disabled and the core restarted. `ss` showed `127.0.0.1:8080`, the Mac's direct Wi-Fi connection was refused, and local unauthenticated access returned HTTP 200. |

The two physical screenshots were captured with the radio indicators and the Android Chrome offline banner visible. They show the legacy and v4 Florence maps after zooming and panning.

### Resource measurements

| Measurement | Observed |
| --- | --- |
| Short idle CPU sample | In the second two-second `top` sample, Redis used 0.5%. The web server, download worker and Kiwix reader each showed 0.0%. |
| Resident memory | Redis 12,908 KiB, web 138,348 KiB, worker 135,056 KiB and Kiwix 8,404 KiB from `VmRSS`. Redis reported 1,421,856 bytes used internally and 13,217,792 bytes RSS. |
| Allocated storage | Source checkout including the production build 23,663 KiB, reused dependency tree 734,900 KiB, profile 87,002 KiB. Maps used 44,689 KiB of the profile, including 22,908 KiB of PMTiles archives. |
| Device capacity | 7,842,348 KiB physical RAM and 80,191,992 KiB free filesystem blocks at measurement. |

The Milestone 3B physical run required no application source fixes. Milestone 3C and browser restart controls were deployed in the source archive for `7f9b032`, with Android dependencies reused.

## Milestone 3C CyberChef Android verification

Verified December 8, 2026 on the USB-connected Moto G Power (2026), Android 16, ARM64, running the deployed `7f9b032` source and the existing Termux profile. The app continued to use `NOMAD_HOME=/data/data/com.termux/files/home/nomad-m2b` and the pre-existing absent `NOMAD_ENV_FILE=.../nomad-m2b/verification.env`; neither path was changed.

| Check | Result |
| --- | --- |
| Official download and integrity | CyberChef 11.7.0 downloaded from the official GitHub release; SHA-256 matched the pinned `8860c4ee…b3a7acd`. |
| Offline ZIP import | With Wi-Fi and mobile data disabled and Android reporting no default network, imported the same verified ZIP from Downloads. The static app opened locally in Android Chrome. |
| Version and failed update recovery | Command Center reported installed version 11.7.0 before and after importing an invalid ZIP. The invalid archive was rejected with a SHA-256 mismatch and the existing installation stayed available. |
| Offline operations | Android Chrome executed Base64 encode/decode, URL encode/decode, hexadecimal encode/decode, SHA-256 (`Hello world` → `64ec88ca00b268e5ba1a35678a1b5316d212f4f366b2477232534a8aeca37f3c`), JSON formatting, and a Gzip→Gunzip round-trip. A two-operation `To Hex`→`To Base64` recipe executed in the editor. |
| Persistence | Initiated a browser-based N.O.M.A.D. restart from Android Chrome. After reconnection, Settings → CyberChef still reported version 11.7.0. |
| LAN and access policy | Restored Wi-Fi and mobile data. The Mac Chrome session opened Command Center and the CyberChef manager at `192.168.50.54:8080`; the manager showed version 11.7.0. The final saved access configuration remained LAN enabled and authentication disabled, as explicitly authorized for this test device. |
| Local server model | CyberChef opened at the Command Center's `/cyberchef/` path, served by the existing web application. It required no additional persistent server process. |
| Radio restoration | Wi-Fi was enabled, WLAN address returned to `192.168.50.54/24`, mobile data setting was `1`, and airplane mode was `0`. |

The earlier deployment verification records the preserved database integrity, Kiwix content, PMTiles archives and base assets. Automated coverage for install validation, local serving and access policies is recorded in the production test suite. This CyberChef run required no source fix.

## Browser restart controls: final physical verification

Completed December 8, 2026 on the same USB-connected Moto G Power (2026), Android 16, ARM64. Five consecutive browser-initiated restarts were completed across Android Chrome, Mac Chrome, and an offline Android session. The phone remained on the existing `nomad-m2b` runtime profile; no runtime paths, profile data, app credentials, ZIM, map archives, or base assets were replaced.

| # | Browser and scenario | Observed result |
| --- | --- | --- |
| 1 | Android Chrome — Save & Restart with LAN disabled | The pending/restart-required state was shown before applying settings. After confirmation, the browser reconnected to `/home`; the active socket was `127.0.0.1:8080`, LAN was off, and a direct Mac connection was refused. The health endpoint returned on the new instance about 7 seconds after polling began (polling began roughly 2 seconds after confirmation). |
| 2 | Android Chrome — Save & Restart with LAN enabled | Explicit passwordless LAN confirmation was checked. Restart returned the browser to `/home`; health returned on the new instance about 5 seconds after polling began. The active socket returned to `0.0.0.0:8080`. |
| 3 | Mac Chrome — Restart N.O.M.A.D. | The full-screen restart state appeared. Mac Chrome automatically recovered to the Command Center `/home` page after about 16 seconds. |
| 4 | Android Chrome — Restart N.O.M.A.D. | Health returned on a new instance about 5.4 seconds after polling began; Android Chrome automatically reloaded the Command Center. |
| 5 | Android Chrome — Restart N.O.M.A.D. with Wi-Fi/mobile data off | Android reported no active default network. The local restart completed and Chrome returned to `/home`; health returned about 1 second after polling began. Wi-Fi and mobile data were then restored. |

Poll timings are from the first observed successful health response and are not exact start-to-ready measurements. Each restart produced one new server instance; no duplicate or orphaned restart helper remained. The final process inventory contained one Redis server, one web Node process, one worker Node process, and one Kiwix reader. No extra Node, Redis, Kiwix, or restart-helper process was present. The restart service uses an exclusive request reservation to reject overlapping requests.

The final remote Mac Chrome session loaded the phone's Command Center over Wi-Fi. Settings → Access and Settings → System both showed the actual active listener `http://0.0.0.0:8080`, LAN enabled, authentication disabled, and no pending restart. The LAN-enabling Save & Restart was submitted with the explicit passwordless access confirmation checked. The phone's airplane mode was `0`, mobile data was enabled, and WLAN address was `192.168.50.54/24`.

After the five restarts, a read-only integrity check through the Android Termux Node/better-sqlite3 runtime opened `/data/data/com.termux/files/home/nomad-m2b/data/nomad.db` and returned `integrity: "ok"`. The final health endpoint returned `{"status":"ok"}`. Kiwix remained running as a single process on port 8081 and reported the existing Wikipedia 100 ZIM. The map catalog retained the Florence v4 archive (`protomaps-v4`, max zoom 14) and legacy N.O.M.A.D. archives (`nomad-legacy`, max zoom 15). Earlier physical checks in this report verified both renderings, PMTiles byte ranges, local fonts/sprites/workers, and offline behavior. CyberChef 11.7.0 remained installed and served locally after restart; its official download, offline ZIP import, offline operations, multi-step recipe, and failed-update recovery are recorded above. The app continued to use the existing profile and did not create a separate CyberChef server.

### Automated verification after the physical run

On macOS with Homebrew Redis 8.12.2 available, the latest working tree passed the production build, TypeScript typecheck, all four Japa unit tests, and all 13 production integration tests (17 automated tests total). The production tests covered credentials, SQLite migration/seeding, LAN binding, active-listener reporting, CyberChef install and local assets, authenticated map ranges and schema metadata, workers, shutdown/restart, and access settings. The first sandboxed attempts to run the listener-based suites were blocked with `EPERM`; rerunning those same commands with local loopback access passed. No application source fix was required. Milestone 3C and browser restart controls are complete. Milestone 4 has not started.
