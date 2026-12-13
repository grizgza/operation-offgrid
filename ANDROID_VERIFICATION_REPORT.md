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

On macOS with Homebrew Redis 8.12.2 available, the previous working tree passed the production build, TypeScript typecheck, all four Japa unit tests, and all 13 production integration tests (17 automated tests total). The production tests covered credentials, SQLite migration/seeding, LAN binding, active-listener reporting, CyberChef install and local assets, authenticated map ranges and schema metadata, workers, shutdown/restart, and access settings. The first sandboxed attempts to run the listener-based suites were blocked with `EPERM`; rerunning those same commands with local loopback access passed. Milestone 3C and browser restart controls were complete at that checkpoint. Milestone 4B verification follows below.

## Milestone 4B native inference: physical Android verification

Completed December 8, 2026 on the authorized Moto G Power (2026), Android 16, ARM64, using the existing `nomad-m2b` profile and Termux packages. The deployment reused installed Node modules because package manifests and lockfiles matched; no package upgrade or dependency installation was performed. The production build and typecheck passed on-device. No runtime-profile replacement, database reset, credential change, or content deletion was performed. The authorized LAN-enabled, authentication-disabled configuration remains in place; Wi-Fi and mobile data were restored after offline checks.

| Check | Physical result |
| --- | --- |
| Runtime and model | llama.cpp 1.1.1 detected. Runtime health and model metadata reported ARM64 and `127.0.0.1:11434`. The command line used CPU inference, two threads, 512 context, one parallel slot and no context shifting. Qwen2.5-1.5B-Instruct Q4_K_M was 1,117,320,736 bytes; Nomic Embed Text v1.5 Q4_K_M was 84,106,624 bytes. |
| Chat and persistence | Existing N.O.M.A.D. chat UI and `/api/ollama/chat` contract passed non-stream and SSE requests. A conversation persisted and was deleted after the check to restore the original zero-session baseline. |
| Cancellation, embeddings, context | An aborted generation returned `AbortError`; a subsequent request succeeded. Nomic returned a 768-dimensional embedding. Oversized input returned HTTP 413 and explicitly stated no message was truncated. |
| Serialization and idle unload | Three simultaneous requests all completed serially. The configured idle unload stopped the runtime process; available memory returned close to the pre-load reading. No inference child or lease remained after unload/restart. |
| Crash recovery | The production integration test deliberately SIGKILLed its mock llama-server and verified that the next chat request launched a replacement and succeeded. I did not force-kill the live production model on the phone: `run-as com.termux` reports that the installed Termux package is not debuggable, and the live server's private environment-file path was not available in the interactive shell. |
| Offline | With Wi-Fi and mobile data off, Android Chrome loaded the Command Center and completed native inference from local model files. Local Protomaps v4 and legacy maps and CyberChef 11.7.0 also loaded offline. |
| LAN and restart | After radio restoration, Mac Chrome reached the Command Center over Wi-Fi. The actual listener was `0.0.0.0:8080`, LAN was enabled, and authentication was disabled. Inference remained loopback-only. During a browser restart with an active inference stream, the stream received `server is shutting down`, Android Chrome reconnected to `/home`, and Mac health returned HTTP 200. No inference process or orphan restart helper remained. |
| Existing services and content | Kiwix and the Wikipedia 100 ZIM remained available. Protomaps v4 (max zoom 14) and legacy N.O.M.A.D. (max zoom 15) archive metadata, styles and HTTP range requests passed; CyberChef served locally. All 1,209 installed-content hashes matched the pre-test snapshot. Read-only SQLite `PRAGMA integrity_check` returned `ok`; session and message counts returned to zero. |
| Resource measurements | During inference, llama-server RSS was approximately 1.3–1.5 GiB and CPU use approximately 103–125% (about two cores). CPU temperature was approximately 45–49°C and Android thermal status remained `0` (normal). `MemAvailable` was 3,436,876 KiB after unload versus 3,443,404 KiB before load. |

The model hashes were Qwen `6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e` and Nomic `d4e388894e09cf3816e8b0896d81d265b55e7a9fff9ab03fe8bf4ef5e11295ac`. The tested settings matched the 4A recommendation: 512-token context, two threads and CPU-only inference. The direct-device benchmark remains the comparable throughput result for Qwen 1.5B: 7.5 generated tokens/s, 2.76-second first token and 12.53 prompt tokens/s. Integrated API timings varied by cold/warm state and request; these checks were not a sustained thermal benchmark.

The first physical restart-with-stream attempt exposed a lifecycle race: graceful HTTP shutdown waited for the active inference stream and Termux's bounded stop timed out. The supervisor now interrupts its managed llama-server child on SIGTERM/SIGINT and rejects new model work once shutdown begins. A production regression test holds a fixture SSE request open during web shutdown and asserts that the inference PID exits. The corrected production build was redeployed and the active-stream restart passed. This lifecycle fix did not change the runtime profile or persisted data.

### Milestone 4B automated verification

Using the Android Node 24.23.0 runtime and an isolated test profile, the production build and `npm run typecheck` passed. `npm test` passed all 4 unit tests and `npm run test:production` passed all 13 production integration tests, including active-stream shutdown. Mac Node 26 is outside the project's Node 24 engine requirement; the complete final suite therefore ran on Android Node 24. No Milestone 4C implementation was started.

## Milestone 4C native model management: physical Android verification (December 9, 2026)

Commit `c147ae8` was deployed to the connected Moto G Power (2026) using the existing Termux dependency tree and lightweight update procedure. The update reused the `nomad-m2b` runtime profile and existing `$NOMAD_HOME` and did not reset `NOMAD_ENV_FILE`, credentials, database, base assets, Kiwix data, maps, or models. The deployment log recorded a successful Android production build and typecheck, SQLite integrity `ok` with 13 tables, unchanged database digest, and matching pre/post hashes for installed model files and non-database application content.

### Physical checks that passed

