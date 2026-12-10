# Milestone 5C.1 — EmulatorJS Compatibility and Architecture Assessment

**Assessment date:** December 9, 2026  
**Branch / baseline:** `modernize-termux`, `f6cc4a9`  
**Status:** Compatibility assessment complete; the required offline playback diagnosis remains unresolved. Milestone 5C.2 is not started; EmulatorJS is not installed as a permanent N.O.M.A.D. feature.

## Recommendation

Hold 5C.2 until the offline playback gate passes. If approved after resolution, use the official, pinned EmulatorJS v4.2.3 static release through N.O.M.A.D.'s existing local file-sharing gateway. Do not run EmulatorJS's optional standalone server or add an application server process. Keep its static runtime separate from users' shared ROM library. The trial ran a legally redistributable homebrew NES game in Mac Chrome and Android Chrome over the local network.

There is one release-blocking item for an offline-first implementation: on the Moto, the same game did not render in Android Chrome with both Wi-Fi and mobile data disabled when opened at `http://127.0.0.1:8080/...`. The title screen rendered again after connectivity was restored. During a repeat radio-off test, USB-forwarded requests to the local health route, page, loader, main JavaScript/CSS, NES core data and ROM all succeeded. The core data (1,054,015 bytes) and ROM (40,976 bytes) returned HTTP 200 with `application/octet-stream`, ruling out an HTML fallback response. The URL was loopback, not the former Wi-Fi address. Static inspection found no service-worker reference in the test page. These checks rule out a missing local page/core/ROM and an incorrect host address, but do not establish why Android Chrome leaves the game canvas blank. Android page JavaScript console and failed-request details were not available through the connected browser tooling; filtered Android logcat did not expose them. Do not claim offline playback or proceed through the 5C.2 gate until those browser diagnostics identify the failure and the radio-off playback succeeds.

## Upstream package and integrity

The upstream Releases page identified v4.2.3 (July 5, 2025) as the current stable release inspected for this assessment. v4.3.0-pre is a prerelease and its notes warn of unstable/incompatible cores, so it is not the deployment candidate. The official v4.2.3 archive was downloaded from the upstream release URL and its SHA-256 matched the GitHub release API digest.

