# Milestone 4E — Native AI Inference Remediation

**Development checkout base:** `9c73880`  
**Production OFFGRID:** `f6d878a` (unchanged)  
**Production llama.cpp:** `1.1.1`, Android AArch64, Clang 21.0.0  
**Device:** Moto G Power (2026), Android 16, MediaTek MT6835

## Implemented changes

The development checkout now hardens the managed llama.cpp lifecycle and makes local chat completion more predictable. These changes are not deployed to the Moto.

- **Lifecycle serialization:** managed start, restart, model selection and shutdown use the same runtime lock. Idle unload callbacks carry a generation/deadline and revalidate both under that lock, preventing an old queued timeout from unloading a model after new work has started.
- **Readiness before reuse:** an existing child PID is no longer treated as sufficient readiness. Reuse waits for the loopback health endpoint and active model registry to agree before submitting inference.
- **No hidden replay:** the native OpenAI-compatible client has retries disabled and a 120-second initial HTTP handshake timeout. In the installed OpenAI SDK, the timeout is cleared once response headers arrive, so it bounds startup/connection stalls while leaving a live streamed generation under explicit client cancellation. This avoids silently replaying local inference after a server error.
- **PocketPal-aligned sampling:** native requests explicitly use temperature `0.7`, top-k `40`, top-p `0.95` and min-p `0.05`, matching the settings the user reported from PocketPal.
- **Concise default prompt:** the general system prompt now favors a direct answer, skips headings for simple questions and uses Markdown only when helpful. This targets the repeated equation heading and explanation pattern without removing the ability to give detailed answers when asked.
- **Reliable stream finalization:** SSE normalization preserves partial trailing text and emits a terminal completion event if an upstream stream closes without one. The chat UI keeps Stop enabled throughout generation and reports loading/prompt-processing versus generation with elapsed time.
- **Structured diagnostics:** runtime status exposes lifecycle phase, PID/uptime, startup/readiness timing, queue wait, first-content delay, request duration, parsed prompt/decode throughput and last exit code/signal when available. Settings now presents these values without exposing prompt or session data.

The existing loopback-only listener, one-request inference slot, installed GGUF files, chat/session storage, embeddings and Ollama-compatible routes are preserved. No Kolibri or unrelated service code was changed.

## The reported eight-minute stall

The source has no fixed 480-second request timer or retry interval. The pinned OpenAI SDK defaults were two retries and a 10-minute timeout; the native client now disables retries and bounds only the initial response-header handshake. That default does not explain a repeatable eight-minute generation after SSE headers have arrived, because the SDK clears its timer at that point. The 480-second duration is therefore **not attributed to a confirmed timeout**.

The user asked that baseline prompting stop. No further baseline prompt was submitted after that instruction. No post-change throughput result is claimed, and no single device-side cause is presented as proven. The changes above address confirmed lifecycle, retry, prompt-style and stream-completion weaknesses; device throughput still requires validation against an isolated Android build before a production deployment request.

## Android engine replacement status

No alternative llama.cpp binary was built or installed. This Mac checkout has no Android NDK, `cmake`, `ninja` or `ndk-build` available, and ADB shell cannot execute as the Termux app user. Building or swapping an ARM64 runtime in production would violate the requested isolated-evaluation sequence. PocketPal's llama.rn/llama.cpp architecture remains a candidate for an isolated comparison, not a production replacement.

## Focused verification

- `npm run typecheck` — passed.
- Production build — passed; existing bundle-size and runtime SVG notices remain.
- Focused Japa tests for Qwen3 non-thinking and stream marker/finalization behavior — 5/5 passed.
- Runtime diagnostic parser tests — 2/2 passed.
- `git diff --check` — passed.
- The supported production endpoint was observed running the existing native runtime during this work. A temporary USB ADB forward used for read-only status and active-slot inspection was removed. A no-session chat stream was cancelled immediately when the user directed that baseline benchmarking stop; it did not create a conversation.

No production deployment, backend replacement, model change, setting change, rollback or data migration was performed. Production remains OFFGRID `f6d878a` with its existing llama.cpp runtime and user data.

## Next engineering step

Prepare a reproducible, isolated Termux/Android ARM64 llama.cpp build and compare it with the existing sidecar using the same installed GGUFs, with build flags, CPU features, batch/context settings and memory impact recorded. Only request production deployment approval after that candidate demonstrates materially better performance and reliable lifecycle behavior without affecting the current runtime or user data.