| Check | Physical result |
| --- | --- |
| Models page and configuration | Android Chrome rendered the existing Models settings interface. The selected chat model was Qwen2.5-1.5B-Instruct Q4_K_M, embedding model was Nomic Embed Text v1.5 Q4_K_M, context was 512, threads were 2, idle unload was 300 seconds, and memory reserve was 512 MiB. Storage and free-memory estimates appeared in the page. |
| Catalog and rediscovery | The live native-model API reported the four catalog entries with pinned revisions, licenses, sizes, hardware guidance and checksums. Qwen 0.5B (491,400,032 bytes), Qwen 1.5B (1,117,320,736 bytes) and Nomic (84,106,624 bytes) were rediscovered as installed, structurally valid GGUF files. The runtime was unloaded after the checks. |
| Qwen 3B integrity metadata | Catalog revision `7dabda4d13d513e3e842b20f0d435c732f172cbe` reports SHA-256 `626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d`, matching the authoritative pinned Hugging Face `x-linked-etag` recorded during catalog verification. It was not downloaded to the phone: its 3.45 GiB estimated memory exceeded the contemporaneous ~3.3 GiB available-memory report, and the model was not required for this handset. Thus the 3B payload was not independently hashed on this device. |
| Catalog download and recovery | Qwen 0.5B download was canceled partway through in the browser, then resumed and completed. The installed file size was 491,400,032 bytes and its SHA-256 matched the catalog: `74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db`. |
| Real model inference | Qwen 0.5B non-streaming and SSE inference passed; a fresh offline request returned `OFFLINE_OK` with HTTP 200 in 6.70 seconds while Android reported no active default network. Qwen 1.5B returned a successful real-model response through the existing API. Nomic returned a 768-dimensional embedding. Prior integrated measurements recorded 31.53 seconds for the tested 1.5B request; these are request timings, not a sustained thermal benchmark. |
| Offline state | Wi-Fi and mobile data were disabled; Android reported `Active default network: none`. The Command Center health endpoint and Qwen 0.5B inference still succeeded over USB-forwarded localhost. Wi-Fi and mobile data were subsequently enabled; after Android reconnected, the Mac reached the phone's LAN health endpoint with HTTP 200. |
| Listener and process cleanup | Runtime status reported `127.0.0.1:11434`; after inference it reported `running:false` and no model loaded. No `llama-server` remained after unload. The Command Center remained healthy. |
| Restart and preservation | The prior five browser-initiated restart sequence remains recorded in the browser restart section above. This follow-up also completed one browser-initiated restart with the disposable imported model installed; Chrome reconnected and the model remained installed. The current default selections remain 1.5B and Nomic, with 512 context and two threads. |
| Automated suite | On macOS, `npm run build`, `npm run typecheck`, `npm test` (9/9) and `npm run test:production` (13/13) passed. The build retains the existing non-fatal large-chunk warning. The on-device production build/typecheck passed during deployment. |

### Follow-up physical checks completed

On December 9, the user selected `/private/tmp/qwen2.5-0.5b-browser-upload-test.gguf` in Mac Chrome's normal file picker and completed the browser upload. This was a 491,400,032-byte Qwen2.5-0.5B GGUF copy, not a minimal fixture. The already completed Android Chrome checks (invalid GGUF rejection, valid GGUF import, and removal) remain part of the physical result.

| Check | Fresh result |
| --- | --- |
| Large browser upload and memory | A 300-sample, 1 Hz Android memory capture covered the upload and adjacent verification work. `MemAvailable` stayed between 3,081.6 and 3,344.6 MiB. Node RSS peaked at 224.5 MiB (about 67 MiB over the ~158 MiB baseline); because the capture also included subsequent model inference, this is a session-window peak, not an isolated upload-only peak. The upload caused no observed memory pressure or failure. |
| Imported-model inference | The uploaded disposable file appeared in the installed-model listing, was selected in the original chat interface, and returned a real response: “Yes, the browser-imported disposable model is responding.” |
| Active unload and confirmed removal | During a longer request, Models settings reported the native runtime `healthy` on `127.0.0.1:11434`. The browser's confirmed Delete flow removed the active disposable model. The row disappeared; the final inventory has only the retained Qwen 0.5B, Qwen 1.5B, and Nomic files, and runtime status is `running:false`, `model:null`, host `127.0.0.1`. A second click on the stale confirmation produced a 409 toast after the successful deletion; no model remained. |
| Restart persistence | One browser-initiated restart was started and confirmed from Mac Chrome. The restart page appeared; an immediate navigation during startup briefly received `ERR_CONNECTION_REFUSED`, then Chrome automatically reconnected to the app. The imported disposable model remained installed after restart, and settings still showed Qwen 1.5B as chat default, Nomic as embedding default, 512 context, and two threads. The existing five-restart suite/checkpoint remains documented in the browser-restart section above; this follow-up did not repeat five cycles. |
| Kiwix | Fresh `/api/zim/list` response after restart listed the existing `wikipedia_en_100_mini_2026-01.zim`. Kiwix remained a single managed process bound to `127.0.0.1:8081`. |
| Maps | On the phone, `/maps` rendered `current-florence.pmtiles` (Protomaps v4) with Florence roads, water, park areas, and labels. Selecting `firenze.pmtiles` rendered the legacy N.O.M.A.D. style. Fresh style requests returned local PMTiles-backed styles for both archives; `Range: bytes=0-0` returned HTTP 206 for each archive. |
| CyberChef offline | With Wi-Fi and mobile data disabled (`Active default network: none`), Android Chrome loaded the locally hosted CyberChef 11.7.0 interface from `127.0.0.1:8080`. The local `To Base64` operation transformed `offline test` to `b2ZmbGluZSB0ZXN0`. Both radios were restored afterward. |
| SQLite and installed content | The read-only postflight against the existing `nomad-m2b/data/nomad.db` returned `PRAGMA integrity_check = ok` and 13 tables. The retained Qwen 0.5B, Qwen 1.5B, Nomic, Protomaps v4, legacy PMTiles and Wikipedia ZIM hashes matched the saved deployment/postflight values. CyberChef installation metadata and assets were present. One verification chat exchange was added through the existing chat workflow. |
| Process cleanup and access | After removal and unload, `ps` showed the existing two Node processes, one Redis, and one Kiwix process; no `llama-server` remained. The inference API reports loopback-only. The Command Center listener remained `0.0.0.0:8080`; health returned HTTP 200 over LAN. Final phone radio settings are Wi-Fi on and mobile data on. |
| Qwen 3B checksum | The pinned Hugging Face revision `7dabda4d13d513e3e842b20f0d435c732f172cbe` returned authoritative `x-linked-etag` SHA-256 `626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d` for the Q4_K_M file. The 2.10 GB model was not downloaded to the phone, so this run verified the authoritative source metadata rather than rehashing a local 3B payload. |

### Automated coverage and test-count note

The current default unit run is 9 tests. The “10 unit tests” figure refers to running the optional pinned official Nomic download smoke test as well (`NOMAD_MODEL_DOWNLOAD_SMOKE=1`), which adds one network-dependent test. That opt-in smoke was run separately and passed; no test was deleted and no regression coverage was lost. The 13 production integration tests remain unchanged and passed in the recorded Milestone 4C verification run. Unit coverage includes GGUF structure, resume/progress/atomic publish, cancellation, insufficient storage, and local import/path validation/persistence; production coverage includes protected APIs, invalid import, metadata, chat/embedding selection, and active-model unload on deletion.

