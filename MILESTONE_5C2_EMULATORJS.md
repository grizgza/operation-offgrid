# Milestone 5C.2 — Native EmulatorJS Installation and Offline Browser Player

**Status:** Approved and complete on the Moto G Power (2026). The library enhancement is separately documented in [Milestone 5C.3](MILESTONE_5C3_RETRO_LIBRARY.md).

## Implementation

- Settings → Apps has a Retro Gaming manager for verified online installation, offline `.7z` import, update/reinstall, confirmed removal, version and SHA-256 display, installation status, progress and storage location. A Retro Gaming dashboard card appears when the runtime is installed.
- The native manager pins the official EmulatorJS 4.2.3 archive at `https://cdn.emulatorjs.org/releases/4.2.3.7z`, SHA-256 `07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b`. The official 303,554,683-byte distribution was installed in a disposable Mac test directory. Runtime files are staged and validated before the active pointer changes; failures leave the prior install intact. A 7z extractor is required (`bsdtar`, provided by Termux `libarchive` on Android).
- EmulatorJS files are stored separately from shared media. ROM selection reads the configured Copyparty `ROMs/` share, skips symlinks and streams ROM responses including HTTP ranges. The player does not copy ROM files into its runtime.
- Game selection uses a fresh launch URL and a `no-store` player document. Runtime assets are local and immutable-cacheable. The page requires **Load Game**, then EmulatorJS's own **Start Game** gesture, because browser audio must start after a user gesture. The selection panel collapses after loading so it cannot cover that in-player control; status text remains visible.
- The official archive was inspected and installed locally: loader, emulator JavaScript/CSS, local language data, core catalog and core packs were present. The pinned runtime's optional CDN version check is suppressed by a checked one-call patch. No EmulatorJS process or external runtime service is added.
- Supported system choices are NES (`fceumm`), SNES (`snes9x`), Genesis/Master System (`genesis_plus_gx`), Game Boy (`gambatte`) and Game Boy Advance (`mgba`). ROMs and BIOS files remain user-supplied. The upstream GPL-3.0 license and bundled core notices are retained.

## Offline launch findings

A fresh-cache headless Chrome pass with external HTTPS blocked identified the integration's initial offline core-loader failure. The upstream decompressor creates a worker from a local Blob, evaluates part of its bundled JavaScript, and applies inline styles. A CSP that only allowed same-origin scripts and WebAssembly evaluation blocked the core worker. The player-specific CSP now permits the required `blob:` scripts, evaluation and inline styles. It still sets `default-src 'none'` and limits connections, images and media to same-origin, blob or data URLs; the player made no external requests during the local core load. The controls are collapsed before the EmulatorJS start control appears, avoiding overlap.

The implementation-stage cold-cache browser harness loaded the local Genesis core while external HTTPS was blocked. Its scripted start did not count as a real gesture, so Web Audio stayed suspended. On Android, the player fix below was deployed and the in-player **Start Game** control was tapped. EmulatorJS reported an unmuted player at 0.5 volume; the ROM's own title screen also reports sound on. A connected Bluetooth headset was the device's current audio route, so audible output was not independently confirmed by listening.

### Physical player layout fix

The integrated player's initial black/blank screen was caused by its layout, not missing network access, ROM data, WASM, or a bad SNES core. The game container used `overflow:hidden`, placing EmulatorJS's Start Game control partly beyond the clipped area; the message overlay also intercepted clicks. The `135f114` fix lets the player overflow and pins the status message above the page with `pointer-events:none`. After loading, the real Start Game control is visible and receives the user's gesture. This resolved the integrated SNES black screen and let the tested Genesis game proceed when its virtual **Start** button was pressed.

## SNES finding

The prior SNES black screen was the same clipped Start Game control. With the player layout fixed, the redistributable `GothicVania-1.0.0.sfc` title and in-game scene rendered on the official `snes9x` core in Android Chrome, including offline. EmulatorJS v4.2.3 exposes only `snes9x` for SNES; no alternate core or version change was needed.

Genesis was also exercised with the legal `Tank-Battle-build-26.bin` fixture. Android Chrome rendered its title/menu and advanced into the game after the virtual **Start** and **A** controls were tapped. The black frame observed during an earlier start attempt was caused by tapping the ROM's menu area instead of the emulator's virtual **Start** control. Mac Chrome over LAN loaded the shared ROM and rendered the Genesis title/menu; interactive gameplay was not separately accepted on Mac.

## Security and compatibility

- Player, settings, ROM and runtime routes use the existing admin authentication, CSRF and host/origin protections. The runtime listener is not exposed separately.
- Filesystem access is restricted to the installed runtime tree or validated Copyparty shared ROM root. ROM routes reject traversal and symlink escapes; directory entries are not copied or executed as JavaScript.
- EmulatorJS requires `blob:` scripts, JavaScript evaluation and inline styles for its worker and UI. These allowances are scoped to the authenticated player page; CSP still denies external network destinations. Reassess if the upstream worker implementation changes.
- The installation is offline-capable after the runtime is installed; offline import is available. First online installation requires the pinned archive or a user-provided copy of it. Browser play uses the existing N.O.M.A.D. service and no external CDN.
- Docker mode continues using its existing backend and reports this native app unavailable; no existing service configuration is changed.

