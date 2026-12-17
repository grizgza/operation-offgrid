# Milestone 4E.3 — Optimized Android Inference Candidate

**Status: candidate implemented and physically verified in isolation; production replacement awaits explicit approval.**

Production remains on OFFGRID `2505363` and its existing llama.cpp runtime. No production inference binary, application settings, database, model, conversation, embedding, or preference was changed.

## Implemented candidate

Built llama.cpp `v1.2.0` (source commit `7b923e60af99239b876f33c192b736623ab573cf`) for Android `arm64-v8a`, API 28+, using the Android NDK and the release's KleidiAI CPU kernels. The candidate uses runtime CPU-feature dispatch; the build does not force an ISA with a global `-march`. The Moto's eight-core CPU reports six Cortex-A55 cores and two Cortex-A76 cores, and supports the ARM dot-product extension. GPU/NPU backends were not enabled.

The candidate was installed in Termux's isolated `~/nomad-ai-candidate-v120` directory and bound only to `127.0.0.1:11501`. It read the existing production GGUF files in place; it did not copy, rewrite, or download any model. A temporary ADB forward was used for host-side test requests and removed at closeout. The candidate is stopped; the separate candidate executable is retained on-device for review. Production's managed `llama-server` remains untouched.

The candidate exposes the OpenAI-compatible `/v1/models`, `/v1/chat/completions`, `/v1/embeddings`, and `/health` endpoints used by the existing OFFGRID adapter. It reports the exact GGUF basename through `--alias`, which satisfies OFFGRID's model readiness check. Thus a server binary replacement can preserve the existing app/API boundary; the existing 300-second OFFGRID idle-unload supervisor remains responsible for process residency after an approved adoption. No change to that production lifecycle was made here.

One integration correction was necessary: llama.cpp 1.2 changed its server timing log from counting generated `runs` to generated `tokens`. The runtime diagnostic parser now supports both formats, retaining compatibility with the deployed 1.1.x output. A focused regression test covers the 1.2 format.

## Reproducible build

Build host used Apple Silicon macOS with:

- CMake 4.5.1
- Ninja 1.13.2
- Android NDK 30.0.16248370; NDK Clang 21.0.0
- Android ABI `arm64-v8a`, minimum platform API 28
- llama.cpp commit `7b923e60af99239b876f33c192b736623ab573cf`
- KleidiAI `v1.32.0`, archive hash pinned by the upstream llama.cpp CMake source

The checked-in [`scripts/build-android-llama-candidate.sh`](../scripts/build-android-llama-candidate.sh) requires the pinned source checkout and installed NDK, builds Release/static CPU artifacts, enables KleidiAI, and stages `llama-server`, `llama-cli`, and `llama-bench`. Example:

```sh
git clone --depth 1 --branch v1.2.0 https://github.com/ggml-org/llama.cpp /private/tmp/llama.cpp-v1.2.0
ANDROID_NDK_HOME=/opt/homebrew/share/android-ndk \
LLAMA_CPP_SRC=/private/tmp/llama.cpp-v1.2.0 \
LLAMA_BUILD_DIR=/private/tmp/llama.cpp-v1.2.0/build-android-arm64 \
LLAMA_INSTALL_DIR=/private/tmp/llama.cpp-v1.2.0/install-android-arm64 \
bash scripts/build-android-llama-candidate.sh
```

Build options include `GGML_CPU_KLEIDIAI=ON`, `GGML_NATIVE=OFF`, OpenMP off, static linking, and no OpenSSL/CURL dependency. Runtime CPU dispatch chooses kernels supported by the actual processor. The resulting `llama-server` is a stripped AArch64 PIE with only Android system-library dependencies (`libc`, `libm`, `libdl`).

llama.cpp is MIT-licensed. KleidiAI is included under its upstream Apache-2.0/BSD-3-Clause license set; a production package must retain the corresponding notices and licenses alongside the executable.