Milestone 4C physical verification is complete for the requested device checks. The physical insufficient-storage condition was not induced by filling the phone; the manager's deterministic insufficient-space rejection is covered by the unit suite, while the live UI's available-storage and memory estimates were verified. At the time of this checkpoint, Milestone 4D had not started; it was subsequently completed through user acceptance testing on December 9, 2026. Milestone 4G remains deferred, and its Android force-kill crash-recovery check is still outstanding.

## Milestone 5B.2 Copyparty integration: initial Android deployment snapshot (December 9, 2026)

Commits `23080bd` and `23000c1` were deployed to the Moto G Power (2026), reusing the installed Termux dependencies and Python runtime. Copyparty v1.20.29 remains installed, enabled and running on loopback behind the Command Center gateway. The device's authorized LAN-enabled, authentication-disabled configuration and normal Wi-Fi/mobile-data connectivity were restored after offline checks. No optional media packages were installed.

Mac Chrome over LAN showed the File Sharing dashboard card and Settings → Apps management controls. The upstream file UI was reachable through the N.O.M.A.D. gateway, while direct access to the Copyparty port was refused. A disposable directory was created, renamed and moved using the UI, then removed through Termux cleanup. The gateway served a 32 MiB synthetic file with HTTP 200 and a matching SHA-256; a 1 MiB range returned HTTP 206. The full transfer also completed while Wi-Fi and mobile data were disabled, through USB-forwarded localhost, with matching hash. A short process/memory sample showed Node RSS between about 150,856 and 182,744 KiB and Copyparty RSS about 61,200 KiB. Read-only SQLite integrity returned `ok`; no duplicate Copyparty process was observed.

This was an intermediate snapshot before user browser acceptance and final closeout. Its initial production-suite failures were later resolved in an isolated test environment; see the final closeout below and [Milestone 5B.2 report](MILESTONE_5B2_FILE_SHARING.md).


### Copyparty up2k upload handshake fix (December 9, 2026)

Commit `6406b37` fixed the confirmed upload retry failure. Copyparty sends its JSON up2k handshake as `text/plain;charset=UTF-8`. Adonis's default `text/*` parser consumed the body before the gateway could forward it, causing the upstream to wait and the browser to retry without an HTTP response. The raw-body parser now leaves those requests untouched; authentication, CSRF, host validation, LAN policy, streaming, and Copyparty's loopback bind are unchanged. A production regression test now executes the actual up2k handshake, hashed chunk upload, interruption/resume handshake and final integrity check.