## Verification

| Check | Result |
| --- | --- |
| Official archive checksum and extraction | Pass. Digest matched the pinned value; the official license and core catalog were retained. |
| Local runtime/core assets | Pass. Required files and representative NES, SNES, Genesis, GB and GBA core packs were present; the Genesis core loaded from localhost. |
| Offline browser network | Pass for the local-core smoke: Chrome used a clean profile, disabled cache and blocked external HTTPS; no external requests were observed. True WAN-isolated LAN remains a 5C.5 physical gate. |
| Player cache, launch URL and ROM protection | Pass in production integration tests: `no-store` player, fresh launch token, authenticated routes, symlink/traversal denial, full and ranged streaming. |
| Dashboard and settings | Pass in production integration tests. |
| Typecheck and production build | Pass. Vite reports the existing large maps chunk warning. |
| Unit suite | Pass: 17/17. |
| Production integration suite | Pass: 14/14. |
| Physical Android install and persistence | Pass. Official 4.2.3 archive installed through Settings → Apps; SHA-256 `07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b` verified by installer. Version/hash remained present after the normal application lifecycle restart during deployment. Retro Gaming appeared with the Copyparty `~/nomad-shared/ROMs` library. |
| Android offline gameplay | Pass on localhost with Wi-Fi and mobile data radios disabled: NES (VOID LANCER; title and active scene), SNES (GothicVania; title and in-game scene), Genesis (Tank Battle; title and arena), GBA (Pocket Conquerors; title), and GB (Pocket Conquerors DMG; title/menu). The separate GBC build displayed its title screen. EmulatorJS reported `navigator.onLine=false`; the inspected page recorded no external or failed resources. All core packs and WASM loaded from the local installation. |
| Android controls and audio gesture | Pass for controls: the genuine Start Game tap started each loaded core, and touch controls advanced NES, SNES, Genesis and GB screens. EJS displayed the Genesis test's `Sound [ON]` indicator; the player remained unmuted at volume 0.5 after Start Game. Audible output was not independently listened to because Android routed audio to the already-paired Bluetooth headset. |
| Mac Chrome over LAN | Pass for the local ROM listing, selection, core loading and Genesis title/menu rendering via `192.168.50.54:8080`. External runtime requests were absent from the inspected Android page; the player CSP restricts network connections to same-origin/blob/data. Mac interactive gameplay and an independently configured browser-level egress block were not separately verified. |
| Health, ROM boundary and process checks | Pass. LAN `/api/health` returned 200; USB-forwarded ROM API returned 200 for the listing/known ROM and 404 for encoded and unencoded traversal attempts. ROM responses advertise byte ranges. One web server, Redis, Copyparty and worker were present; no EmulatorJS server/process was added. |
| SQLite and runtime preservation | Pass. Read-only `PRAGMA integrity_check` on the existing `nomad-m2b/data/nomad.db` returned `ok`; 13 application tables were present. Existing `NOMAD_HOME`, env path, credentials, shared storage and installed content were not reset. |
| Android checks outside this scope | Existing broad Kiwix, maps, CyberChef, Copyparty and AI regression checks and the separate browser-restart regression were intentionally skipped per request; defer to final service verification in Milestone 5J. |
| Production build and typecheck on Android | Pass during lightweight deployment using the existing dependency tree. The targeted EmulatorJS unit test passed 2/2; the full Android regression suites were not run. |
| SNES and Genesis black screens | Resolved for the tested ROMs by `135f114` player layout/input fix; no unofficial core or EmulatorJS version change. |

## Deferred acceptance

- True WAN-isolated LAN gameplay remains a mandatory 5C.5 acceptance gate. The Mac LAN test used the ordinary Wi-Fi LAN and did not disconnect/block WAN service at the router.
- Audible output should be accepted by listening on a known output device; this deployment verified the genuine gesture, unmuted state, volume setting, and ROM sound indicator only.
- Broader service regression checks (Kiwix, maps, CyberChef, Copyparty, native AI) and separate browser-restart regression are deferred to final service verification in Milestone 5J as requested.
- The library/artwork/search work is tracked in Milestone 5C.3. Expanded save management, controller enhancements and broader console coverage remain future work.

## References

- [Official EmulatorJS v4.2.3 release](https://github.com/EmulatorJS/EmulatorJS/releases/tag/v4.2.3)
- [Official static release archive](https://cdn.emulatorjs.org/releases/4.2.3.7z)
- [EmulatorJS options, local paths and core selection](https://emulatorjs.org/docs/options/)
- [EmulatorJS source](https://github.com/EmulatorJS/EmulatorJS)
- [Milestone 5C.1 compatibility assessment](MILESTONE_5C1_EMULATORJS.md)
