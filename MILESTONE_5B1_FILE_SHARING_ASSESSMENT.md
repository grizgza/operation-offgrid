# Milestone 5B.1 — Native File Sharing Compatibility Assessment

**Status:** Complete with follow-up verification items
**Device:** Motorola Moto G Power (2026), Android 16, ARM64
**Date:** December 9, 2026
**Branch/base:** `modernize-termux` at `548f9fb`

## Recommendation

Recommend Copyparty v1.20.29 as the candidate file-sharing and common-storage foundation for Milestone 5B.2. It ran natively on the phone under the already-installed Termux CPython 3.14.10 ARM64 runtime, with no package upgrades, dependency installation, root, Docker, or proot. The single-file SFX was 1,208,903 bytes and its SHA-256 matched the digest published by the official GitHub release API:

`2adc153759cd50f83e0a5ffb4d027122271aa2a52bc0e930a339821fd1cd17d2`

For the eventual integration, expose only a selected user-approved shared directory, bind Copyparty to `127.0.0.1`, and route browser requests through the existing Command Center gateway so its authentication, host, CSRF, and LAN policies remain authoritative. Disable unused protocols and discovery. This assessment did not install a persistent service or modify N.O.M.A.D. configuration or data.

The assessment was limited to proving native operation and basic transfer/file-management feasibility. Android Chrome upload/resume behavior and removable SD-card access remain to be verified before integration acceptance.

## Physical results

| Check | Result |
| --- | --- |
| Native runtime | Pass. Copyparty 1.20.29 SFX ran directly with Termux CPython 3.14.10 on Android64/ARM64. |
| Startup and browser UI | Pass. Local HTTP health/root returned 200. Mac Chrome over ADB forward displayed the file list, upload/resume page, folder controls, media controls and free-space display. |
| Listener isolation | Pass. Copyparty logs reported `127.0.0.1:39231` and `0-local only`; independent Android `ss -ltn` showed `127.0.0.1:39231`. The Termux process could not read `/proc/net/tcp`, so its own listener report is log-based. |
| File and folder operations | Pass for browser UI folder creation, rename and move between disposable directories. File deletion passed through Copyparty's HTTP API; the browser delete modal was inspected but the delete action was not invoked through the UI. |
| Large upload/download | Pass over the forwarded HTTP listener using a disposable 64 MiB random file. HTTP PUT uploaded 67,108,864 bytes in 1.75 seconds (201); GET downloaded 67,108,864 bytes in 1.80 seconds (200). SHA-256 matched: `caca2c34532305b4d42ac52fcd8149b5a2740403f34221ee798a3ee335452d2b`. The browser's up2k upload selector was not completed, so its browser-driven transfer and resume behavior remain unverified. |
| Range requests | Pass. A 1 KiB range request returned 206 and the expected Content-Range for the 64 MiB fixture. |
| Media | Image fixture preview loaded as `image/png` (200). WAV fixture served as `audio/wav` (200). Copyparty's transcoded audio player returned 415 because FFmpeg/ffprobe were intentionally not installed. No video fixture or playback was tested. |
| Symlink boundary | Pass for the test case. A symlink from the disposable volume to an outside sentinel did not expose the target (401); `--xvol` was enabled and the Copyparty log warned when the outside target was probed. This is a focused check, not a security audit. |
| Optional protocols | FTP, SFTP, SMB, TFTP and zeroconf were not enabled. HTTP was the sole listener. WebDAV was not separately enabled. |
| Offline operation | Pass for the service itself: the SFX and test assets were local and no external runtime resources were needed. Device radios were not toggled for this short assessment. |
| Storage | Android reported 70.4 GiB free of 106 GiB on the filesystem containing the app-private test volume. Shared-storage and removable-SD-card paths were not used or tested. |
| Cleanup | Pass. The detached process stopped, monitor exited, marked disposable test directory was removed, no `39231` listener or Copyparty process remained, ADB forwarding was removed, and only assessment-named files placed in Downloads were deleted. Existing N.O.M.A.D. processes, profile, data and network settings were left alone. |

### Resource sample

The Termux process monitor sampled the detached server for 656 seconds on an eight-core device. RSS started at 49,580 KiB, first-10-second idle average was 49,738 KiB (maximum 49,876 KiB), and maximum sampled RSS was 50,140 KiB. Device-normalized CPU averaged 0.03% and peaked at 4.24%. The peak occurred during the observed transfer interval; the sample is coarse and includes mostly idle time. These are process RSS figures, not total phone memory or an isolated benchmark of every workload.

## Compatibility and limitations