The fix was deployed to the Moto using existing dependencies; its initial on-device verification covered real-protocol small and 5,243,023-byte interrupted/resumed transactions with matching hashes. Final user browser acceptance and radio-off protocol transfers are recorded below. See the [detailed incident and verification record](MILESTONE_5B2_FILE_SHARING.md#copyparty-up2k-upload-handshake-regression-december-9-2026).

## Milestone 5B.2 final Android closeout (December 9, 2026)

The user completed browser acceptance in Mac Chrome for small and large uploads, upload progress, download/usability and deletion. No upload acceptance cases were repeated. On-device UI checks then exercised Copyparty Stop, Start and Restart; the service returned to running and enabled-at-startup. A browser-initiated N.O.M.A.D. restart automatically reconnected to the Command Center and preserved Copyparty version, enabled state and shared root.

Save & Restart was exercised with LAN disabled. The browser displayed its disconnect warning and localhost recovery address, and a Mac connection to the phone's LAN IP was refused. Recovery through the existing USB ADB forward allowed LAN to be re-enabled with explicit passwordless-access confirmation. The Mac then reached the restored service; Access settings showed active listener `0.0.0.0:8080`, LAN enabled and authentication disabled. Wi-Fi and mobile data were restored. The running Copyparty child remained bound to `127.0.0.1:39241` with `--xvol` and only the configured `nomad-shared` volume.

The 13-test production suite was rerun on Android with Termux variables and live runtime paths unset, a unique temporary test directory, serial test execution, dynamically assigned distinct web/Redis/Copyparty ports and an isolated fake model runtime. All 13 tests passed. This resolves the earlier 7/13 result without removing assertions. The suite verifies auth, CSRF, LAN policy, actual listening-socket reporting, Copyparty up2k streaming/resume, Kiwix/map/CyberChef behavior, and restart persistence. Its final regression assertion verified that a valid disposable administrator session could access the test API over the test listener's LAN address; the same check passed on macOS. The installed app's production credentials were not changed. `npm run build`, `npm run typecheck`, `npm test` (16/16) and `npm run test:production` (13/13) passed on macOS.

With Wi-Fi and mobile data disabled, the actual Copyparty up2k protocol uploaded and downloaded a 36-byte file and a 5,243,023-byte six-chunk file through the USB-forwarded Command Center gateway. An interrupted large upload resumed with only missing chunks; handshakes/chunks/finalization returned HTTP 200 and retrieved SHA-256 hashes matched. Both radios were restored after the test. A fresh read-only postflight returned health HTTP 200, Copyparty status running/enabled at version 1.20.29, `PRAGMA integrity_check = ok` across 14 tables, and one Copyparty process bound to loopback alongside the expected single web/Redis/worker services. No inference process or restart helper remained. Existing runtime profile and installed content were preserved; task-created transfer files were removed.

Fresh Mac Chrome smoke checks showed Kiwix running at 3.8.2 with the retained Wikipedia mini ZIM, the `current-florence.pmtiles` Protomaps v4 map rendering Florence streets, water, buildings, parks and labels, the `firenze copy.pmtiles` legacy archive rendering, locally served CyberChef 11.7.0, and a real native Qwen2.5 0.5B chat response (`OK`). Models settings retained Qwen2.5-1.5B as the default chat model, Nomic as the embedding model, 512 context tokens, two threads and the loopback llama.cpp listener. One smoke-test chat was created; there were no previous chats in the interface. The final physical symlink check returned HTTP 401 without exposing its synthetic outside sentinel, and removed its disposable link and sentinel. Current service arguments retain `--xvol` and the single configured volume. No internal N.O.M.A.D. files were exposed.

Removable SD-card access and advanced media playback/transcoding remain deferred. Milestone 5B.2 is complete; Milestone 5C has not started.

## Milestone 5C.2 EmulatorJS: targeted physical Android verification (December 10, 2026)

Commit `135f114` was deployed to the Moto G Power (2026) using the lightweight update procedure. The updater reused the installed Termux dependencies and retained `NOMAD_HOME=~/nomad-m2b`, the existing `NOMAD_ENV_FILE` path, application database, credentials, Copyparty shared files, maps, ZIMs, models, and runtime settings. No other service regression checks were repeated in this milestone; Kiwix, maps, CyberChef, Copyparty and AI are deferred to final service verification in Milestone 5J as requested.

### Physical checks

| Check | Result |
| --- | --- |
| Android production build and typecheck | Passed during deployment using the existing dependency tree. Targeted EmulatorJS unit coverage passed 2/2. The full application regression suites were not rerun on Android. |
| EmulatorJS install and ordinary restart persistence | The Settings → Apps manager installed the official EmulatorJS 4.2.3 archive (303,554,683 bytes). The installer-verified SHA-256 is `07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b`. After the normal lifecycle restart included in deployment, `/api/emulatorjs` still reported version 4.2.3, the same pinned digest, and `/retro-gaming`. |
| Shared ROM library | Retro Gaming discovered the user-supplied `F-Zero.smc` and the temporary licensed tests from Copyparty's configured `~/nomad-shared/ROMs` root. The player did not copy ROMs into the EmulatorJS runtime. Task-created test ROMs were removed after verification; the user's `F-Zero.smc` was retained. |
| Offline Android gameplay | With Wi-Fi and mobile data disabled, Android Chrome loaded the local assets/core/WASM and ROMs using fresh launch URLs from `127.0.0.1`. `navigator.onLine` was false; the inspected pages showed no failed or external resources. VOID LANCER NES displayed its title and active shooter scene; GothicVania SNES displayed its title and an in-game scene; Tank Battle Genesis displayed its title and arena after virtual Start/A; Pocket Conquerors GBA displayed its title; the DMG Game Boy test reached its title and menu; its GBC variant displayed its title. These are gameplay/rendering results, not just core-download checks. |
| Controls and audio gesture | The required physical Start Game tap worked. Touch controls advanced the NES, SNES, Genesis and GB screens. EmulatorJS reported its Genesis audio indicator as `Sound [ON]`; its player was unmuted with volume 0.5, and Android's media stream was not muted (the phone's current route was an already-paired Bluetooth headset). Audible output was not independently listened to. |
| Genesis/SNES black-screen diagnosis | The integrated player clipped its Start Game control inside `#game` and the status overlay intercepted the tap. Commit `135f114` allows the game region to overflow and makes the status overlay fixed with `pointer-events:none`. With the genuine gesture the official Genesis and SNES cores rendered the tested games; no different SNES core or EmulatorJS version was introduced. |
| Mac Chrome over LAN | Mac Chrome reached the Moto at `192.168.50.54:8080`, discovered the same Copyparty ROM library, loaded the Genesis core and rendered the game title/menu. The Mac check did not separately verify in-game controls/gameplay or configure a browser-level external-request block. The player response's CSP restricts scripts, workers, connections, images, fonts and media to local/self/blob/data sources. |
| Health, ROM access and isolation | LAN `/api/health` returned HTTP 200. Via a temporary USB forward, the known ROM listing and ROM file returned HTTP 200, byte-range metadata was present, and encoded/unencoded traversal attempts returned HTTP 404. The service process list contained the expected web server, worker, Redis and Copyparty processes and no EmulatorJS server. |
| SQLite and data | A read-only check of the existing `nomad-m2b/data/nomad.db` returned `PRAGMA integrity_check = ok` and 13 tables. No database schema or production data was changed by the check. |
| Final device/network state | Wi-Fi and mobile data were enabled and airplane mode remained off. A temporary Chrome DevTools ADB forward was removed. The EmulatorJS install remains available. Disposable ROM fixtures, screenshots, archives and scripts were removed from the shared test directory/Downloads. |

True WAN-isolated LAN gameplay remains a required Milestone 5C.5 acceptance test; no router or unrelated device was modified. Audible output should be accepted by listening through a known output device. The independent Mac gameplay and browser-level external request block remain unverified. Broad regressions deferred to 5J are not claimed as passing here. See [the detailed 5C.2 report](MILESTONE_5C2_EMULATORJS.md). Milestone 5C.3 Android closeout is recorded below.

## Milestone 5B.3 external storage assessment (December 10, 2026)

The physical Moto G Power (2026) has a mounted removable exFAT microSD volume, UUID/label `FF72-BBDE`, at `/storage/FF72-BBDE`. Android reported `public:179,1 mounted`; the card had 461.2 GiB total and about 55.6 GiB available. Internal shared storage had 106.7 GiB total and 70.6 GiB available. Termux 0.118.3's existing `~/storage/shared` and `~/storage/external-1` links were present from December 8. Termux had existing read/write grants and no `MANAGE_EXTERNAL_STORAGE` app-op. Its scoped SD path `/storage/FF72-BBDE/Android/data/com.termux/files` was readable and writable. Termux cannot list the global `/storage` mount namespace; the app uses the supported app-specific alias and does not expose the SD root. No package, permission, runtime-profile, or existing-content change was made; `termux-setup-storage` was not rerun because the existing grants and links were in place.

The centralized storage registry, Settings page, Copyparty category mounts, and direct multi-location EmulatorJS ROM streaming were deployed to the Moto. Mac production build and typecheck passed; targeted storage, Copyparty, and EmulatorJS tests passed 2/2 each. Mac Chrome configured ROMs on internal shared storage and the SD card. A 64 MiB upload/download through the LAN gateway matched SHA-256 `eeeea29f19e99097aff081c75a85115c7732967d5824201ddba0d2d1f6202723`. The MIT-licensed VOID LANCER test ROM matched SHA-256 `5eb801aca68131a3d17fa82d8901d46f6098b878d1e00cd1c47d00c001c2405a`, appeared as `removable-FF72-BBDE`, and streamed through a successful HTTP 206 range. Android Chrome then loaded and played its active NES scene from the SD directory with Wi-Fi and mobile data disabled (`navigator.onLine=false`).