Candidate `llama-server` SHA-256: `f7895ad85ae9c0f3454b726a7a7db00bb79afea0c49f417443199ccef4e4067d` (13 MiB). `llama-cli`: `8c091b201da674d39265e71c076b15e6ce7f13117548d7ebdc553e583148ed0d`. `llama-bench`: `58b016138dc958cb34f133e3747c17d4c207e3ded4fb148bb0ac710b1edf94d0`.

The Termux-only [`scripts/run-android-llama-candidate.sh`](../scripts/run-android-llama-candidate.sh) stages the verified server under the isolated candidate directory, reuses the existing environment only to locate model files, refuses a conflicting candidate port or active managed runtime, fixes host to loopback, pins the exposed model alias, and takes a model kind and thread counts as arguments. Its default is one inference thread and one batch thread based on the measured device result.

## Physical Moto verification

All engine checks used the Moto G Power (2026), Android 16, Termux, and existing local model files. Requests were short and bounded. llama.cpp server logs and response usage fields supplied the engine timings; no prompt or conversation data was added to the report.

| Candidate check | Result |
| --- | --- |
| Model loading/readiness | Qwen2.5 and Qwen3 reached `model loaded` and loopback `/health` HTTP 200. First observed Qwen3 load/readiness was about 7.35 s; a later same-model reload was about 5.84 s. These are observed loads with OS file-cache state not controlled, not clean-storage cold-start guarantees. |
| Model identity | `/v1/models` returned the requested exact GGUF basename as both model ID and alias, matching the OFFGRID readiness contract. |
| Qwen2.5 warm arithmetic | 38 prompt tokens, 2 completion tokens; 6.08 s total, first visible text at 5.88 s; prompt 6.48 tokens/s, decode 4.95 tokens/s. |
| Qwen2.5 short multi-token response | 40 prompt tokens, 6 completion tokens; 4.12 s total, first visible text at 3.11 s; prompt 6.46 tokens/s, decode 4.94 tokens/s. The model's returned sequence did not satisfy the requested ordering, so this is timing evidence only, not an answer-quality pass. |
| Qwen3 with thinking disabled | `chat_template_kwargs.enable_thinking=false` was accepted. Arithmetic: 42 prompt/2 completion tokens, 7.27 s total, first visible at 7.04 s; prompt 5.98 tokens/s, decode 4.48 tokens/s. A six-token response took 5.16 s, with about 5.96 prompt tokens/s and 5.39 decode tokens/s. No separate reasoning delta was emitted in these requests. |
| Thread choice | On-device `llama-bench`, Qwen2.5 Q4_K_M, prompt 23/generation 10, one repetition: **1 thread** measured 6.44 prompt and 5.03 generation tokens/s; **2 threads** measured 8.44 prompt but only 0.65 generation tokens/s. A 4-thread run measured 1.12 prompt tokens/s and was interrupted before generation completed because it was taking too long. One inference thread was selected for this device candidate. This is a targeted candidate tuning run, not a new production baseline series. |
| Warm reuse | Multiple requests were served by the same candidate server process and loaded model. Timing logs showed no intervening model reload. |
| Cancellation | Closing a streamed Qwen3 request after its first content delta caused the server to log task cancellation and slot release. The same process returned HTTP 200 from `/health` afterward. |
| Embeddings | Existing Nomic Embed Text v1.5 GGUF returned HTTP 200 with a 768-dimensional finite vector from `/v1/embeddings`. |
| Offline | With Moto Wi-Fi disabled and mobile-data service disable invoked, a local forwarded request to the phone's loopback candidate returned HTTP 200 and answer `4` in 3.95 s. Wi-Fi and mobile data were restored to their original enabled preferences; the Moto rejoined its original Wi-Fi network. No internet request or model download was part of inference. |
| API privacy | The candidate listened on `127.0.0.1` only. The temporary ADB forward was removed. No duplicate candidate server or benchmark process remained at closeout. |
| Existing app | The production LAN `/api/health` endpoint returned HTTP 200 after candidate shutdown. The production application revision and runtime were not replaced. |

