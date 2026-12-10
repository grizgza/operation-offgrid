# Milestone 5C.1 — EmulatorJS Compatibility and Architecture Assessment

**Assessment date:** December 9, 2026  
**Branch / baseline:** `modernize-termux`, `c94a226`
**Status:** Android offline NES playback passes with fresh URLs and empty cache; the saved-MHTML cause is documented. Mac Chrome loaded the NES, Genesis and GBA homebrew titles with an empty incognito cache while HTTPS requests were blocked and local assets were served by the phone. The SNES test core loaded but its screen remained black, so SNES gameplay is not accepted. True WAN-isolated LAN testing was not attempted to avoid changing the primary router and is deferred to final Milestone 5C acceptance. 5C.1 results are documented for review; 5C.2 has not started and EmulatorJS is not installed as a permanent N.O.M.A.D. feature.

## Recommendation

The Android offline NES gate and Mac Chrome fresh-cache/external-request-blocking gate pass. The browser loaded NES, Genesis and GBA test screens; SNES core loading did not produce visible gameplay. The physical true-WAN-isolated LAN check remains deferred because it would require changing router WAN access. Keep 5C.2 deferred until the assessment is reviewed. If approved later, use the official, pinned EmulatorJS v4.2.3 static release through N.O.M.A.D.'s existing local file-sharing gateway. Do not run EmulatorJS's optional standalone server or add an application server process. Keep its static runtime separate from users' shared ROM library. Tests used only redistributable homebrew ROMs.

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

- The browser exposed keyboard mappings and the Genesis title screen was visible; no sustained input/gameplay sequence was measured. Android touch controls displayed in the earlier physical NES run; physical touchscreen input was not exercised in this Mac run.
- A gamepad was not available for testing. Upstream documents browser controller mapping and up to four configured players; browser and core support must be validated per device.
- Upstream save/load state controls were exercised on the NES test page; the UI reported `SAVED STATE TO SLOT 1` and `LOADED STATE FROM SLOT 1`. This confirms the browser controls ran, but no cross-restart SRAM persistence or exported-state portability was tested. NES and Genesis browser tabs reported audio active; GBA Proposal includes silent audio stubs, so GBA audio is not verified. Fullscreen and physical gamepad were not tested.
- Upstream FAQ describes netplay as unsupported/in progress. Do not promise online multiplayer. Local multi-player depends on the core and game.
- Rotation to landscape was not tested; the Android portrait viewport showed a narrow/cropped game area. Validate responsive layout and orientation before 5C.2 acceptance.
- Archive extraction helpers ship in the release, but archive support varies by core and was not tested. Do not imply that every compressed ROM archive is supported.

## Physical and browser test results

| Check | Result |
|---|---|
| Mac Chrome, local gateway, unmodified v4.2.3 files | Pass. UI and NES title screen loaded. First visible title screen was observed within the 15-second check window; this is not a precise load-time benchmark. |
| Mac Chrome, fresh Incognito context, empty cache, HTTPS requests blocked | Pass for NES. DevTools Disable cache and an `https://*` request-blocking rule were enabled before launch. The request list contained 15 same-origin HTTP/blob requests only, including local page, loader, core metadata/data, WASM and ROM; no external host request was needed. The emulator rendered its NES title screen and Chrome reported audio playing. |
| Mac Chrome, Genesis | Pass for core launch and visible game title/menu. The MIT Tank Battle homebrew rendered its title screen and Chrome reported audio playing. Because `.bin` requires an explicit core choice in the stock demo launcher, Sega Mega Drive was selected from its local core list. A sustained game session was not tested. |
| Mac Chrome, Game Boy Advance | Pass for core launch and visible game screen (`FELIZ CUMPLEAÑOS`) using the MIT Proposal demo. The ROM's audio stubs are silent, so GBA sound was not verified. A sustained game session was not tested. |
| Mac Chrome, SNES | Partial/fail for visual compatibility. The `.sfc` file selected the SNES core; the loader reached the standard controls, but the game canvas remained black. No SNES gameplay or audio pass is claimed. This needs investigation with a second redistributable SNES homebrew ROM before advertising SNES support. |
| Browser controls and state | Pass for NES save/load UI: EmulatorJS reported save to and load from slot 1. Genesis keyboard bindings were visible in Control Settings; directional/action input was not validated through a complete play sequence. |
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
| LAN with WAN unavailable | Deferred. The primary router and other devices were not altered. Browser-level HTTPS blocking isolates external HTTPS requests but does not prove that the WAN path is physically disconnected. Repeat with an isolated test access point or at final Milestone 5C acceptance. |
| Copyparty shared ROM files | The test ROMs were uploaded into the temporary EmulatorJS test folder through the existing Copyparty gateway. The browser listing showed all three uploaded files complete at the expected byte sizes. EmulatorJS read local files through the same gateway origin. Transfer integrity hashes were not recomputed after upload. |
| NES/SNES/Genesis/GBA test content | NES VOID LANCER v1.0.0 (MIT, SHA-256 `5eb801aca68131a3d17fa82d8901d46f6098b878d1e00cd1c47d00c001c2405a`); SNES GothicVania v1.0.0 (MIT, 524,288 bytes, SHA-256 `11d32045c69839309490676fe2dd46e3385806f79c8dad279c2d1f4ffa6027df`); Genesis Tank Battle build 26 (MIT per upstream README, 131,072 bytes, SHA-256 `0cdb580a87c88e6f81248253f8a2a549d41ded5632344c656b8b5ff8e06caff6`); GBA Proposal demo v1.0.0 (MIT, 11,134,308 bytes, SHA-256 `ae0c494a55642923d0d4fc418f4920e98dfe2d578418571dd926cb35b672ea28`). ROM hashes were calculated from the Mac source downloads before browser upload. |
| SNES, Genesis and GBA | Genesis and GBA rendered game screens; SNES core initialized but rendered black. The Genesis and GBA files are freely redistributable homebrew test releases. |
| Touch response, physical gamepad, SRAM persistence, fullscreen, landscape and additional systems | Not tested. |
| External request interception / exhaustive network audit | Not performed. Static review of the active test page showed same-origin runtime paths; upstream source contains optional/configuration and diagnostic links to external hosts. Runtime egress blocking is required for 5C.2 sign-off. |