A browser-initiated N.O.M.A.D. restart recovered health in about 1.2 seconds. The ROM assignment, exFAT location, running Copyparty service, and SD ROM discovery persisted. `/api/health` returned HTTP 200, SQLite integrity returned `ok`, and process counts showed one web server and one Copyparty process. Test files, named task Downloads artifacts, and temporary ADB forwards were removed. Wi-Fi/mobile data were restored, airplane mode is off, and the previously authorized LAN-enabled/authentication-disabled configuration remains. Physical card eject/reinsert, full device reboot, and read-only media verification were not performed; replaced-volume/disconnected behavior is covered by isolated automated tests. No peak transfer-memory sample was taken. See [MILESTONE_5B3_STORAGE.md](MILESTONE_5B3_STORAGE.md) for the full Android scope and measured results.

## Milestone 5C.3 Retro Gaming Library targeted physical verification (December 10, 2026)

Commit `0569cb8` (based on `5b7c471`) was deployed to the existing Termux checkout, reusing the compatible Android dependency tree. It includes a focused CSS fix for pagination: the browser's native `[hidden]` state was overridden by `.load-more { display:block }`, so the Load more control remained visible after the final page. The rule now preserves hidden state, and a regression assertion covers it. Mac production build/typecheck and focused tests passed; on-device production build and typecheck passed, along with 7/7 library tests and 2/2 targeted EmulatorJS tests. The 1,100-file library test completed in about 41 seconds on Android and passed with the suite's extended timeout. No broad Android regression suite or unrelated service smoke checks were run.

Mac Chrome over LAN and Android Chrome confirmed the unified library, internal and SD volume labels, console/storage filters, search, Favorites and Recently Played, detail/Play actions, local fallback artwork, and responsive layouts. The Mac exercised a 51-game synthetic catalog: first page contained 48 entries, Load more displayed while results remained, and it disappeared after the next page. Local artwork sidecar matching is covered by the automated suite; no physical artwork fixture was created. Favorites and list/recent/internal preferences persisted across a normal managed application restart; the temporary favorite/preferences were reset to the original defaults afterward.

With Wi-Fi and mobile data disabled, Android Chrome browsed the local library at `127.0.0.1`, launched the disposable NES homebrew from the original removable-SD path, and rendered its game title after a genuine touch on the visible **Start Game** control. The preserved internal `F-Zero.smc` was also selected and read through the internal-storage player route; its EmulatorJS canvas remained black after Start Game, so successful visible internal-ROM gameplay is not claimed. The original file was not changed. This is a ROM/player compatibility limitation, not a failure of library discovery or the direct internal-storage route.

The pagination directory and SD homebrew test ROM were removed after testing, along with their 50 matching library rows. The only remaining library item is the existing internal F-Zero ROM, which remains available and not favorited. SQLite integrity returned `ok`. The centralized storage configuration hash remained `446f87353f684db11ad8fc16f170e280e44c7425b10f0fd55bb6bf109ce9b5`; both internal and removable ROM assignments were preserved. Android health returned `{"status":"ok"}` via a temporary USB forward that was removed. Wi-Fi and mobile data are enabled, airplane mode is off, and the existing LAN/authentication policy was not changed. Removable-card ejection/reinsertion, full reboot, and WAN-isolated LAN remain deferred.

### Follow-up: discovery of the user's existing SD ROM collection (December 10, 2026)

Read-only diagnostics on the physical Moto found the card mounted at `/storage/FF72-BBDE`; Termux reached it via the existing `~/storage/external-1` app-specific alias and existing storage grants. The user's folders were uppercase `/storage/FF72-BBDE/ROMS/SNES` and `/storage/FF72-BBDE/ROMS/Sega Genesis`. The saved `roms` assignments omitted the card, while the collection also sat outside `NOMAD-Shared/ROMs`. The deployed application was current 5C.3, not a stale build. No scoped-storage permission change was needed.

After the discovery fix was deployed, Mac Chrome over LAN showed 402 supported entries and one skipped unsupported file. The card's directories contained 200 SNES `.smc` files plus one skipped `.frz`, and 200 Genesis `.bin` files plus one `.md` extension already supported as a Sega ROM. The existing internal F-Zero adds a SNES entry, so the UI totals were 201 SNES and 201 Sega. The volume filter, console filters, title search, and “Load more” pagination worked. An SD F-Zero was opened from the original `/storage/FF72-BBDE/ROMS/SNES/F-Zero.smc` path; the player showed the file metadata and reached EmulatorJS' ready state. This check did not verify visible gameplay for that specific ROM.

The read-only discovery root does not change saved assignments or grant Copyparty access to the card root. No existing ROM was changed, moved, renamed, unpacked, copied, or deleted. The browser location preference was restored to All storage locations. Android typecheck and production build passed; the focused EmulatorJS/storage suites passed 12/12; app health and SQLite integrity passed. The storage-config hash matched before and after deployment (`1787ba4f42bb14cd1898d07ddadb8499922eaa8dd01473b5f7607e448246a650`).

## Milestone 5C.3 artwork and responsive menu follow-up (December 10, 2026)

The final source was deployed to a new Termux checkout using the existing compatible Android dependencies. The deployment retained `NOMAD_HOME=~/nomad-m2b`, the existing `NOMAD_ENV_FILE` path, and the current database/content. Android production build and TypeScript compilation passed; `/api/health` returned `{"status":"ok"}`, and a read-only SQLite integrity check returned `ok`.

The actual 402-game collection downloaded 57 Libretro box covers to sidecars beside the corresponding SD ROMs: 32/201 SNES and 25/201 Genesis; 345 were unmatched and none failed. Mac Chrome over LAN displayed downloaded covers and generated console fallback cards. With Wi-Fi and mobile data disabled, Android Chrome displayed the offline indicator, opened `http://127.0.0.1:8080/retro-gaming`, and showed the 7th Saga cover plus fallback art for unmatched SNES titles. This verified that normal browsing uses locally served artwork rather than external image URLs.

Mac Chrome settings-panel geometry passed at 360×800, 390×844, 844×390, 768×1024 and 1280×800. The document stayed within the visible page width; the menu remained within the viewport and the landscape settings panel scrolled vertically. Fullscreen-specific layout rules were included, but the Chrome fullscreen API transition was not granted during the automated browser session and is not claimed as physically verified.

Wi-Fi and mobile data were restored to enabled, airplane mode remained off, and the temporary USB forward was removed after verification. No ROM was modified, and artwork remained on the SD card. Cross-application regressions remain deferred to Milestone 5J.

## Milestone 5C.3 artwork matching follow-up (December 10, 2026)

The matcher was compared with the official per-console Libretro `Named_Boxarts` trees. The configured SNES and Sega Genesis repositories and directories were correct. Root causes included compound region/language tags left in title keys, No-Intro catalog identifiers, regional cover variants with regionless filenames, and same-game title differences. The service now reads only the small SNES/Genesis header region fields, recognizes verified title aliases, and continues to flag unresolved multi-cover choices for manual selection.

