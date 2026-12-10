# Milestone 5B.2 — Native Copyparty File Sharing Integration

**Status:** Complete on macOS and physical Android. The user accepted browser upload/download/delete behavior; the up2k regression and isolated Android production suite passed. Removable-SD access and advanced media playback/transcoding are deferred.
**Base:** `modernize-termux` at `ad0b09e`; implementation `23080bd`; LAN-policy correction `23000c1`; upload fix `6406b37`
**Selected service:** Copyparty v1.20.29 portable Python SFX

## Implementation

The Command Center now bundles and verifies the Copyparty SFX (`admin/resources/native/copyparty/copyparty-sfx-v1.20.29.py`) before installation. Its SHA-256 is `2adc153759cd50f83e0a5ffb4d027122271aa2a52bc0e930a339821fd1cd17d2`. The upstream MIT license notice is retained beside the binary source. No optional media packages are installed.

The native service manager supports install, start, stop, restart, update, status, version and removal. Installation creates a managed private copy, checks the pinned digest, and enables and starts the service. An installed and enabled service starts with N.O.M.A.D.; stopping it disables startup. The app server stops Copyparty on normal SIGINT/SIGTERM and browser-initiated N.O.M.A.D. restart. A process lock and loopback port check prevent duplicate listeners. Updating stages and verifies the replacement before atomic publication. Removal deletes the Copyparty application/private state but preserves shared user files and storage configuration. Docker mode continues using its existing service path and does not expose a Copyparty container action.

Settings → Apps includes File Sharing management and its dashboard card uses the existing service-card design. Settings → File Sharing displays installation/version, running and startup-enabled status, controls, and the selected storage location. The upstream browser UI opens under `/file-manager/`; the integration does not reimplement it.

## Shared storage

The shared root defaults to `$HOME/nomad-shared`; `NOMAD_SHARED_FILES_PATH` can override it. The selected path is saved in `NOMAD_CONFIG_PATH/file-sharing.json` (or the runtime config directory). Initial folders are Documents, Music, Videos, Photos, ROMs, Software and Downloads. Future browser applications can use this common root without copying content.

Storage selection accepts an absolute readable/writable directory, resolves it canonically and refuses paths that overlap private runtime, database, credential or log locations. Broad filesystem roots are rejected. The app never moves existing files or requests Android storage grants. Termux shared storage and removable-card locations can be selected only when Android permissions already make the chosen directory accessible. Copyparty receives only the selected volume, with `--xvol` enabled against symlink escapes.

## Gateway and access policy

Copyparty listens only on `127.0.0.1:39241` by default (`NOMAD_COPYPARTY_PORT` may select another port). It is not published directly to the LAN. Browser traffic passes through the authenticated Command Center route and host/LAN middleware. Proxy writes require a same-origin `Origin`; the proxy removes the Command Center session cookie and untrusted forwarded headers, preserves byte ranges, and streams request and response bodies instead of buffering files in Node memory. Multipart proxy requests bypass automatic body parsing so Copyparty's chunked/resumable transfer flow remains a stream.

When Command Center authentication is enabled, its existing session requirement gates file access. Passwordless local access remains usable from the phone. Remote file operations require authentication or saved LAN access plus the explicit passwordless-LAN confirmation. The File Sharing settings page explains that unauthenticated LAN peers receive read, upload, move and delete access to the configured shared folder. The physical deployment uses the previously authorized LAN-enabled, authentication-disabled test configuration.

FTP, SFTP, SMB, TFTP and discovery services are not started. The only service process is the existing N.O.M.A.D.-managed Python child. No FFmpeg, ffprobe, Docker, root, proot, cloud service or external runtime asset is required.

## macOS verification

Verification used the bundled SFX, a disposable storage directory and local loopback services.

| Check | Result |
| --- | --- |
| Production build and typecheck | Passed. |
| Complete unit/functional suite (`npm test`) | Passed: 16 tests. |
| Complete production integration suite (`npm run test:production`) | Passed: 13 tests. |
| Install and version/hash detection | Passed with Copyparty 1.20.29 and the pinned SHA-256. |
| Duplicate start and service lifecycle | Passed; repeated starts reuse the managed child, an occupied listener blocks a second instance, and install/start/stop/restart/update/remove are covered. |
| UI and gateway | Apps/settings routes, dashboard card, and upstream file browser passed through the authenticated Command Center. Copyparty CSS and JavaScript use local paths; no CDN assets were found in the served HTML. |
| Access controls | Unauthenticated browser and status API denied; management API CSRF rejection, missing/foreign Origin rejection and explicit passwordless-LAN policy behavior passed. |
| File transfer | A 4 MiB disposable file uploaded and downloaded through the gateway; a byte range returned `206` with the expected length. |
| Filesystem boundary | Broad/private storage roots rejected; symlink escape did not return the outside sentinel. Removing Copyparty retained the shared files. |
| Restart behavior | Enabled service automatically returned after a N.O.M.A.D. process restart; explicit server shutdown stopped the Copyparty child. |
| Existing app coverage | The production suite also passed its Kiwix, map-schema, CyberChef, SQLite and restart checks. |

