# Milestone 4E — Native AI Inference Remediation

**Development checkout base:** `9c73880`
**Deployed OFFGRID:** `2505363`
**Production llama.cpp:** `1.1.1`, Android AArch64, Clang 21.0.0
**Device:** Moto G Power (2026), Android 16, MediaTek MT6835

## Implemented changes

The deployed release hardens the managed llama.cpp lifecycle and makes local chat completion more predictable. Revision `2505363` is active through the stable production source pointer on the Moto.

- **Lifecycle serialization:** managed start, restart, model selection and shutdown use the same runtime lock. Idle unload callbacks carry a generation/deadline and revalidate both under that lock, preventing an old queued timeout from unloading a model after new work has started.
- **Readiness before reuse:** an existing child PID is no longer treated as sufficient readiness. Reuse waits for the loopback health endpoint and active model registry to agree before submitting inference.
- **No hidden replay:** the native OpenAI-compatible client has retries disabled and a 120-second initial HTTP handshake timeout. In the installed OpenAI SDK, the timeout is cleared once response headers arrive, so it bounds startup/connection stalls while leaving a live streamed generation under explicit client cancellation. This avoids silently replaying local inference after a server error.
- **PocketPal-aligned sampling:** native requests explicitly use temperature `0.7`, top-k `40`, top-p `0.95` and min-p `0.05`, matching the settings the user reported from PocketPal.
- **Concise default prompt:** the general system prompt now favors a direct answer, skips headings for simple questions and uses Markdown only when helpful. This targets the repeated equation heading and explanation pattern without removing the ability to give detailed answers when asked.
- **Reliable stream finalization:** SSE normalization preserves partial trailing text and emits a terminal completion event if an upstream stream closes without one. The chat UI keeps Stop enabled throughout generation and reports loading/prompt-processing versus generation with elapsed time.
- **Structured diagnostics:** runtime status exposes lifecycle phase, PID/uptime, startup/readiness timing, queue wait, first-content delay, request duration, parsed prompt/decode throughput and last exit code/signal when available. Settings now presents these values without exposing prompt or session data.

The existing loopback-only listener, one-request inference slot, installed GGUF files, chat/session storage, embeddings and Ollama-compatible routes are preserved. No Kolibri or unrelated service code was changed.

## Deployment and focused physical verification

Deployment preflight confirmed the production environment file and `NOMAD_HOME=~/nomad-m2b`, the expected active source, healthy HTTP 200, ARM64 Node 24, and the existing SQLite native module. The deployment retained the prior active source and recovery release. The source archive and production build were SHA-256 checked. An initial archive check rejected a macOS `._build` metadata member before the release switch; the build archive was regenerated without those metadata entries and passed validation. No rollback was needed or performed. The supported core stop/start procedure switched the stable pointer to the new source; the existing llama.cpp binary was retained.

The post-deploy checks found:

- App health returned HTTP 200 before and after the release switch. Deployment log recorded SQLite `integrity_check=ok`, zero foreign-key violations, unchanged chat tables, and unchanged hashes for all installed GGUF files. The database contained zero chat sessions and zero messages at deployment time, so there was no existing conversation to open in this database snapshot.
- Both installed chat models (`qwen2.5-1.5b-instruct-q4_k_m.gguf`, `Qwen3-1.7B-Q4_K_M.gguf`) and the Nomic embedding model remained registered and available through the installed-model endpoint. The model files were not modified.
- One automated streamed Qwen2.5 response completed successfully. End-to-end time was **121.9 seconds**, with first visible content at **89.8 seconds**. Runtime diagnostics recorded 52.4 seconds to server readiness, a 79-token prompt, 2.12 prompt-evaluation tokens/sec, and 69.4 seconds inside the request after readiness. The short response was five characters and completed normally. Generation throughput was unavailable from the retained server build's emitted metrics. This does **not** show materially improved responsiveness; latency remains unacceptable.
- One streamed request was disconnected after the SSE handshake. It was rejected once when sent without the session cookie, then accepted with the current session and CSRF token. The accepted disconnect ended with an intentional clean runtime stop; the app stayed healthy. This confirms the client disconnect path and cleanup, but does not verify cancellation after a generated token had appeared.
- With Wi-Fi and mobile data disabled, local app health remained HTTP 200 and one Qwen2.5 streamed response completed. Offline end-to-end time was **131.7 seconds**, with first visible content at **90.6 seconds**. Both radios were restored to their previously enabled state; LAN health returned HTTP 200.
- Runtime diagnostics are available at `/api/ollama/runtime-status`; the Settings UI now presents runtime activity, elapsed time and measured lifecycle/performance fields. The chat UI distinguishes model loading/prompt processing from generation and shows elapsed time. The native engine reports `stopped` after these checks with a clean exit; this is consistent with the preserved idle-unload setting, whose configured value was not changed. The bundled server does not expose all generation counters, so some diagnostic fields remain null.
- A temporary ADB port forward was removed. Kolibri, its runtime and its data were not changed. No production data or recovery artifacts were deleted, and no rollback was performed.

## The reported eight-minute stall

The source has no fixed 480-second request timer or retry interval. The pinned OpenAI SDK defaults were two retries and a 10-minute timeout; the native client now disables retries and bounds only the initial response-header handshake. The previous eight-minute duration is therefore **not attributed to a confirmed timeout**. The post-deploy request confirms that startup and prompt evaluation still consume most of the wait on this device: roughly 52 seconds to readiness and another 38 seconds until the first visible content, with 2.12 prompt-evaluation tokens/sec reported. The single post-deploy sample is not a benchmark series and does not establish a general throughput rate.

The deployed changes correct lifecycle synchronization, stale idle timer handling, readiness checks, hidden retries, request status reporting and stream finalization. They do not solve the underlying low prompt-processing throughput observed in this sample. PocketPal's reported four-second result used a different model and remains an uncontrolled comparison.

## Android engine replacement status

No alternative llama.cpp binary was built or installed. This Mac checkout has no Android NDK, `cmake`, `ninja` or `ndk-build` available, and ADB shell cannot execute as the Termux app user. Building or swapping an ARM64 runtime in production would violate the requested isolated-evaluation sequence. PocketPal's llama.rn/llama.cpp architecture remains a candidate for an isolated comparison, not a production replacement.

## Focused verification

- `npm run typecheck` — passed.
- Production build — passed; existing bundle-size and runtime SVG notices remain.
- Focused Japa tests for Qwen3 non-thinking and stream marker/finalization behavior — 5/5 passed.
- Runtime diagnostic parser tests — 2/2 passed.
- `git diff --check` — passed.
- Development typecheck, production build, and all seven focused tests passed before deployment. The deployed runtime retained llama.cpp `1.1.1`; no engine replacement, model change, setting change, database migration or Kolibri change was made.

Known limitation: inference is still far slower than the acceptance target. The lifecycle, status, retry and cancellation work is deployed, but this milestone cannot claim responsive inference. The Android-optimized llama.cpp candidate remains unvalidated and was intentionally not substituted in this deployment.