The final on-device inventory is 324/402 covered (80.6%), up from 57/402 (14.2%): 178/201 SNES and 146/201 Genesis. The 267 added covers remain beside their original SD ROMs. Match strategies for those new covers: title/region 153, normalized title 70, known regional alias 20, punctuation 20, article 3, and conservative fuzzy 1. Seventy-seven additional games have same-console candidates but remain ambiguous for manual selection; one title has no suitable matching cover in the upstream index. The complete list and reason for each remaining case are in [the detailed milestone report](MILESTONE_5C3_RETRO_LIBRARY.md).

Representative cover images for Chrono Trigger, The Addams Family, Sonic the Hedgehog, ActRaiser and Disney's Aladdin were served from the phone and inspected. With Android airplane mode enabled, `/api/health` still returned `{"status":"ok"}` and a newly downloaded Aladdin PNG returned locally over the USB forward with a valid PNG signature and unchanged hash. This verifies downloaded artwork remains available offline without using external image URLs. Airplane mode was then disabled and Wi-Fi reconnected to the original network.

Final Android build/type compilation and SQLite integrity passed. A single GitHub HTTP 504 while fetching the SNES index affected 36 files; retrying those failures yielded 13 additional covers and zero final failures. Existing artwork was skipped, not replaced. Runtime profile, storage assignments, ROMs and application data were preserved; no cross-application smoke checks were repeated.

## Milestone 5C.3 dedicated fullscreen toolbar deployment (December 10, 2026)

The dedicated player toolbar was deployed to the connected Moto G Power using the existing Termux checkout, Node modules, native dependencies, `NOMAD_HOME=~/nomad-m2b`, and existing `NOMAD_ENV_FILE` path. The first lightweight build exposed that the pre-existing checkout's EmulatorJS service module was stale relative to its controller; the retry included the matching already-approved service module, then the Android production build and TypeScript compilation completed successfully without installing or upgrading packages. The managed service restarted and `/api/health` returned `{"status":"ok"}`. A read-only SQLite integrity check returned `ok`.

Through a temporary ADB localhost forward, the player route returned HTTP 200 and contained the emulator shell and fullscreen button; the local `player.css` and `player.js` endpoints each returned HTTP 200. The temporary port forward and deployment artifacts were removed after checking. The focused Mac EmulatorJS player regression passed 2/2; Mac production build and typecheck passed. This verifies deployment and asset reachability, not a physical browser fullscreen transition. The toolbar is now available on the phone for manual verification. No user ROM, artwork, configured storage assignment, or setting was changed by this update.

## Shared sidebar and responsive content layout correction (December 10, 2026)