## Upstream and licensing review

The selected artifact is the official release SFX, which uses the existing Python runtime. The [v1.20.29 release](https://github.com/9001/copyparty/releases/tag/v1.20.29) identifies it as the portable Python distribution and notes limited maintainer availability through at least March 2027. The [v1.20.27 release notes](https://github.com/9001/copyparty/releases/tag/v1.20.27) document security fixes involving dirkeys, SFTP, CSRF and XSS; the integration pins a later release and leaves unused protocols disabled. Recheck the [upstream security advisories](https://github.com/9001/copyparty/security/advisories) before future updates. This milestone is a focused compatibility/configuration review, not a full security audit.

Copyparty is MIT licensed. The license and copyright notice are included at `admin/resources/native/copyparty/LICENSE` and retained with the SFX. No optional media dependencies were enabled, so their licensing and supply chain are not included.

## Initial physical Android verification (December 9, 2026; before final closeout)

Commit `23080bd` and the access-policy correction `23000c1` were deployed to the Moto G Power (2026) through the established lightweight Termux workflow. Dependency manifests and lockfiles matched, so the existing Termux dependencies and Python runtime were reused without package upgrades. The existing runtime profile, `NOMAD_HOME`, `NOMAD_ENV_FILE`, database, credentials, maps, Kiwix archives and base assets were preserved. Copyparty v1.20.29 remains installed, enabled and operational at the configured shared root; no FFmpeg or transcoding dependency was installed. Device Wi-Fi and mobile data were restored after offline checks, and the authorized final policy remains LAN enabled with authentication disabled.

| Check | Observed result |
| --- | --- |
| Deployment and health | Android production build and typecheck passed; `npm test` passed 16/16. Health returned HTTP 200. Copyparty status reported installed, v1.20.29, running and enabled at startup, storage `$HOME/nomad-shared`, gateway `/file-manager/`. |
| Android integration UI | Mac Chrome over the phone's LAN showed the File Sharing dashboard card, Settings → Apps entry, and File Sharing management page with version, running/enabled status, storage root and passwordless-LAN warning. |
| Gateway and LAN policy | Mac Chrome reached the browser file manager through the Command Center LAN gateway. Direct access to Copyparty's port 39241 from the Mac was refused. Final closeout below adds authenticated fixture-LAN coverage and a live LAN-disable/refusal/restore check. |
| Browser file management | The initial automated session created, renamed and moved a disposable folder. The user later completed browser acceptance for small and large uploads, visible progress, download/usability and deletion; see final closeout. |
| Large streamed download | A 32 MiB synthetic file was fetched from the phone through the LAN gateway with HTTP 200. The downloaded SHA-256 matched the phone source (`dee6c1cd7addbbec153132313a33e4efe32df2ca112222a0555ea038dbfd0aef`). A 1 MiB range request returned HTTP 206 and the expected length. With Wi-Fi and mobile data disabled, the same full transfer through the USB-forwarded gateway returned HTTP 200 and the same hash. This verifies gateway streaming by CLI, not browser download controls. |
| Upload and resumability | The user accepted small and large browser uploads, progress, file download/usability and deletion. The actual up2k protocol and interrupted/resumed transfer also passed through the phone's gateway, including while Wi-Fi and mobile data were disabled; see the incident record below. |
| Transfer memory sample | During repeated 32 MiB streamed downloads, short ADB samples showed Node RSS from about 150,856 to 182,744 KiB (baseline about 154,848 KiB), Copyparty RSS about 61,200 KiB, and `MemAvailable` low sample about 2,750,580 KiB. This is a brief concurrent sample, not an isolated peak or a browser-upload measurement. |
| Offline behavior | The initial 32 MiB download and final actual up2k upload/download/resume transactions completed through USB-forwarded localhost while Wi-Fi and mobile data were disabled. Both radios were restored afterward. |
| Storage and isolation | The live shared root remained `$HOME/nomad-shared`; the running Copyparty arguments specify only that volume and `--xvol`. The final physical symlink test returned HTTP 401 without exposing its outside sentinel and removed its test files. Removable-SD selection was deferred. No internal N.O.M.A.D. files were exposed. |
| SQLite and processes | The final read-only `PRAGMA integrity_check` returned `ok` (14 tables). Process inspection found one Copyparty, one Command Center server, Redis and worker, with no duplicate or orphan inference/restart process. Runtime profile and installed user content remained present. |
| Physical production suite | The initial 7/13 run inherited the live Termux profile and collided with its installed Copyparty listener. After isolating environment variables and temporary data, the complete Android suite passed 13/13. The fixture now chooses distinct dynamic web, Redis and Copyparty ports and checks a valid session over the test LAN listener; no assertions were removed. Mac build/typecheck, 16 unit tests and 13 production tests passed. |

The earlier partial-verification table above is retained as a deployment-time snapshot. Final status and evidence are in the closeout section below. Removable-SD access and advanced media playback/transcoding are deferred and were not required for this milestone.

### Chrome upload limitation

The browser file chooser was unavailable to automation. The user completed and accepted the small/large browser upload, progress, download/usability and deletion checks manually. No browser-extension permissions were changed.

The final Android `npm run test:production` log was captured at `/private/tmp/nomad-5b2-android-isolated-tests.log`.


## Copyparty up2k upload handshake regression (December 9, 2026)

### Root cause

Before the fix, Mac Chrome's Copyparty UI logged repeated `handshake onerror, retrying` messages for queued files. The up2k handshake is a `POST` containing JSON with `Content-Type: text/plain;charset=UTF-8`. A correctly formed direct request to Copyparty's loopback listener returned HTTP 200, while the same request through `/file-manager/` timed out after five seconds with no response headers or body. Copyparty's log had no useful application error for the failed gateway request; the N.O.M.A.D. log likewise did not surface a route error. This isolated the failure to request handling in the gateway.

Adonis's default `text/*` raw body parser had consumed the handshake stream before the file-sharing proxy tried to pipe it upstream. Copyparty waited for the rest/end of the request and the browser retried. This was not a Copyparty protocol error, CSRF rejection, timeout policy, or LAN/authentication policy failure.

### Fix and regression coverage

Commit `6406b37` configures the Adonis raw-body parser with `types: []`. N.O.M.A.D. has no endpoint that consumes raw text bodies, so the proxy now receives and streams Copyparty's `text/plain` handshake unchanged. The fix does not disable CSRF, change auth/host/LAN middleware, buffer file bodies, alter Copyparty, or change its loopback bind. `admin/tests/production/core.test.mjs` now performs Copyparty's actual up2k sequence: text/plain JSON handshake, SHA-512-derived chunk hashes, `application/octet-stream` chunk POSTs with `X-Up2k-Hash` and `X-Up2k-Wark`, an interrupted transfer, a resume handshake requesting only missing chunks, a final handshake, and SHA-256 verification.

### Verification results

| Check | Result |
| --- | --- |
| macOS build and typecheck | Passed after the fix. |
| macOS unit suite | Passed, 16/16. |
| macOS production integration suite | Passed, 13/13, including small and multi-chunk resumable up2k uploads. |
| Before-fix direct vs gateway | Direct Copyparty handshake: HTTP 200. Gateway handshake: no response within 5 seconds (curl exit 28, empty response headers/body). |
| Android deployment | Commit `6406b37` deployed using the existing Termux Node/Python/dependency installation. The production build completed; health returned HTTP 200; File Sharing status reported Copyparty v1.20.29 running/enabled. No package installation or upgrade occurred. The Android test suite was not rerun for this fix. |
| Android small upload | Actual up2k handshake HTTP 200, one chunk HTTP 200, final handshake HTTP 200 with no missing hashes, and GET returned 36 bytes. SHA-256 matched: `b751bd5d06f44afb1e0f56b9e3fb2d5c7c948e0a6cf2b15a08561495d8e98563`. |
| Android large and resume | A 5,243,023-byte synthetic file used five 1 MiB chunks and a 143-byte final chunk. Initial handshake and each chunk returned HTTP 200. The client interrupted; a new handshake returned only the missing chunk hashes; the remaining chunks and final handshake returned HTTP 200. GET returned all 5,243,023 bytes with matching SHA-256 `d9d6699fd6b3c64be9aabdf47b6213ee12cfc25171e45bf2f7a39a6f1f55025b`. |
| Android postflight | Foreground Termux reported managed Redis/web/worker healthy, `/api/health` HTTP 200, and Copyparty loopback HTTP 200 at `127.0.0.1:39241`. Process arguments explicitly bind Copyparty to `127.0.0.1`; task-created upload/staging files and ADB forwards were removed. Runtime profile, database, credentials and other shared files were preserved. |
| Offline/browser limits | Physical protocol transactions used the phone's LAN gateway with no external runtime asset or service dependency. Wi-Fi/mobile data were not toggled because existing device settings were to be preserved; radio-off upload is not claimed. Chrome's native file chooser was unavailable, so user-selected browser upload, visual progress and UI cancellation still need manual acceptance. |

The root cause, fix and verification boundary are summarized in the [Android verification report](ANDROID_VERIFICATION_REPORT.md#copyparty-up2k-upload-handshake-fix-december-9-2026). The initial results above are superseded by the final closeout below. Milestone 5C has not started.

## Final physical closeout (December 9, 2026)

### User browser acceptance

The user completed the outstanding acceptance in Mac Chrome over LAN: small upload, large upload, progress display, download and file usability, and deletion all passed. These already accepted cases were not repeated. The separate actual up2k protocol test covered interruption and resume.

### Lifecycle, policy and offline behavior

Mac Chrome showed Copyparty 1.20.29 running and enabled at startup. Stop, Start and Restart controls each completed and restored the expected service state. A browser-initiated N.O.M.A.D. restart reconnected automatically; Copyparty remained installed, enabled and pointed at `/data/data/com.termux/files/home/nomad-shared` afterward.

Save & Restart with LAN disabled displayed the browser-disconnect warning and `http://127.0.0.1:8080` recovery address. After restart, the Mac connection to `192.168.50.54:8080` was refused. We used the existing USB ADB forward to restore LAN and explicitly confirm passwordless access, leaving the final app policy as LAN enabled/authentication disabled. Mac Chrome then connected to the restored service, and the Access page reported the actual listener as `0.0.0.0:8080`. Wi-Fi and mobile data were restored.

With both radios disabled, small and 5,243,023-byte large Copyparty up2k uploads/downloads succeeded through the USB-forwarded N.O.M.A.D. gateway. The large upload was interrupted and resumed; the resume handshake requested only missing chunks. All handshakes/chunks/finalization returned HTTP 200, and downloaded bytes matched the expected SHA-256 values recorded in the upload incident above. Wi-Fi and mobile data were re-enabled immediately afterward.

The isolated Android production suite now allocates distinct dynamic web, Redis and Copyparty ports, clears Termux runtime variables, uses a fresh temporary directory and runs serially. All 13 production tests passed with the full existing coverage, including a valid disposable session over the test listener's LAN interface. The earlier six failures were caused by running the test against live Termux paths/runtime and colliding with the already installed Copyparty port; no coverage assertions were weakened. The macOS production suite also passed 13/13; unit tests passed 16/16; build and typecheck passed.

### Regression, integrity and preservation

Fresh Mac Chrome checks confirmed Kiwix running with the existing Wikipedia mini ZIM; `current-florence.pmtiles` classified as Protomaps v4 rendered Florence roads, buildings, water, parks and labels; `firenze copy.pmtiles` classified as legacy rendered; local CyberChef 11.7.0 loaded; and the existing native chat interface returned `OK` using the installed Qwen2.5 0.5B model. Model settings remained Qwen2.5-1.5B default, Nomic embedding model, context 512 and two threads. SQLite `PRAGMA integrity_check` returned `ok` across 14 tables. Profile, database, credentials, Kiwix and map/model content remained in place. One Copyparty process was bound to `127.0.0.1:39241` with `--xvol` and only the configured shared directory; the expected one web, Redis and worker process remained, with no orphan inference or restart helper.

The final physical symlink check returned HTTP 401 without exposing its outside sentinel; the script removed both the test symlink and sentinel. The live service starts with `--xvol` and its single explicit shared volume. No internal N.O.M.A.D. files were used as test targets or exposed. The installed runtime settings were left unchanged. Removable-SD access and advanced media playback/transcoding are deferred; no FFmpeg/ffprobe was installed. Milestone 5B.2 is complete, and Milestone 5C has not started.