- **Termux and dependency footprint:** No packages were installed or upgraded. The official SFX bundles Jinja2 and its Python FTP implementation; the existing Python runtime is required. This is a small and practical footprint for an optional managed service.
- **Browser/mobile UX:** The full web interface loaded in Mac Chrome over USB ADB forwarding and provided expected file listing and controls. Android Chrome usability, touchscreen ergonomics, browser-based large uploads and interrupted-upload resumption were not verified. Upstream describes resumable, chunked up2k uploads, but that behavior is not counted as physically verified here.
- **Preview/playback:** Static image preview worked. Ordinary audio files are served locally, but thumbnail/transcode previews require optional Pillow/pyvips and/or FFmpeg. Avoid installing these until media UX is an accepted requirement and Android package cost is measured. Video playback was not tested.
- **Shared and removable storage:** This test kept the single Copyparty volume inside a unique app-private temp directory. It did not touch Android shared storage or SD cards. Integration must map only an explicit user-selected directory and respect Android/Termux storage grants; removable-media mount behavior needs a later device check.
- **Common storage:** A single configured volume can be consumed by future browser applications (EmulatorJS, music/video players, document libraries) through file URLs or the existing gateway, avoiding duplicate media copies. Each application should have its own subdirectory and only the minimum needed permissions.
- **Security model:** Copyparty is a filesystem-facing server. Its test volume deliberately had read/write/move/delete permissions and no separate user auth, but was reachable only on loopback during the test. Do not expose that configuration directly to LAN. A production adapter must constrain resolved paths and symlinks, define per-user permissions, enforce upload limits, disable unused protocols, and place the service behind the Command Center access policy. Localhost binding is a second boundary, not a replacement for application authorization.
- **Maintenance/advisories:** v1.20.29 (December 4, 2026) is the latest upstream release observed for this assessment. Upstream says timely fixes for vulnerabilities and severe bugs remain a goal, but the maintainer expects limited development time through at least March 2027. Upstream release notes list fixes in v1.20.27/.28 for dirkey, SFTP truncation, CSRF, XSS and related issues; stay on a current pinned release and review advisories before every update. This focused assessment is not a vulnerability audit.
- **Licensing:** Copyparty is MIT-licensed; redistribution must retain its copyright and permission notice. Optional dependencies and bundled web assets have their own notices and must be inventoried if enabled.

No compatibility or security blocker was found that requires switching to FileBrowser Quantum. The missing optional media tools and unverified Android-specific browser/storage cases are follow-up gates rather than reasons to evaluate a fallback at this stage.

## Proposed Milestone 5B.2 integration

1. Add Copyparty as a version-pinned native service adapter with verified artifact hash, status/version detection and explicit install/update/remove operations. Do not couple its installation to core app updates.
2. Start it on demand as a managed child bound only to loopback. Record and validate process identity; prevent duplicates; stop it during normal shutdown and browser-initiated restart; do not persist a parallel unmanaged daemon.
3. Store its configuration and index outside the application database, under a dedicated private service directory. Keep the database, credentials and app internals outside every Copyparty volume.
4. Let the user select a shared directory through a validated configuration flow. Use a single read/write volume only where needed; separate read-only media collections from writable uploads. Reject escaping symlinks and ensure canonical paths remain under the approved root.
5. Reverse-proxy through the existing Command Center, preserving session authentication, CSRF and host validation. Avoid exposing raw Copyparty credentials in URLs, browser storage or logs. Keep direct LAN access disabled; the gateway remains the only network entry point.
6. Disable FTP, SFTP, SMB, TFTP, WebDAV and zeroconf unless an individually approved feature requires one. Add request-size/free-space limits and a safe default permission profile.
7. Verify actual Android Chrome file selection, resumable upload interruption/recovery, touch UX, shared storage and SD-card grant behavior, with Wi-Fi/mobile offline tests. Only add FFmpeg/Pillow after separately sizing their storage and runtime cost.

**Estimated effort:** 5–8 engineer-days for the managed adapter, safe folder configuration, gateway routing/auth integration and macOS regression suite; add 2–4 days for Android Chrome/storage-grant testing, update/rollback and physical acceptance. Estimate assumes the existing lifecycle/restart adapter can own a supervised native child.

## Reproduction notes

The official SFX and a self-contained stdlib harness were staged in Android Downloads via `adb push`; the harness verified the release SHA-256, created only a marked temp directory, launched loopback-only Copyparty, sampled resources, wrote its JSON report to Downloads and removed its own process/tree on cleanup. The HTTP service was reached from Mac Chrome and `curl` through `adb forward tcp:39232 tcp:39231`. No Termux configuration, permissions, package database, N.O.M.A.D. profile, application data or installed content were changed.

On first attempt, the harness exited with `Copyparty startup/HTTP check failed; exit=1, HTTP=None`. That temporary log was removed by the following successful cleanup before its complete traceback was retrieved. The corrected rerun passed all harness checks and produced the attached physical measurements; the precise cause of the one-off first failure was not established. No issue reproduced on the successful run.

Useful upstream references: [Copyparty repository/releases](https://github.com/9001/copyparty), [v1.20.29 release](https://github.com/9001/copyparty/releases/tag/v1.20.29), [HTTP API and upload protocol notes](https://github.com/9001/copyparty/blob/hovudstraum/docs/devnotes.md#http-api), [license](https://github.com/9001/copyparty/blob/hovudstraum/LICENSE), and [security advisories](https://github.com/9001/copyparty/security/advisories).