The Android NES offline failure was caused by Chrome serving a saved offline MHTML snapshot for the exact previously visited URL. A launcher should use a fresh per-launch query token (or otherwise avoid that stale URL); a user gesture was not needed for video initialization. Mac Chrome successfully ran a fresh-cache NES launch with external HTTPS blocked and all observed assets local. Genesis and GBA rendered their homebrew screens; SNES did not render. The optional CDN version check should be disabled through supported configuration or caught to avoid an unhandled console rejection, but it did not block NES offline launch. The physical WAN-isolated LAN check remains deferred to final 5C acceptance.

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

1. Before 5C.2 acceptance, retest the SNES core with a second redistributable homebrew ROM and run a true LAN-without-WAN check on an isolated access point (or defer that physical check to final 5C acceptance). Preserve the passing Mac empty-cache/HTTPS-blocked results.
2. Add a pinned static runtime install/update/remove flow behind Settings → Apps, with archive path validation, hash verification, staged atomic activation and rollback.
3. Add a dashboard card and ROM library screen using existing card/layout patterns and the shared `ROMs/` root. Support local folder selection/import, metadata-only indexing, filtering and explicit refresh; do not move content.
4. Add a safe game launch route that selects a supported core, passes local paths, and keeps EmulatorJS isolated from Command Center credentials.
5. Implement save-state export/import and scoped SRAM persistence; test restart persistence, storage limits and file isolation.
6. Provide local help for touch/gamepad/keyboard, supported systems, BIOS requirements, and ROM rights; show actionable unsupported-format messages.

Estimated effort: **medium** for pinned runtime management and a basic local ROM library/launcher; **medium-high** if isolated origins, robust save-state lifecycle, per-core validation and browser compatibility fallbacks are required. Avoid online databases, cloud sync, netplay, transcoding and broad core catalog management in the first implementation.

## Milestone 5C.2 requirements carried forward

- Add an explicit **Start Game** interaction so the first user gesture can reliably activate browser audio.
- Use fresh per-launch URLs and suitable cache headers for player documents to avoid stale offline MHTML snapshots.
- Disable unnecessary upstream version checks via supported configuration when possible; keep every asset, core, ROM and supporting resource local.
- Present explicit loading, ready and actionable error states.
- Support ordinary LAN HTTP; do not require secure context or internet access for normal cores.
- Keep upstream changes minimal, pin the release, and reuse Copyparty's shared `ROMs/` storage without duplicating files.
- Isolate the player from authenticated Command Center state, constrain file paths to the shared ROM/save roots, and preserve existing gateway authentication/LAN policy.

## Sources

- [EmulatorJS upstream repository](https://github.com/EmulatorJS/EmulatorJS)
- [Official releases](https://github.com/EmulatorJS/EmulatorJS/releases)
- [Documentation: getting started](https://emulatorjs.org/docs/getting-started/)
- [Documentation: features](https://emulatorjs.org/docs/features/)
- [Documentation: options](https://emulatorjs.org/docs/options/)
- [Documentation: FAQ](https://emulatorjs.org/docs/faq/)
- [Documentation: supported systems](https://emulatorjs.org/docs/systems/)
- [VOID LANCER v1.0.0, MIT-licensed homebrew test release](https://github.com/Riyoway/void-lancer-nes/releases/tag/v1.0.0)
- [GothicVania SNES homebrew release](https://github.com/donth77/snes-homebrew)
- [Retro Homebrew Games Genesis release](https://github.com/monteslu/retro-homebrew-games)
- [Proposal GBA homebrew release](https://github.com/JoeMatt/Proposal)

No production application source, Android runtime profile, credentials, database, or installed content was changed for this diagnostic follow-up. Wi-Fi and mobile data remain enabled; airplane mode is off. No temporary service was started and no ADB port forward remains. The temporary EmulatorJS directory contains only the pinned distribution and task-generated test ROMs. Its deletion was authorized, but the Copyparty page lost focus when Chrome switched to Remote Desktop, so the folder remains pending cleanup. DevTools may still have the temporary device-emulation and network-block settings enabled; Chrome control was released before I could restore them.
