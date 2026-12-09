# Milestone 5B.2 — Native Copyparty File Sharing Integration

**Status:** Complete on macOS; Android deployment and physical storage/browser acceptance remain for a later task.  
**Base:** `modernize-termux` at `ad0b09e`  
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

When Command Center authentication is enabled, its existing session requirement gates file access. Passwordless local access remains usable from the phone. Remote file operations are refused when authentication is disabled, even if passwordless LAN access is otherwise confirmed; the File Sharing settings page explains that the service grants read/write/move/delete access to the configured shared folder. This prevents an unauthenticated LAN share from inheriting broad Command Center access.

FTP, SFTP, SMB, TFTP and discovery services are not started. The only service process is the existing N.O.M.A.D.-managed Python child. No FFmpeg, ffprobe, Docker, root, proot, cloud service or external runtime asset is required.

## macOS verification

Verification used the bundled SFX, a disposable storage directory and local loopback services.

| Check | Result |
| --- | --- |
| Production build and typecheck | Passed. |
| Complete unit/functional suite (`npm test`) | Passed: 15 tests. |
| Complete production integration suite (`npm run test:production`) | Passed: 13 tests. |
| Install and version/hash detection | Passed with Copyparty 1.20.29 and the pinned SHA-256. |
| Duplicate start and service lifecycle | Passed; repeated starts reuse the managed child, an occupied listener blocks a second instance, and install/start/stop/restart/update/remove are covered. |
| UI and gateway | Apps/settings routes, dashboard card, and upstream file browser passed through the authenticated Command Center. Copyparty CSS and JavaScript use local paths; no CDN assets were found in the served HTML. |
| Access controls | Unauthenticated browser and status API denied; management API CSRF rejection, missing/foreign Origin rejection, and passwordless remote file-operation refusal passed. |
| File transfer | A 4 MiB disposable file uploaded and downloaded through the gateway; a byte range returned `206` with the expected length. |
| Filesystem boundary | Broad/private storage roots rejected; symlink escape did not return the outside sentinel. Removing Copyparty retained the shared files. |
| Restart behavior | Enabled service automatically returned after a N.O.M.A.D. process restart; explicit server shutdown stopped the Copyparty child. |
| Existing app coverage | The production suite also passed its Kiwix, map-schema, CyberChef, SQLite and restart checks. |

## Upstream and licensing review

The selected artifact is the official release SFX, which uses the existing Python runtime. The [v1.20.29 release](https://github.com/9001/copyparty/releases/tag/v1.20.29) identifies it as the portable Python distribution and notes limited maintainer availability through at least March 2027. The [v1.20.27 release notes](https://github.com/9001/copyparty/releases/tag/v1.20.27) document security fixes involving dirkeys, SFTP, CSRF and XSS; the integration pins a later release and leaves unused protocols disabled. Recheck the [upstream security advisories](https://github.com/9001/copyparty/security/advisories) before future updates. This milestone is a focused compatibility/configuration review, not a full security audit.

Copyparty is MIT licensed. The license and copyright notice are included at `admin/resources/native/copyparty/LICENSE` and retained with the SFX. No optional media dependencies were enabled, so their licensing and supply chain are not included.

## Remaining physical verification

This implementation has not been deployed to Android. Verify on the Moto before marking physical acceptance complete:

- Termux startup, listener binding, normal shutdown, browser restart and orphan-process checks.
- Android Chrome touch layout, browser uploads and interrupted/resumable upload recovery.
- Storage selection under existing Termux shared-storage grants and removable SD-card mounts.
- Offline file operations and media types supported directly by Android Chrome without transcoding.
- Remote Mac access with authentication on; confirm passwordless LAN access is refused with the actionable warning.
- Persistence of the chosen storage path and all user files after app/service restart and app removal.

No Android runtime profile, installed packages, application database, credentials or user content was modified as part of this macOS implementation.