The Service Cards overlap was caused by a layout contract mismatch: the original N.O.M.A.D. sidebar is fixed at 18rem on desktop, and original pages individually reserved that width with `xl:pl-72`. New modernization pages reused `SettingsLayout` but did not all include the legacy per-page offset. The shared settings and documentation layouts now own the desktop reservation (`xl:ml-72`) and use `min-w-0` so content can shrink. Duplicate page offsets were removed, preserving the upstream fixed sidebar and dismissible mobile drawer behavior. This follows the original [StyledSidebar positioning](https://raw.githubusercontent.com/Crosstalk-Solutions/project-nomad/main/admin/inertia/components/StyledSidebar.tsx) while centralizing the content offset.

After deployment, Mac Chrome over LAN audited 20 modernization and representative original routes at 360, 390, 768, 1024, 1280 and 1920 CSS pixels (120 route/viewport combinations). No audited page exceeded the viewport width. Settings and documentation content began at x=288 at 1280px and 1920px, and used the available width at narrower breakpoints. The original Command Center, the legacy Legal page, and documentation were included. The Settings drawer was opened at mobile width and dismissed using its close control. The installed-model table scrolls within its own wrapper and long pinned revision identifiers wrap; the Maps upload inputs and Retro Gaming storage path also remain within their content width. The dedicated Retro Gaming player route remained within the viewport; its fullscreen implementation was not changed.

The focused `shared_sidebar_layout` regression passed 1/1, as did macOS `npm run typecheck` and `npm run build`. Android reused its existing Termux dependency tree and runtime profile; its production build completed in 36.49 seconds, health returned `{"status":"ok"}`, and SQLite integrity returned `ok`. No database, credentials, content, storage assignments, or settings were changed by deployment.

## Milestone 5A: Plex availability and global dashboard ordering (December 10, 2026)

On the connected Moto, the saved Plex launch URL is `http://192.168.50.54:32400/web`. The previous browser-side availability check reported no response because it used a cross-origin `no-cors` fetch with redirects rejected; `/web` legitimately redirects to Plex's SPA. A direct LAN request to `/identity` returned a valid Plex MediaContainer for version `1.43.4.10903-e5521bd8c`. After deployment, Mac Chrome over LAN used the saved-card N.O.M.A.D. endpoint and showed Online. The endpoint requires the existing authenticated/CSRF-protected session, uses no Plex token, does not follow redirects, and refuses non-private destinations.

The global card-order migration and app were deployed with existing Termux dependencies. Settings listed the installed service cards, static destinations, and Plex once each. Mac Chrome saved a mixed built-in/custom order, refreshed, and completed a browser-initiated application restart; the saved order remained. Plex was moved among built-in cards with up/down controls at 390 px; desktop drag-and-drop moved Maps ahead of File Sharing. Default order was restored after the tests. Document/body width equaled the viewport at 390 px and 1280 px. The 390 px result was browser viewport emulation on Mac, not physical Android touch input.

The Android updater's final log reported production build/typecheck complete, HTTP health `{"status":"ok"}`, and `PRAGMA integrity_check=ok`; the additive `dashboard_card_orders` migration was present. Existing NOMAD_HOME/NOMAD_ENV_FILE, profile, credentials, SQLite data, service-card settings, storage assignments, maps, models, ZIMs, ROMs and shared files were preserved. LAN remains enabled and authentication disabled.

## Milestone 5D.4 Offline Translator physical verification (December 11, 2026)

The approved 5D.3 implementation was deployed to the Moto G Power (2026) using its existing Termux Node/dependency tree. No packages were installed or upgraded. The six Bergamot 0.4.9 language directions were installed through the integrated manager onto the configured removable microSD storage; the manager reported 216.4 MiB installed and 56,510.6 MiB free. Mac Chrome over LAN exercised progress, cancellation at 98%, retry and pack rediscovery. All six directions remained installed after the browser-initiated application restart.

With Wi-Fi and mobile data disabled, Android Chrome loaded the translator from a fresh localhost URL after clearing and disabling its HTTP cache. All six English↔Spanish/French/German directions passed. A 29-request capture contained only the phone's `127.0.0.1:8080` origin; the local engine, workers and packs loaded without external requests. French→German via English passed in Android Chrome, and Mac Chrome over LAN passed the six direct directions and the English-pivot route. Physical language swap, Copy, Clear, and translator-cancellation controls passed. Translation remains in the client browser and is not persisted.

Mac Chrome checked the translator and manager at 360×800, 390×844, 844×390, 768×1024 and 1280×800. Physical Android portrait (443×832 CSS px) and landscape (933×314) document widths matched their viewport. The fixed AI chat launcher had covered part of the translator's readiness/action controls; it now appears in document flow after translator content on that route only, while remaining floating elsewhere. Final portrait and landscape screens showed no chat/control overlap or horizontal overflow.

Android production build/type compilation passed; health returned `{"status":"ok"}` and SQLite integrity returned `ok`. Mac production build, typecheck and focused tests passed (6 route-planner, 7 translation-service). Wi-Fi was reconnected to the original LAN, mobile-data setting is enabled, airplane mode is off, and the original auto-rotate setting is restored. LAN/authentication policy and all non-translation storage assignments were unchanged. See [MILESTONE_5D4_TRANSLATION_ANDROID.md](MILESTONE_5D4_TRANSLATION_ANDROID.md) for detailed results and limitations. No router-level WAN isolation, model-memory benchmark, or Android ZIP import was performed.


## Milestone 5F.4 Books & Documents physical verification (December 11, 2026)

The Moto G Power (2026), Android 16 / ARM64, received deployed source `9997309` from the user's `c21c937` baseline. The lightweight Termux update reused matching Android dependencies, completed the production build in 38.23 seconds, started the existing `nomad-m2b` profile, and reported health HTTP 200, PDF.js core/worker HTTP 200, one web process and read-only SQLite integrity `ok`. Settings → Apps showed local PDF.js 6.5.438 (10,701,318 bytes) and Foliate-js snapshot `f2752fb8754f` (191,903 bytes); the Books & Documents card was available.

With Wi-Fi and mobile data disabled, Android Chrome used a fresh incognito context with HTTP cache disabled. The library, covers, PDF.js, Foliate and reader resources loaded from `127.0.0.1:8080` without external requests. Android opened an SD-hosted three-page PDF and performed search/page navigation. A 103 MiB internal PDF rendered; captured responses included HTTP 206 byte ranges (65,536 bytes and a 31,165-byte final range). The SD-hosted illustrated EPUB rendered its text and embedded illustration with chapter navigation and reading progress. Fullscreen entered and exited through trusted device input. Portrait document width was 443 CSS px; landscape was 933×334 CSS px, with no horizontal overflow. Mac Chrome over LAN exercised the library controls and both readers; the SD EPUB's reading position remained associated with its storage location through a normal app restart.

The test temporarily assigned Books/Documents to internal and SD locations, then removed the generated internal/SD files and folders and restored the original assignments. A guarded foreground Termux cleanup removed only six fixture metadata rows and their reading-state records. It reported zero remaining 5F.4 rows, `PRAGMA integrity_check=ok` and `{"status":"ok"}`. Original ROM and translation-model assignments were preserved. Auto-rotate returned to enabled with user rotation 0; airplane mode remained off, Wi-Fi on, mobile data enabled. No temporary ADB forwards remain.

Mac production build and typecheck passed; `native_documents.spec.ts` passed 6/6. The integrated Android scanned-PDF render and individual Fit/Outline/Clear Progress actions were not separately re-tested. The SD card was not physically removed; WAN-isolated LAN remains deferred to 5J. See [MILESTONE_5F4_DOCUMENTS.md](MILESTONE_5F4_DOCUMENTS.md) for the full matrix and limitations.

## Milestone 5I.4 Native Notes deployment and offline verification (December 12, 2026)

The Notes implementation from `49e196a` was deployed to the Moto G Power (2026) using the established foreground Termux workflow. The updater reused the existing Android Node/dependency tree because the Mac and Android lockfiles differed; no package installation or upgrade occurred. The existing `nomad-m2b` runtime profile, database, credentials, content, settings and storage assignments were preserved. The additive Notes migration was applied and Notes assets were served locally.

Android Chrome loaded `/notes`, exposed the Notes storage-ready state and task-created entries, accepted touch text editing with the virtual keyboard, and saved heading, bold and interactive checklist formatting. The checkbox is now inside the narrow mobile editor gutter and toggled successfully by touch. A fresh Android Chrome Incognito context loaded the local Notes list after Wi-Fi was disabled and cellular reported out of service; Chrome displayed “No internet connection.” Portrait and temporary landscape layouts were inspected. Auto-rotation and user rotation were restored to their original enabled/0 values.

Mac Chrome exercised the integrated route against the Android-hosted server via a temporary USB ADB port forward, including saved title/tags/content and mobile layout state. This verifies Mac Chrome against the physical Android service, but it is not a LAN test. Direct Mac-to-Moto LAN browser access was not confirmed because the Mac had Windscribe active and its prior direct request did not reach the phone. No VPN, router, LAN or authentication setting was changed.

Two task-created Notes entries were removed through the CSRF-protected Notes API. The final foreground Termux check reported health HTTP 200, SQLite `integrity_check=ok`, zero foreign-key issues, zero `native_notes` rows and zero `native_notes_fts` rows. The managed core reported Redis, web and worker running; the TCP table showed one listener on port 8080. Wi-Fi and mobile data were restored enabled, LAN/authentication settings were unchanged, and all temporary ADB forwards and task-only Downloads/build artifacts were removed. Detailed results and limitations are in [MILESTONE_5I4_NOTES.md](MILESTONE_5I4_NOTES.md).


## Milestone 5I.5 Retro Gaming and native AI maintenance (December 12, 2026)

The Retro Gaming library and player received the local desert palette, typography, spacing, surface, button, focus and theme conventions used by Notes, Translation and Books & Documents. Responsive Chrome checks at 360, 390, 768, 1024, 1280 and 1920 px had no document overflow. Android Chrome was checked in portrait and landscape. The existing SD-hosted `Altered Beast.bin` Genesis ROM was launched with a physical Start Game tap; its title screen rendered and on-screen controls were visible. Existing SD ROMs, artwork, favorites and history were preserved.

The reported generic AI chat error was not reproduced. Mac Chrome through the Android service's USB forward received streamed responses from the selected Qwen2.5-1.5B model, a follow-up response and conversation persistence after reload. With Android Wi-Fi/mobile data disabled and no active default network, a local chat request returned a model-generated response. Runtime status identified llama.cpp 1.1.1, the configured inference host `127.0.0.1:11434`, and the Qwen/Nomic files; on-demand idle unloading left no inference process running. No backend root cause or confirmed runtime repair is claimed. The frontend now maps recognizable backend errors to actionable, redacted messages.

The phone's existing profile, runtime settings, credentials, content and LAN/authentication policy were preserved; Wi-Fi and mobile-data settings were restored. Health returned HTTP 200 and a read-only SQLite check returned `integrity_check=ok` with zero foreign-key violations. See [MILESTONE_5I5_MAINTENANCE.md](MILESTONE_5I5_MAINTENANCE.md) for test commands and limitations.


## Milestone 5I.5 fullscreen and portrait-controller extension — Android verification (December 12, 2026)

The update overlay was installed through the established foreground Termux workflow using the existing Android dependencies. No package upgrades or changes to the runtime profile, ROMs, artwork, storage assignments or app data were made. The updated player served the local player assets and the manifest from the Android application.

Physical Android Chrome checks used the user's SD-hosted `SNES/Super Mario World.smc`. Native fullscreen opened with the dedicated Exit Fullscreen toolbar visible; the game title screen remained rendered. In portrait fullscreen, the 443 px CSS canvas matched the viewport width and preserved the 4:3 image aspect ratio. SNES L/R, D-pad, X/Y/A/B, Select and Start appeared beneath the game image. The settings panel opened at 427 px within the 443 px viewport; page width and panel content did not overflow horizontally. Rotating the same fullscreen session to landscape preserved the running title screen, game aspect ratio, fullscreen control and native SNES touchscreen controls; auto-rotation was restored afterward. A two-point Chrome DevTools touch sequence hit the native SNES D-pad and A controls concurrently, with both touches delivered to the page; this is automated event verification rather than a physical-finger multitouch acceptance test.

For offline verification, Wi-Fi and mobile data were temporarily disabled, the page was reloaded with the browser cache bypassed, the selected SD ROM loaded from localhost, and the user-gesture Start Game control rendered the Super Mario World title screen. N.O.M.A.D. displayed its offline-playing status and Android Chrome showed no internet connection. The observed resource origins were local; no external requests appeared. Wi-Fi, mobile data and the original auto-rotation settings were restored. The phone's original listener/authentication configuration was untouched. Temporary `nomad-5i5b-*` verification files and ADB forwards were removed.

On Mac Chrome, the simulated fullscreen fallback had already been verified with no native fullscreen element and `body.player-fullscreen-simulated` active; the responsive baseline checks covered 360, 390, 844, 768, 1280 and 1920 px viewports. The final 900 px portrait breakpoint was additionally checked on the 443 px Android viewport. A temporary Mac verification tab was closed. The focused Android EmulatorJS tests passed 3/3; `npm run typecheck` and `npm run build` passed. The build emitted the pre-existing large-chunk advisory.

No physical iPhone was available. iPhone Safari/Chrome layout and simulated-fullscreen behavior, Home Screen installation, and actual iOS safe-area handling remain pending. The manifest and Apple metadata request standalone display, but a regular iOS browser tab keeps its browser chrome; simulated fullscreen does not conceal it. No service worker or aggressive offline caching was added.

## Milestone 5I.5 direct Retro Gaming launch maintenance — Android (December 12, 2026)

The player now launches directly from either a game's artwork or title. Android Chrome used a trusted card-title tap to open the selected SD-hosted SNES ROM without an intermediate details or Start Game page. The player automatically initialized the pinned local EmulatorJS runtime; the game canvas rendered at 959×480 backing resolution and about 393×197 CSS pixels, and the status reported the game playing offline. Further trusted taps launched from grid artwork in All Games, Recently Played and Favorites, returning to the originating view. The favorite used for verification remained favorited after a UI toggle off/on and reload. Testing exposed a category-state issue; only the selected view/category is highlighted after the fix. The final grid check restored the prior list layout. Back to Library restored search and list state and re-enabled launch links. Application health returned `{"status":"ok"}` and SQLite integrity returned `ok`. The final served `player.css` SHA-256 (`b670d0aaa5ca7850f733f8b1841b8f435a1d4aa0e07b46bf50def69f02682ef5`) and `library.css` SHA-256 (`8aaf5aa0fa9efcdea072082093a69077d690a3fae08d10a4530f01ae8e48f0d8`) matched the Mac build. Wi-Fi/mobile data were not disabled for this direct-launch pass; earlier offline gameplay verification is documented separately.

Mac `npm run build`, `npm run typecheck` and focused Retro Gaming unit tests passed (18/18). A Termux source build was attempted but the existing Android dependency tree is missing the declared `@mdxeditor/editor` module. No dependency was installed or upgraded; the successful Mac production build artifacts were deployed while reusing Android's existing runtime dependencies. No application data, ROMs, artwork, storage settings, credentials or network settings were changed. This targeted pass does not claim physical iPhone or new audio-listening verification.

### Final controller spacing and landscape secondary controls (December 12, 2026)

The portrait refinement was deployed to the Moto through the foreground Termux helper. Physical Android Chrome showed L/R with matching bold labels, the D-pad/action row and compact centered Select/Start/Fast/Slow row beneath the game. The game canvas used the full available portrait width while preserving the SNES 4:3 ratio; the controller rows retained the requested 50 CSS px breathing gaps and the compact secondary button faces retained touch areas. The user confirmed this portrait arrangement looked much better.

The user's follow-up asked to move Select/Start and Fast/Slow away from the bottom of the game in landscape. Landscape fullscreen now places Select/Start in the left side gutter and Fast/Slow in the right side gutter. The exit control floats above the game rather than occupying its height. Android Chrome showed the four controls on either side with the existing EmulatorJS core buttons and D-pad still visible. The placement uses a viewport-fixed layer because EmulatorJS keeps its original bottom-button group at zero height. The final `player.css` hash on the phone matched the source (`c54852434027b94fdf9ddba8ba18cef0af844268b713fc98c21653b3c26583a4`); health returned `{"status":"ok"}`. The focused suite passed 3/3, typecheck passed and the production build completed with the existing large-chunk advisory. Wi-Fi and mobile data remained enabled, airplane mode remained off, and automatic rotation was restored. No game files or settings were changed. Physical iPhone acceptance is still pending.
