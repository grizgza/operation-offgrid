# Milestone 5B.2 — Native Copyparty File Sharing Integration

**Status:** Implemented and macOS-verified; deployed to Android with partial physical verification. The up2k handshake regression is fixed and protocol-verified on the phone; browser-picker acceptance and other physical checks remain open.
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

## Physical Android verification (December 9, 2026; partial)

Commit `23080bd` and the access-policy correction `23000c1` were deployed to the Moto G Power (2026) through the established lightweight Termux workflow. Dependency manifests and lockfiles matched, so the existing Termux dependencies and Python runtime were reused without package upgrades. The existing runtime profile, `NOMAD_HOME`, `NOMAD_ENV_FILE`, database, credentials, maps, Kiwix archives and base assets were preserved. Copyparty v1.20.29 remains installed, enabled and operational at the configured shared root; no FFmpeg or transcoding dependency was installed. Device Wi-Fi and mobile data were restored after offline checks, and the authorized final policy remains LAN enabled with authentication disabled.

| Check | Observed result |
| --- | --- |
| Deployment and health | Android production build and typecheck passed; `npm test` passed 16/16. Health returned HTTP 200. Copyparty status reported installed, v1.20.29, running and enabled at startup, storage `$HOME/nomad-shared`, gateway `/file-manager/`. |
| Android integration UI | Mac Chrome over the phone's LAN showed the File Sharing dashboard card, Settings → Apps entry, and File Sharing management page with version, running/enabled status, storage root and passwordless-LAN warning. |
| Gateway and LAN policy | Mac Chrome reached the browser file manager over the N.O.M.A.D. LAN gateway under the explicitly authorized passwordless-LAN setting. Direct access to Copyparty's port 39241 from the Mac was refused; only the gateway was reachable. Authenticated-LAN behavior and remote refusal after disabling LAN were not exercised on the device. |
| Browser file management | In Mac Chrome, created a disposable folder under Photos, renamed it, then moved it to Downloads; Copyparty returned success for rename and move. The final irreversible delete confirmation was canceled, and the exact disposable folder was removed through the Termux cleanup workflow. Browser-based delete itself was not verified. |
| Large streamed download | A 32 MiB synthetic file was fetched from the phone through the LAN gateway with HTTP 200. The downloaded SHA-256 matched the phone source (`dee6c1cd7addbbec153132313a33e4efe32df2ca112222a0555ea038dbfd0aef`). A 1 MiB range request returned HTTP 206 and the expected length. With Wi-Fi and mobile data disabled, the same full transfer through the USB-forwarded gateway returned HTTP 200 and the same hash. This verifies gateway streaming by CLI, not browser download controls. |
| Upload and resumability | Browser file selection and visual progress/cancel controls remain unverified because Chrome automation could not open the native file picker. After `6406b37`, actual Copyparty up2k handshake/chunk/final-handshake transactions and interrupted-upload resume were verified on the phone through the LAN gateway; see the incident record below. |
| Transfer memory sample | During repeated 32 MiB streamed downloads, short ADB samples showed Node RSS from about 150,856 to 182,744 KiB (baseline about 154,848 KiB), Copyparty RSS about 61,200 KiB, and `MemAvailable` low sample about 2,750,580 KiB. This is a brief concurrent sample, not an isolated peak or a browser-upload measurement. |
| Offline behavior | With Wi-Fi and mobile data disabled, the 32 MiB gateway download completed through USB forwarding and matched the expected SHA-256. Radios were restored immediately afterward. Offline Android Chrome browsing itself was not verified. |
| Storage and isolation | The configured private Termux shared root was reported correctly. Physical removable-SD selection, Android shared-storage grant behavior, symlink escape attempts, and negative access to internal databases/credentials were not repeated on this deployment; the prior compatibility assessment and macOS regression suite cover disposable symlink isolation. |
| SQLite and processes | A read-only `PRAGMA integrity_check` returned `ok`. Process inspection showed one Copyparty Python process, one Command Center Node process, and the expected existing managed services; no duplicate Copyparty listener was observed. A full orphan audit across every managed process was not completed. |
| Physical production suite | `npm run test:production` ran 13 tests: 7 passed and 6 failed on this live Termux profile. Failures were unsupported-host Save & Restart expected 503 but received 200; CyberChef auth expected 302 but received 200; map auth expected 302 but received 206; map style fixture expected 200 but received 404; an intentionally fake llama model caused the real runtime fixture to return 503; and a Redis port collision on 39931 followed an earlier failed assertion. These environment/fixture mismatches are not counted as passing. The complete macOS suite passed: build, typecheck, 16/16 unit tests and 13/13 production tests. |

The following requested physical checks remain open: browser-selected upload UI, visual progress and UI cancellation; browser-initiated restart persistence; physical Copyparty stop/start/restart controls; media playback; removable SD-card selection; authenticated LAN access and LAN-disabled remote refusal; physical traversal/internal-file negative tests; fresh live Kiwix, both map schemas, CyberChef and AI behavior; and full orphan-process verification. Resumable up2k behavior was exercised at the protocol level on the device. No claim is made that the entire Android production suite or all device checks passed.

### Chrome upload limitation

The browser file chooser could not be reached through the available Chrome automation. No browser-extension permission was changed. Manual acceptance is still needed: select a small disposable file in the Copyparty upload picker through the N.O.M.A.D. gateway and confirm that it completes without the repeated handshake error. The actual up2k protocol and resumability were independently verified as recorded below.

Android `npm run test:production` output was captured at `/private/tmp/nomad-5b2-android-tests.log` during the verification session. The detailed physical result above supersedes the earlier “not deployed” status; this milestone remains partially verified rather than complete for physical acceptance.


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

The root cause, fix and verification boundary are summarized in the [Android verification report](ANDROID_VERIFICATION_REPORT.md#copyparty-up2k-upload-handshake-fix-december-9-2026). The integration remains partial overall; Milestone 5C has not started.
