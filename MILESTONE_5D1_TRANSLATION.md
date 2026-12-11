# Milestone 5D.1 — Offline Language Translation Compatibility Assessment

**Status:** Assessment complete. Milestone 5D.2 implements the recommended Bergamot browser integration; see [the 5D.2 implementation report](MILESTONE_5D2_TRANSLATION.md). The measurements below describe the assessment prototype and are not presented as 5D.2 device verification.

## Recommendation

Use the static browser client from [translatasm](https://github.com/Quad4-Software/translatasm), backed by the [Bergamot Translator WebAssembly engine](https://github.com/browsermt/bergamot-translator) and Mozilla's locally hosted translation models. N.O.M.A.D.'s existing web server can serve the app, workers, WebAssembly and explicitly installed language packs; translation then runs on the browser device. This avoids a second persistent server, avoids server-side inference, works without internet after assets are installed, and can read model assets from a configured storage location without moving them into the application runtime.

This recommendation is based on a working physical-device prototype, not only source review. It is the best fit among the evaluated candidates for an offline browser-first workflow. The prototype is not a production integration and its translation quality has not been evaluated with a broad benchmark.

## Candidate comparison

| Candidate | Architecture and fit | Android ARM64 / browser result | Footprint and language support | Maintenance, licensing and limitations |
| --- | --- | --- | --- | --- |
| **translatasm + Bergamot** | Static browser application, WebAssembly engine, Web Workers and downloadable local packs. No translation server is needed. | **Pass:** actual translations in Android Chrome on the Moto, ordinary localhost HTTP, radios off, including an empty-cache run. **Pass:** Mac Chrome over LAN HTTP. It also worked with the assets served from the Termux SD-card alias. | The tested six-direction English↔Spanish/French/German subset was 218 MiB total (114 files): about 35–36 MiB per direction, or roughly 70 MiB per bidirectional pair. Upstream describes 60 languages and 112 direct packs using English pivots; the complete asset tree is about 3 GB. | translatasm application: 0BSD; Bergamot: MPL-2.0; Mozilla model files: MPL-2.0. Include notices and model attribution with redistributed packs. translatasm is actively updated (tested source commit `f127551`, 2026-12-07), but is a small project with limited adoption. Its static client attempts optional `/api/models` and `/api/version` endpoints; a plain static test server returned 404 for these while local catalog/model-registry fallback still translated. Integration should provide compatible local endpoints or remove those calls. |
| **Bergamot directly** | Maintained translation engine and browser WASM library; application, registry and local model lifecycle must be built by N.O.M.A.D. | Official WASM documentation targets browsers including Chrome. Engine can run in single-threaded WASM. A threaded path can require `SharedArrayBuffer` and cross-origin isolation, unsuitable for ordinary LAN HTTP under current browser security; do not weaken those protections. No separate direct-engine app was tested. | Model choice and size depend on selected pair. No ready-to-use N.O.M.A.D. UI or model manager. | MPL-2.0. The package's default registry/model setup expects remote hosting, so local registry and asset configuration are required. Using translatasm reduces this custom work. |
| **Argos Translate** | Python/OpenNMT/CTranslate2 offline translation library, normally hosted behind a local API or integrated into a backend. | Not physically tested. Android Termux ARM64 compatibility depends on a usable CTranslate2 build/wheel and its native dependencies; this was not established. It does not provide a browser-only client. | `.argosmodel` packs cover many language pairs, often using English pivoting. Sizes and device performance vary by pair/model; no comparable Moto measurement was made. | Argos code is MIT/CC0 with model-specific licenses. Strong candidate if server-side translation becomes a requirement, but it adds native Python/runtime and lifecycle work. |
| **LibreTranslate** | Self-hosted API and web UI using Argos Translate. | Not physically tested; inherits Argos/CTranslate2 Android compatibility risk and needs a persistent local service. | Broad Argos model catalog; no client-only execution. | AGPL-3.0. Extra service process and server-side memory make it less suitable for this browser-first milestone. |
| **Chrome built-in Translator API** | Browser/vendor-managed translation API. | Not used for the measured test because browser-provided model availability, language support, local model placement and lifecycle are not under N.O.M.A.D.'s control. | Device/browser dependent; no stable user-managed local pack inventory. | Avoid as the core engine because offline support and portability cannot be guaranteed across supported Chrome versions and Mac/Android. |
| **llama.cpp translation prompt** | Existing optional local LLM runtime used as an instruction-following translator. | N.O.M.A.D. already has an offline native runtime, but no new translation benchmark was run for this assessment. | Reuses chat models but consumes substantially more device resources than the tested compact translation packs and offers no deterministic language-pair catalog. | Keep only as an optional fallback where a translation pack is unavailable or users prefer a generative model. Do not make it the default. |

## Physical compatibility and measurements

Test device: Moto G Power (2026), Android 16, ARM64 (`arm64-v8a`), Android Chrome 158.0.8127.107. Initial system memory was about 7.48 GiB total and 3.88 GiB available. Wi-Fi and mobile data were disabled for the Android tests; Android reported no active network. No N.O.M.A.D. services, profile, content, credentials or database were changed.

The translatasm static web subset was served by temporary Termux Python servers bound only to `127.0.0.1` (ports 8100 and 8101). The browser reported `Ready (WASM IntGEMM)` and `No internet connection`. The six required directions all produced coherent outputs:

| Direction | Cold page-launch-to-result | App-reported translation latency |
| --- | ---: | ---: |
| English → Spanish | 1.641 s | 207 ms |
| Spanish → English | 1.633 s | 283 ms |
| English → French | 2.114 s | 233 ms |
| French → English | 1.856 s | 260 ms |
| English → German | 1.929 s | 176 ms |
| German → English | 2.147 s | 179 ms |

Each test translated a short travel phrase. The measurements establish functional compatibility, not translation quality for longer or specialized text. Android Chrome process PSS samples ranged around 289–353 MiB during the test (RSS around 375–460 MiB); these are whole Chrome process measurements including existing browser state, not an isolated model-only measurement. A sampled Chrome content process CPU reading was 8.2% at one instant. These observations are indicative only and are not a sustained CPU/thermal benchmark. Browser JavaScript heap metrics were about 1–3 MiB and exclude WASM linear memory.

The six-direction asset subset occupied 218 MiB (114 files), including roughly 4.9 MiB WASM, 5.1 MiB vendored Bergamot runtime, 432 KiB fonts and icons, and the model assets. The app source says the full collection is approximately 3 GB. A direction's downloaded pack is around 35–36 MiB. Pack size is therefore practical when users install only the directions they need, but the full catalog should not be installed by default.

### Offline, browser and storage results

- **Android localhost, radios off:** passed with the app and packs served from `127.0.0.1:8100`.
- **Cold-cache Android:** cleared only the temporary test origin's browser data, disabled cache and service-worker use, and translated successfully after a blank-origin reload in 4.418 seconds end-to-end (240 ms app-reported inference). Requests observed in Android CDP were local `127.0.0.1` assets; no external host requests were observed.
- **Removable SD serving:** copied the disposable test asset tree to Termux's existing app-specific SD alias (`/storage/FF72-BBDE/Android/data/com.termux/files/nomad-5d1/web`), served it directly from that path on loopback port 8101, cleared browser cache and translated English→Spanish with radios off. End-to-end took 4.028 seconds and app-reported inference was 238 ms. This demonstrates direct file serving from that configured storage path without relocating or copying assets into N.O.M.A.D.'s internal runtime. The test tree was disposable and removed after verification.
- **Mac Chrome over LAN HTTP:** loaded the static app from the Mac's LAN address with external network requests blocked and translated English→Spanish; app-reported latency was 271 ms. This verifies browser/WASM compatibility over ordinary LAN HTTP, not a phone-hosted N.O.M.A.D. route.
- **Browser platform features:** Android Chrome reported `isSecureContext: true` for loopback HTTP, WebAssembly and `LanguageDetector` available, `crossOriginIsolated: false`, and `SharedArrayBuffer` unavailable. The tested single-thread-capable WASM path therefore works without cross-origin isolation. A real LAN origin does not receive localhost's secure-context exception; the tested page nevertheless worked over ordinary LAN HTTP because the app did not require secure-context-only APIs for translation. Browser auto-detection was available, but the measured acceptance used explicit source/target pairs.
- **Optional endpoint noise:** the minimal static test server returned 404s for optional `/api/models` and `/api/version` requests. The app's bundled local catalog/registry fallback still loaded local models and completed translations. A production embedding should eliminate these expected 404s and verify that its asset routing preserves correct JavaScript, WASM, worker, JSON, font and model MIME types.
- **Audio / quality:** not applicable to translation. No human quality panel or corpus benchmark was run; only the six sample outputs were inspected for basic semantic coherence.

## Architecture recommendation for 5D.2

1. Serve a pinned, reviewed translatasm static client from the existing Command Center application; do not start Go or another persistent server.
2. Bundle only the small app shell, Bergamot WASM/runtime, worker code, license notices and an offline language catalog. Install language packs on explicit user request.
3. Keep language packs in the centralized storage configuration, preferably a `Software`/translation-model content location. Allow internal or removable storage selection; serve from the original location and do not silently copy packs to internal storage when a volume is missing.
4. Store installed pack metadata, source/target pair, revision, byte size, checksum where published, license/attribution and availability in the existing SQLite database. Do not store model binaries in SQLite.
5. Download to a temporary file, verify hash/size where upstream provides stable metadata, then atomically activate. Support cancellation, resumable downloads if the source supports range requests, explicit removal and unavailable-volume status.
6. Use English pivot packs only for directions where a direct pack is not included. Explain directionality: EN↔ES requires two direction assets, as do EN↔FR and EN↔DE.
7. Run translation in a browser worker and keep the text on the client. Do not depend on a remote API, CDN, cross-origin isolation, SharedArrayBuffer or online language detector. Expose explicit source/target selectors and optional local/browser detection.
8. Retain llama.cpp only as an optional fallback, never silently switch a translation request to a model prompt.

### Language-pack management proposal

Start with the three tested bidirectional pairs (six directional packs, roughly 218 MiB total), and let users choose individual directions. Display model source, license, exact pack size, installed volume, available capacity and offline availability before installation. A one-way selection should download only that direction. A full language catalog should remain opt-in because the upstream tree is roughly 3 GB. Use a versioned signed or hash-pinned catalog in the N.O.M.A.D. release and preserve old installed packs if update verification fails. When external storage disconnects, keep the pack record and report unavailable; restore it automatically when that same volume returns.

## Risks, limitations and licensing

- Mozilla/Bergamot packs provide broad language support through pivots, but translation quality varies by pair and domain. The assessment did not establish production-quality thresholds.
- translatasm is small and actively changed; pin a commit/release and review upstream changes rather than tracking main. Its default full asset distribution is large.
- License files and model attribution must ship with redistributed software and model packs. translatasm is 0BSD, Bergamot and the tested Mozilla translation models are MPL-2.0, and fonts have their own notices (the tested bundled font is SIL Open Font License). Review each model's license before adding it to the catalog.
- The physical memory data represents Chrome as a whole, not a controlled process-only delta. Thermal behavior, long documents and memory reclamation were not measured.
- Only Android localhost and Mac Chrome on a LAN HTTP origin were directly tested; no phone-hosted LAN integration exists yet.
- The test page had harmless 404s for optional API metadata routes. A future integration must resolve these rather than treating the prototype server behavior as production-ready.
- No primary router configuration was changed. WAN-isolated LAN testing was unnecessary for the client-only offline flow; browser-level external-request blocking and Android radios-off testing were used.

## Candidate references

- [translatasm source and README](https://github.com/Quad4-Software/translatasm)
- [Bergamot Translator](https://github.com/browsermt/bergamot-translator) and its [WebAssembly documentation](https://github.com/browsermt/bergamot-translator/blob/main/wasm/README.md)
- [Mozilla translations models](https://github.com/mozilla/translations); model license discussion: [Mozilla issue 1434](https://github.com/mozilla/translations/issues/1434)
- [Argos Translate](https://github.com/argosopentech/argos-translate)
- [LibreTranslate](https://github.com/LibreTranslate/LibreTranslate)

## Proposed Milestone 5D.2 and effort

Estimated **4–6 engineering days** for a focused first release: pin and package the client/runtime, add protected static asset and model routes, implement language-pack install/update/remove and storage integration, add offline/source integrity tests, then verify macOS and Android. Supporting the complete 60-language catalog, automated quality benchmarking, or interrupted downloads across arbitrary upstream hosts would add roughly 1–2 weeks and should be separately scoped.

**5D.1 exit:** candidate comparison and physical offline compatibility assessment are documented. Its recommendation was implemented in Milestone 5D.2; physical Android verification of that production integration remains deferred to a reviewed follow-up.