| Item | Observed value |
|---|---|
| Release | [EmulatorJS v4.2.3](https://github.com/EmulatorJS/EmulatorJS/releases/tag/v4.2.3) |
| Archive | `4.2.3.7z` |
| Compressed size | 303,554,683 bytes |
| SHA-256 | `07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b` |
| Extracted distribution | 295.57 MiB, 294 files |
| Android test device | Moto G Power (2026), Android 16, ARM64 |

The release README recommends using a release archive for production; cloning the source does not provide the complete core distribution. Pin the version and checksum, stage updates beside the active directory, validate required files, then atomically switch so a failed update preserves the working release.

## Runtime and storage architecture

EmulatorJS embeds RetroArch-compatible emulator cores compiled to WebAssembly and runs them in a browser. It is a front-end/runtime bundle, not a ROM catalog or media server. Its shipped `index.html` points `EJS_pathtodata` at adjacent `data/` assets; the tested game and core loaded through same-origin relative URLs.

Recommended 5C.2 shape:

1. Install the pinned static distribution under a dedicated application-managed, read-only runtime directory; serve it through existing N.O.M.A.D./Copyparty gateway routes. Do not launch EmulatorJS's optional Node server.
2. Keep user content in the existing shared-storage `ROMs/` tree, with optional subfolders by system. Do not copy ROMs into the runtime or database. Restrict library scans and game paths to this root and reject traversal and symlink escapes.
3. Store a library index (relative path, detected system/core, size, mtime, optional SHA-256, title override and user-supplied artwork path) as metadata only. Hash lazily or in the background only on user request; never send paths or ROMs to online metadata services by default.
4. Launch the existing browser runtime with the selected local ROM and explicit core settings. Keep saved SRAM and save-state exports under a separate per-game/per-core save directory, with user-visible export/import and backup controls.
5. Use same-origin local fonts, JavaScript, CSS, core data, sprites and WASM. Do not use a CDN or depend on online metadata, game databases, updates, or telemetry at runtime.
6. Scope any COOP/COEP headers to an isolated gaming origin/route only if threaded cores are required. Do not apply cross-origin isolation headers globally to the Command Center.

The release's development package lists Node-based server/build helpers, but the tested static distribution needs no added persistent process or dependency. Existing Copyparty folder management can host the shared ROM files without duplication. Passwordless LAN access under the current Copyparty policy also makes the configured shared folders available to LAN clients; 5C.2 must communicate that scope and preserve the existing authentication/LAN gates.

## Compatibility observations

| System/core listed by v4.2.3 | Accepted extensions in bundled core catalog | Approx. WASM pack (four browser variants) |
|---|---|---:|
| NES — `fceumm` | `.nes`, `.fds`, `.unif`, `.unf` | 4.13 MiB |
| SNES — `snes9x` | `.smc`, `.sfc`, `.swc`, `.fig`, `.bs`, `.st` | 4.29 MiB |
| Genesis — `genesis_plus_gx` | `.md`, `.mdx`, `.smd`, `.gen`, `.bin`, `.cue`, `.iso`, `.chd`, `.m3u`, `.sms`, `.gg`, `.sg`, `.68k`, `.sgd` | 4.71 MiB |
| Game Boy / Color — `gambatte` | `.gb`, `.gbc`, `.dmg` | 3.80 MiB |
| Game Boy / Color / Advance — `mgba` | `.gb`, `.gbc`, `.gba` | 4.14 MiB |
| Nintendo 64 — `mupen64plus_next` | `.n64`, `.v64`, `.z64`, `.bin`, `.u1`, `.ndd`, `.gb` | 5.68 MiB |
| PlayStation — `mednafen_psx_hw` | `.cue`, `.toc`, `.m3u`, `.ccd`, `.exe`, `.pbp`, `.chd` | 4.73 MiB |

Sizes describe the four shipped browser variants for each core, not a single loaded variant; they exclude shared UI/runtime, core data, saves and user content. The full bundle includes 187 core data variants. Select a curated set based on supported user systems instead of requiring all cores to be downloaded again. Review the upstream catalog and per-core documentation at [EmulatorJS systems](https://emulatorjs.org/docs/systems/) before advertising any format as universally supported. BIOS needs vary by system/core; no proprietary BIOS was tested or bundled, and required BIOS files must be provided separately by a user with the right to use them.

### Controls and game behavior

- Keyboard play was not tested. The Android page displayed EmulatorJS's touch d-pad, A/B, Start/Select and Fast/Slow controls; actual touchscreen input was not exercised.
- A gamepad was not available for testing. Upstream documents browser controller mapping and up to four configured players; browser and core support must be validated per device.
- Upstream includes save/load state controls, cache management, and pause/restart; state export/import, SRAM persistence, audio and fullscreen were not tested in this assessment.
- Upstream FAQ describes netplay as unsupported/in progress. Do not promise online multiplayer. Local multi-player depends on the core and game.
- Rotation to landscape was not tested; the Android portrait viewport showed a narrow/cropped game area. Validate responsive layout and orientation before 5C.2 acceptance.
- Archive extraction helpers ship in the release, but archive support varies by core and was not tested. Do not imply that every compressed ROM archive is supported.

## Physical and browser test results

| Check | Result |
|---|---|
| Mac Chrome, local gateway, unmodified v4.2.3 files | Pass. UI and NES title screen loaded. First visible title screen was observed within the 15-second check window; this is not a precise load-time benchmark. |
| Android Chrome over LAN | Pass for page/core startup. Homebrew NES title screen and touch-control overlay displayed after about 12 seconds. Touch input itself was not exercised. |
| Test content | VOID LANCER v1.0.0, an original MIT-licensed NES homebrew release; official SHA-256 `5eb801aca68131a3d17fa82d8901d46f6098b878d1e00cd1c47d00c001c2405a` verified. It is assessment content, not a commercial ROM. |
| Static asset localization | Pass for the loaded path: page, loader, core and game were served from the local N.O.M.A.D./Copyparty host; loader returned HTTP 200 over USB forwarding. No CDN was needed for this successful online-LAN run. |
| Android localhost with Wi-Fi and mobile data disabled | Fail; repeated. The exact `127.0.0.1` page displayed EmulatorJS controls but the game area remained blank. It rendered again after radios were restored. The test therefore rules out using the former Wi-Fi IP as the page URL. |
| Android localhost asset delivery while radios were off | Pass for direct probes, not for browser execution. Health, index, loader, `emulator.min.js`, CSS, `fceumm-wasm.data`, and the NES ROM returned HTTP 200 via ADB forwarding. Core and ROM response sizes and MIME types matched real binary files. This does not prove that Android Chrome requested or successfully executed every runtime resource. |
| Android page console and network failure details | Blocked/unavailable. The connected browser console bridge returned its own “Could not establish connection. Receiving end does not exist” extension error; this is not an EmulatorJS page error. Filtered Android logcat showed no page JavaScript errors. No browser-level cause can be concluded from those sources. |
| Static page/runtime review | The shipped test page uses relative `data/` paths and contains no service-worker registration or CDN script tag. The runtime does make an unawaited request to `https://cdn.emulatorjs.org/stable/data/version.json` on `localhost`/`127.0.0.1`; the local core has a CDN fallback only when its local core-data request fails. The version check can reject offline, but its rejection has not been shown to cause the blank canvas. Treat both as investigation leads, not the diagnosed root cause. |
| LAN with WAN unavailable | Not tested. The Wi-Fi access point still had internet. |
| Fresh-context cold-cache offline and external-request blocking | Not tested. |
| Save states/SRAM, touch response, physical gamepad, audio, landscape, additional systems | Not tested. |
| External request interception / exhaustive network audit | Not performed. Static review of the active test page showed same-origin runtime paths; upstream source contains optional/configuration and diagnostic links to external hosts. Runtime egress blocking is required for 5C.2 sign-off. |

The offline result is the principal technical gap. The cause remains undiagnosed; do not label the failed CDN version check as causal without a browser trace. Do not mark offline play as passed based only on local HTTP asset probes: Android Chrome's observed failure must be resolved and radio-off playback must pass. The LAN-without-WAN and cold-cache/external-blocking cases remain outstanding.

## Resource measurements

| Measurement | Observation |
|---|---:|
| Device total memory | 7,842,348 kB (~7.8 GB) |
| Available memory during browser test | 2,523,536 kB (~2.4 GB) |
| Shared storage free | 70.3 GiB |
| Existing Node process RSS | 129,944 kB and 81,528 kB |
| Existing Copyparty Python RSS | 30,440 kB |
| Chrome page renderer CPU | ~17.8% in one `top` sample while the game was visible; not a sustained or peak measurement |
| Browser distribution upload | 294 files, approximately 296 MiB; ~5.02 MiB/s observed over the LAN transfer |
| Battery / temperature | 100% / 27°C at observation; no sustained thermal test was performed |

No new persistent process was started. Memory and CPU values are point samples, not isolated EmulatorJS peaks. The exact core memory behavior, long-session thermal effects, battery use and storage needs on lower-memory devices remain unknown.

## Security, privacy, and licensing

- The official repository identifies EmulatorJS as GPL-3.0. Preserve the license and notices and meet applicable source/distribution obligations for any modified or redistributed bundle.
- Each bundled Libretro core has its own license in the release's core metadata/notices. Audit the selected core licenses and applicable source obligations before shipping a curated bundle; do not assume all bundled cores share EmulatorJS's license.
- ROMs and BIOS images may be copyrighted or require separate rights. Users must supply content unless a specific release grants redistribution rights. The assessment used only the MIT homebrew game named above.
- The GitHub public repository Security Advisories API endpoint returned HTTP 404 during this check. That is inconclusive and is not evidence that there are no vulnerabilities. Review upstream releases and each selected core before release; this was not an exhaustive security audit.
- Treat ROMs, archives, artwork, save states and imported metadata as untrusted content. Avoid serving user HTML/archives as executable runtime pages. Keep the game viewer isolated from authenticated Command Center pages and avoid sharing privileged cookies if a distinct origin is practical.
- Constrain all file routes to the approved ROM/save roots, canonicalize paths, reject symlink escape, cap upload sizes according to available storage, and use the existing authentication/CSRF/host/LAN gateway. LAN HTTP does not provide transport encryption; retain the project’s explicit passwordless-LAN confirmation policy.
- Avoid an online cover-art lookup service by default. Allow user-provided local artwork; document the rights and license of distributed artwork.

## Milestone 5C.2 implementation gates and effort

Suggested focused sequence (planning only; 5C.2 is not started):

1. Capture Android Chrome page console and network failures while reproducing the radio-off blank screen; resolve the actual cause, then verify Android localhost, LAN without WAN, and a fresh cold-cache browser with external requests blocked.
2. Add a pinned static runtime install/update/remove flow behind Settings → Apps, with archive path validation, hash verification, staged atomic activation and rollback.
3. Add a dashboard card and ROM library screen using existing card/layout patterns and the shared `ROMs/` root. Support local folder selection/import, metadata-only indexing, filtering and explicit refresh; do not move content.
4. Add a safe game launch route that selects a supported core, passes local paths, and keeps EmulatorJS isolated from Command Center credentials.
5. Implement save-state export/import and scoped SRAM persistence; test restart persistence, storage limits and file isolation.
6. Provide local help for touch/gamepad/keyboard, supported systems, BIOS requirements, and ROM rights; show actionable unsupported-format messages.

Estimated effort: **medium** for pinned runtime management and a basic local ROM library/launcher; **medium-high** if isolated origins, robust save-state lifecycle, per-core validation and browser compatibility fallbacks are required. Avoid online databases, cloud sync, netplay, transcoding and broad core catalog management in the first implementation.

## Sources

- [EmulatorJS upstream repository](https://github.com/EmulatorJS/EmulatorJS)
- [Official releases](https://github.com/EmulatorJS/EmulatorJS/releases)
- [Documentation: getting started](https://emulatorjs.org/docs/getting-started/)
- [Documentation: features](https://emulatorjs.org/docs/features/)
- [Documentation: options](https://emulatorjs.org/docs/options/)
- [Documentation: FAQ](https://emulatorjs.org/docs/faq/)
- [Documentation: supported systems](https://emulatorjs.org/docs/systems/)
- [VOID LANCER v1.0.0, MIT-licensed homebrew test release](https://github.com/Riyoway/void-lancer-nes/releases/tag/v1.0.0)

No production application source, Android runtime profile, credentials, database, or installed content was changed for this diagnostic follow-up. Wi-Fi and mobile data were restored to their original enabled state. The temporary Android test directory remains at `Software/EmulatorJS-5C1-TEMP/` so the blocked offline investigation can resume against the same local runtime and ROM. It contains the task's pinned release and MIT homebrew test ROM; remove it after the offline gate is completed and the test directory is re-inspected. The temporary ADB forward is removed during closeout.
