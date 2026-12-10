# Milestone 5C.1 — EmulatorJS Compatibility and Architecture Assessment

**Assessment date:** December 9, 2026  
**Branch / baseline:** `modernize-termux`, `f6cc4a9`  
**Status:** The Android offline NES failure is diagnosed and repeatable cold-cache offline NES startup/rendering now passes. The wider 5C.1 assessment remains open for additional console checks and a true WAN-isolated Mac Chrome run. Milestone 5C.2 is not started; EmulatorJS is not installed as a permanent N.O.M.A.D. feature.

## Recommendation

The NES offline gate now passes with a fresh local URL and an empty browser cache. Keep 5C.2 deferred until the remaining 5C.1 compatibility checks are reviewed. If approved later, use the official, pinned EmulatorJS v4.2.3 static release through N.O.M.A.D.'s existing local file-sharing gateway. Do not run EmulatorJS's optional standalone server or add an application server process. Keep its static runtime separate from users' shared ROM library. The trial used a legally redistributable homebrew NES game.

The initial “blank emulator” was Android Chrome's offline MHTML snapshot for the exact previously visited `localhost` game URL, not a live EmulatorJS page. CDP reported the document as `multipart/related` with status `0`, an embedded `cid:` stylesheet, no script elements, no `EJS_*` runtime, and a zero-sized canvas rectangle. The Settings control could not open because the page had no live JavaScript. A fresh query on the same `localhost` origin bypassed that saved snapshot and returned the real page with HTTP 200 while the phone had no active network. A separate fresh incognito context with an empty cache also loaded and rendered offline. The emulator started without a user gesture. This rules out the external version check as the cause of the visual failure.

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
| Android localhost with Wi-Fi and mobile data disabled, exact previously visited URL | Blank screen reproduced; root cause identified as Chrome loading its saved offline MHTML snapshot instead of live HTML. See the diagnostic row below. |
| Exact previously visited `localhost` URL with radios off | Root cause reproduced. Chrome served a `multipart/related` offline archive (`status 0`) rather than the live HTML. It contained no executable scripts or EmulatorJS instance; the Settings menu was inert and the canvas rectangle was 0×0. |
| Fresh-query Android localhost launch with radios off | Pass. A unique query caused a live HTTP 200 HTML response and normal local asset loading. EmulatorJS reached `started=true`, `paused=false`; its WebGL 1 context was not lost and its canvas occupied the viewport. The phone reported `navigator.onLine=false`. |
| Fresh-context, empty-cache Android localhost launch | Pass, repeated. A temporary incognito context with cache disabled and service-worker bypass loaded page, CSS/JS, localization, the FCEUmm core data/WASM and ROM from localhost. The test ROM rendered without any prior browser cache or user gesture. The context was closed afterward. |
| User gesture / Settings / lifecycle comparison | The physical Settings taps were trusted events, but the emulator had already started on the live page. It remained started and unpaused; canvas dimensions did not change and no new resize event was observed. Upstream's Settings handler only toggles menu visibility/classes; it does not initialize, resize, redraw, pause or resume the core. |
| Animation, WebGL and audio | In a cold launch without user activation, `EJS_emulator.started=true`, `paused=false`, canvas was visible, and WebGL was healthy while the core's AudioContext was `suspended`. After physical taps, the context was `running`. RAF instrumentation recorded 31,832 scheduled / 31,831 executed callbacks and 8,380 draw calls over the observed session. This supports a browser user gesture requirement for audio, not for visual initialization. |
| External update request | The pinned runtime requests `https://cdn.emulatorjs.org/stable/data/version.json` on localhost. With radios off it fails as `net::ERR_INTERNET_DISCONNECTED` and produces an unhandled `TypeError: Failed to fetch` from `EmulatorJS.checkForUpdates`; local core and ROM loads still succeed and the emulator starts/renders. This request is noisy but is not the blank-screen cause. The core CDN fallback is used only if the local core data is missing. |
| Android LAN with browser-level external request blocking | Local LAN page, core/WASM and ROM loaded and the emulator started while the phone was connected to Wi-Fi and `navigator.onLine` was true. The observed CDN version-check URL was blocked for that tab. This is browser-level egress blocking, not a WAN-disconnected LAN test. |
| Mac Chrome over LAN | The page and controls opened from the Moto's LAN address. The latest screenshot showed title/game graphics with a large gray area; the CUA page inspection did not expose page JavaScript globals, so full Mac rendering was not certified in this pass. Earlier Mac online title-screen rendering remains in the baseline. |
| LAN with WAN unavailable | Not tested. The router's WAN was not changed. |
| SNES, Genesis and GBA | Not tested. No additional legally redistributable test ROMs were staged on the device. |
| Save states/SRAM, touch response, physical gamepad, audio, landscape, additional systems | Not tested. |
| External request interception / exhaustive network audit | Not performed. Static review of the active test page showed same-origin runtime paths; upstream source contains optional/configuration and diagnostic links to external hosts. Runtime egress blocking is required for 5C.2 sign-off. |

The Android NES offline failure is resolved: the exact stable URL was served from Chrome's saved offline MHTML copy. A launcher should use a fresh per-launch query token (or otherwise avoid the stale offline-copy URL); no “Play Game” gesture is needed to initialize video. The optional CDN update check should be removed or caught in a future packaged runtime to avoid an unhandled console rejection, but it does not block offline launch. The isolated cold-cache test passed. The compatibility assessment remains open for Mac Chrome with a full egress-blocked rendering check, a true WAN-isolated LAN check if safely available, and SNES/Genesis/GBA tests.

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

1. Verify Mac Chrome rendering with external requests blocked and, if practical without changing router settings, run a true LAN-without-WAN check. Obtain legally redistributable SNES, Genesis and GBA homebrew test ROMs and verify their bundled cores.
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

No production application source, Android runtime profile, credentials, database, or installed content was changed for this diagnostic follow-up. Wi-Fi and mobile data are restored to enabled; airplane mode is off. The temporary DevTools ADB forward is removed. The Android test directory remains at `Software/EmulatorJS-5C1-TEMP/` because SNES/Genesis/GBA checks are still pending. It contains the pinned runtime and task-generated test files; remove it only after remaining 5C.1 checks finish and the directory is re-inspected.
