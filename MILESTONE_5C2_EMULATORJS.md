# Milestone 5C.2 — Native EmulatorJS Installation and Offline Browser Player

**Status:** macOS implementation and automated verification complete; pending review. Not deployed to Android. Milestone 5C.3 has not started.

## Implementation

- Settings → Apps has a Retro Gaming manager for verified online installation, offline `.7z` import, update/reinstall, confirmed removal, version and SHA-256 display, installation status, progress and storage location. A Retro Gaming dashboard card appears when the runtime is installed.
- The native manager pins the official EmulatorJS 4.2.3 archive at `https://cdn.emulatorjs.org/releases/4.2.3.7z`, SHA-256 `07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b`. The official 303,554,683-byte distribution was installed in a disposable Mac test directory. Runtime files are staged and validated before the active pointer changes; failures leave the prior install intact. A 7z extractor is required (`bsdtar`, provided by Termux `libarchive` on Android).
- EmulatorJS files are stored separately from shared media. ROM selection reads the configured Copyparty `ROMs/` share, skips symlinks and streams ROM responses including HTTP ranges. The player does not copy ROM files into its runtime.
- Game selection uses a fresh launch URL and a `no-store` player document. Runtime assets are local and immutable-cacheable. The page requires **Load Game**, then EmulatorJS's own **Start Game** gesture, because browser audio must start after a user gesture. The selection panel collapses after loading so it cannot cover that in-player control; status text remains visible.
- The official archive was inspected and installed locally: loader, emulator JavaScript/CSS, local language data, core catalog and core packs were present. The pinned runtime's optional CDN version check is suppressed by a checked one-call patch. No EmulatorJS process or external runtime service is added.
- Supported system choices are NES (`fceumm`), SNES (`snes9x`), Genesis/Master System (`genesis_plus_gx`), Game Boy (`gambatte`) and Game Boy Advance (`mgba`). ROMs and BIOS files remain user-supplied. The upstream GPL-3.0 license and bundled core notices are retained.

## Offline launch findings

A fresh-cache headless Chrome pass with external HTTPS blocked identified the integration's initial offline core-loader failure. The upstream decompressor creates a worker from a local Blob, evaluates part of its bundled JavaScript, and applies inline styles. A CSP that only allowed same-origin scripts and WebAssembly evaluation blocked the core worker. The player-specific CSP now permits the required `blob:` scripts, evaluation and inline styles. It still sets `default-src 'none'` and limits connections, images and media to same-origin, blob or data URLs; the player made no external requests during the local core load. The controls are collapsed before the EmulatorJS start control appears, avoiding overlap.

The cold-cache browser harness loaded the local Genesis core and displayed a running canvas (709 × 355) using the disposable homebrew ROM while external HTTPS requests were blocked. The harness invoked the game-start control programmatically; Chrome correctly kept Web Audio suspended because that did not count as a real user gesture. Therefore the code exposes the required in-player **Start Game** gesture, but physical audio activation must be accepted during Android testing. The disposable test's Genesis canvas was black; this is not claimed as a verified gameplay result. The preceding approved 5C.1 assessment recorded successful Mac Chrome gameplay for Genesis and GBA using the temporary compatibility setup, and Android offline NES gameplay with a fresh URL/cache.

## SNES finding

The prior `GothicVania-1.0.0.sfc` test remained black. EmulatorJS v4.2.3's official `data/cores/cores.json` and source map expose only `snes9x` for SNES. No alternate officially supported SNES core is included in the pinned release. Do not claim SNES support as verified; the black screen remains open for a different redistributable ROM/core diagnostic in a later acceptance pass.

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
| Physical Android deployment/audio gesture | Not performed in 5C.2; explicitly deferred until after macOS review. |
| SNES gameplay | Unresolved; prior test screen stayed black, no second official SNES core exists in v4.2.3. |

## Deferred acceptance

- Deploy to Android only after review. Verify physical browser gesture/audio, ROM selection and gameplay with Wi-Fi/mobile radios off; verify ordinary LAN HTTP and true WAN-isolated LAN for 5C.5 without disrupting the primary router.
- Do not start Milestone 5C.3 until this report is reviewed. Polished library/artwork, expanded saves, controller enhancements and broader console coverage remain deferred.

## References

- [Official EmulatorJS v4.2.3 release](https://github.com/EmulatorJS/EmulatorJS/releases/tag/v4.2.3)
- [Official static release archive](https://cdn.emulatorjs.org/releases/4.2.3.7z)
- [EmulatorJS options, local paths and core selection](https://emulatorjs.org/docs/options/)
- [EmulatorJS source](https://github.com/EmulatorJS/EmulatorJS)
- [Milestone 5C.1 compatibility assessment](MILESTONE_5C1_EMULATORJS.md)
