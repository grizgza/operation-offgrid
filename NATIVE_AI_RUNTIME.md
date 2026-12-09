# Native AI runtime

Milestone 4B adds a native `llama.cpp` backend behind the existing Ollama facade. It keeps the existing React chat, `/api/ollama/chat` request/response and SSE event shapes, and SQLite conversation tables. Docker deployments continue to use their existing Ollama path. An administrator can still configure the existing remote Ollama/OpenAI-compatible backend.

## Runtime and model files

Install the platform `llama.cpp` package separately. The application looks for a fixed executable named `llama-server` in the app-owned `NOMAD_HOME/bin`, the Termux `$PREFIX/bin`, or the process `PATH`; no executable path or shell command is accepted from a browser request. On Termux, the 4A evaluation used `pkg install llama-cpp`.

Place verified GGUF files in the resolved models directory (`NOMAD_HOME/data/models` by default). The default model filename is `qwen2.5-1.5b-instruct-q4_k_m.gguf`; the benchmarked embedding filename is `nomic-embed-text-v1.5.Q4_K_M.gguf`. Model files are not downloaded, removed, or modified by this milestone. Settings → AI Assistant → Native llama.cpp Runtime shows the runtime version, current state, local model directory and installed file sizes. The full catalog/download/update manager remains out of scope.

The recommended Moto G Power (2026) profile is one active model, a 512-token context, two CPU threads, CPU-only execution, and a 300-second idle unload. Context, threads, idle time, memory reserve and default model filename can be changed in the existing Models settings page. Bounds are validated server-side. The memory preflight compares current OS-available memory with model file size, a context-scaled estimate and the configurable reserve; it is a conservative estimate, not a device guarantee.

## API and capabilities

- `POST /api/ollama/chat` preserves the established non-stream response and SSE contract. Existing chat/session logic and conversation persistence remain in place.
- Native mode skips Docker-backed RAG query rewrite and retrieval; native production RAG and its routes remain deferred. The Nomic embedding adapter is available through `OllamaService.embed` and the additive authenticated `POST /api/ollama/embeddings` route, which checks that output vectors are 768-dimensional.
- `GET /api/ollama/installed-models` reports local GGUF basenames, file sizes, format and loaded state. `GET /api/ollama/runtime-status` reports runtime availability/version, loopback address, health and installed files.
- Native GGUF download and deletion are explicitly unsupported (HTTP 501); model files must be managed outside the app in this milestone. Docker and configured remote backend behavior remains separate.
- The inference service binds only to `127.0.0.1:11434` by default. Browser chat continues through the protected Command Center. The runtime does not expose an HTTP listener on the LAN.

## Lifecycle and limits

The web process supervises one `llama-server` child using an argument array, no shell, CPU-only flags, one parallel slot, and no context shifting. A private PID lease prevents a second N.O.M.A.D. process from starting another runtime and allows a later process to identify and stop an orphaned managed llama-server. Startup waits for loopback health and the expected model ID. Model loading and inference are serialized; model switches stop the previous process first. Requests unload the model after the configured idle interval. Provider shutdown handles normal N.O.M.A.D. shutdown and browser restart; crashes are detected and the next request can start a fresh process.

The facade estimates prompt use across every supplied system, user and assistant message, reserves up to 128 generated tokens, and sends the complete messages to the runtime. If the prompt does not fit, it returns an actionable context error; messages are never cut to fit. The server's no-context-shift option prevents the runtime from silently dropping prior context. One model can be resident at a time and one inference operation runs at a time. Cancellation releases the operation slot, after which a new request can run.

Thinking metadata, Ollama model pull/delete/show and production RAG are not claimed as native capabilities. Unsupported model-management operations return explicit errors. Vision, tool calls, multiple resident models, larger contexts and parallel generation remain unverified. Local inference uses no cloud AI service or external runtime asset.

## macOS verification, December 8, 2026

The integration was exercised through the built production Command Center using Homebrew `llama.cpp` 1.1.1 on Apple Silicon, with model copies and a temporary SQLite profile outside the repository and outside any user `NOMAD_HOME`:

| Check | Result |
| --- | --- |
| Qwen2.5-1.5B-Instruct Q4_K_M | 1,117,320,736-byte model; cold request including load: 14.2 s; response succeeded |
| Warm SSE chat | First content token about 1.2 s; stream completed |
| Cancellation | Client canceled a stream; a following chat request succeeded |
| Nomic Embed Text v1.5 Q4_K_M | Returned one 768-dimensional vector |
| Listener | `127.0.0.1` only, confirmed with `lsof` |
| Idle unload | Passed with a 1-second test setting |
| macOS available memory | Preflight uses the existing `systeminformation.mem().available` reading; `os.freemem()` alone incorrectly reported only 670 MiB on this cache-heavy macOS host |

The real run loaded local model files and inference requests stayed on loopback; external network connectivity was not disabled on the Mac. Milestone 4A separately verified llama.cpp offline inference on the physical Android device. The production regression suite uses a local mock runtime to test chat contracts, streaming, cancellation/recovery, serialization, embedding dimensions, missing/unsupported models, runtime controls, crash recovery, idle unloading and shutdown without requiring model downloads.

## Physical Android integration verification, December 8, 2026

The integrated adapter was deployed to the Moto G Power (2026), Android 16, ARM64, in the existing Termux profile. It detected llama.cpp 1.1.1 and used the benchmarked 1,117,320,736-byte Qwen2.5-1.5B-Instruct Q4_K_M model with 512 context, two CPU threads, one parallel slot and CPU-only inference. The existing N.O.M.A.D. chat route/UI completed non-stream and SSE requests, persisted conversation state, recovered after cancellation, and returned HTTP 413 for a prompt that exceeded context capacity. Nomic Embed Text v1.5 returned 768 dimensions. Simultaneous requests serialized; idle unload removed the runtime process and returned available memory close to baseline. Android Chrome completed inference while Wi-Fi and mobile data were disabled.

Runtime health reported `127.0.0.1:11434`; the inference server was not exposed to LAN. Mac Chrome reached chat through the authorized LAN-enabled Command Center at `0.0.0.0:8080`, with authentication disabled. A restart during active generation first exposed that HTTP shutdown could wait on the stream. Signal handling now interrupts the managed inference child before the web server drains connections. The corrected device build returned a shutdown event to the stream and automatically reconnected Chrome. The production suite includes this active-stream shutdown regression. On-device inference used approximately 1.3–1.5 GiB RSS and 103–125% CPU; temperature stayed around 45–49°C with Android thermal status 0. Full physical results and regression checks are in [ANDROID_VERIFICATION_REPORT.md](ANDROID_VERIFICATION_REPORT.md#milestone-4b-native-inference-physical-android-verification).

## Reproduce on macOS

Install `llama.cpp` with `brew install llama.cpp`, and place the two model files above in a disposable `NOMAD_HOME/data/models`. Check the files against the hashes in [MILESTONE_4A_AI_COMPATIBILITY.md](MILESTONE_4A_AI_COMPATIBILITY.md). Start the app with `NOMAD_SERVICE_BACKEND=native`, a private temporary `NOMAD_HOME`, and a loopback-only Command Center. Run the normal migration and seed commands on that temporary profile, then send an authenticated browser request to `/api/ollama/chat`. Use `/api/ollama/embeddings` with model `nomic-embed-text:v1.5` to verify embedding output. Never point this verification at an existing application profile or database.

## Licensing

`llama.cpp` is MIT-licensed. Qwen2.5 and Nomic model files are Apache-2.0 in the tested repositories; retain the model card, license and notices with redistributed weights. The app does not bundle or redistribute model files.