KleidiAI did not accelerate every model tensor type: the Nomic load log noted no KleidiAI kernel for `q5_K`, while embeddings still completed normally. The candidate is CPU-only and does not demonstrate GPU/NPU acceleration.

## Performance conclusion

The candidate is a substantial implementation improvement over the last deployed observation: the prior Qwen2.5 request took 121.9 s, reported 2.12 prompt tokens/s and spent 52.4 s starting the server; this candidate completed a directly comparable short Qwen2.5 arithmetic request in 6.08 s with 6.48 prompt tokens/s and about 5 tokens/s decode. That is roughly 20x lower elapsed time for these individual observations, not a controlled statistical claim. Observed model readiness fell to roughly 6–7 s, but file-cache state was not isolated.

The candidate does **not** consistently meet the five-second arithmetic target: one Qwen2.5 and one Qwen3 online arithmetic sample exceeded it; a Qwen3 offline sample and the short multi-token Qwen2.5 request were below it. It also does not explain the user's reported approximately four-second PocketPal result. PocketPal's reported result used Qwen3.5-2B, whereas the on-device OFFGRID candidate used Qwen2.5-1.5B and Qwen3-1.7B. The comparisons are not model-equivalent.

PocketPal's public source uses `llama.rn` (a native llama.cpp binding) and its current public release notes cite llama.rn `0.13.0-rc.11` / llama.cpp b12292. PocketPal can use CPU inference and advertises device-specific acceleration paths, including Adreno OpenCL and Qualcomm Hexagon; those Snapdragon paths do not apply to this MediaTek Moto. The architecture supports an in-process binding, but this candidate deliberately retains OFFGRID's supervised loopback server and Ollama-compatible facade to preserve the existing app, embedding and API contracts. The public llama.cpp v1.2.0 source includes `qwen35` architecture support, but Qwen3.5-2B was not present in OFFGRID's model directory, so that model's Android execution is not physically verified.

## Validation commands and scope

- `bash -n scripts/build-android-llama-candidate.sh scripts/run-android-llama-candidate.sh` — passed.
- `npm --prefix admin run typecheck` — passed.
- `npm --prefix admin run build` — passed. Existing Vite warnings about topographic SVG runtime resolution and large chunks remain.
- `node --test admin/tests/production/ai-runtime-diagnostics.test.mjs` — 3/3 passed, including old and new server timing formats.
- Physical candidate model loading, API identity, chat/stream, cancellation, embedding, offline inference and loopback checks — passed as recorded above.

This did not run a full OFFGRID-to-candidate managed service acceptance, Android Chrome UI verification, Qwen3.5 model download/test, or a production replacement. Those are intentionally gated on review and production-deployment approval.

## Deployment proposal

No deployment was made. After the user approves replacement, stage the checksum-verified candidate binary in a fresh release, preserve the current binary and rollback artifacts, set the existing native inference thread preference to **1 only if the user approves that preference change**, and use OFFGRID's existing managed service lifecycle and health/model-ID readiness checks. Validate the exact active model, one warm stream, cancellation, embeddings, offline operation, and idle unload through the normal OFFGRID interface before retaining the new runtime. Do not replace or delete the existing model files or recovery resources. The current one-thread setting is an empirically better candidate on this hybrid CPU, but the performance result is not a guarantee for longer prompts or other models.

## References

- [llama.cpp v1.2.0 release](https://github.com/ggml-org/llama.cpp/releases/tag/v1.2.0)
- [llama.cpp Android build guidance at the pinned commit](https://github.com/ggml-org/llama.cpp/blob/7b923e60af99239b876f33c192b736623ab573cf/docs/build.md)
- [PocketPal AI v1.25.1 release notes](https://github.com/a-ghorbani/pocketpal-ai/releases/tag/v1.25.1)
- [PocketPal Android Gradle configuration](https://github.com/a-ghorbani/pocketpal-ai/blob/main/android/app/build.gradle)
- [llama.rn repository](https://github.com/mybigday/llama.rn)
