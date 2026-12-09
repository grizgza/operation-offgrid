# Native AI runtime

Milestone 4B adds a native `llama.cpp` backend behind the existing Ollama facade. It keeps the existing React chat, `/api/ollama/chat` request/response and SSE event shapes, and SQLite conversation tables. Docker deployments continue to use their existing Ollama path. An administrator can still configure the existing remote Ollama/OpenAI-compatible backend.

## Runtime and model files

Install the platform `llama.cpp` package separately. The application looks for a fixed executable named `llama-server` in the app-owned `NOMAD_HOME/bin`, the Termux `$PREFIX/bin`, or the process `PATH`; no executable path or shell command is accepted from a browser request. On Termux, the 4A evaluation used `pkg install llama-cpp`.

The Models settings page reuses the upstream model-management page and its existing Docker/remote workflow. In native mode, it adds a pinned GGUF catalog, browser file import, installed model discovery, verification, download progress/cancellation, storage and memory estimates, model selection, context/thread controls, and confirmed removal. No separate Android-only page or inference server is introduced. Files are managed inside the resolved models directory (`NOMAD_HOME/data/models` by default).

The recommended chat model filename is `qwen2.5-1.5b-instruct-q4_k_m.gguf`; the embedding model filename is `nomic-embed-text-v1.5.Q4_K_M.gguf`. The catalog includes Qwen2.5 0.5B, 1.5B, and 3B Instruct Q4_K_M plus Nomic Embed Text v1.5 Q4_K_M. Sources are pinned to upstream Hugging Face revisions. All four catalog models have SHA-256 values enforced on download and are checked for a structurally valid GGUF header. Other compatible GGUF files can be imported. Estimates shown in the UI are estimates, not guarantees; available OS memory and filesystem free space are sampled before operations.

The recommended Moto G Power (2026) profile is one active model, a 512-token context, two CPU threads, CPU-only execution, and a 300-second idle unload. Context, threads, idle time, memory reserve and default model filename can be changed in the existing Models settings page. Bounds are validated server-side. The memory preflight compares current OS-available memory with model file size, a context-scaled estimate and the configurable reserve; it is a conservative estimate, not a device guarantee.

## API and capabilities

- `POST /api/ollama/chat` preserves the established non-stream response and SSE contract. Existing chat/session logic and conversation persistence remain in place.
- Native mode skips Docker-backed RAG query rewrite and retrieval; native production RAG and its routes remain deferred. The Nomic embedding adapter is available through `OllamaService.embed` and the additive authenticated `POST /api/ollama/embeddings` route, which checks that output vectors are 768-dimensional.
- `GET /api/ollama/installed-models` reports local GGUF basenames, file sizes, format, quantization, source/license metadata and loaded state. `GET /api/ollama/runtime-status` reports runtime availability/version, loopback address, health and installed files.
- `GET /api/ollama/native-models` returns catalog, installed files, free memory/storage and transfer jobs. `POST /api/ollama/models` starts a catalog download; `DELETE /api/ollama/models` removes a confirmed managed model. `POST /api/ollama/native-models/import` streams a browser upload into a temporary file, validates it, hashes it, then atomically publishes it. `POST /api/ollama/native-models/verify` recomputes its full SHA-256. `DELETE /api/ollama/native-models/jobs/:id` cancels a download. These endpoints use the existing protected Command Center API and CSRF/origin policy.
- Downloads stream to a `.part` file; supported HTTP range responses resume after cancellation or app restart. They use a single download slot, reject oversize catalog responses and insufficient storage, validate before atomic rename, and preserve incomplete partials for recovery. Checksums are enforced where the pinned catalog provides one. Imports reject path components, unsafe extensions, malformed/truncated GGUF headers, duplicate names and files outside the managed directory. Removal only targets a managed regular file and unloads an active model first. Downloaded weights are data and are never executed.
- Docker and configured remote backend behavior remains separate; the original catalog, install and removal workflow remains active in those modes.
- The inference service binds only to `127.0.0.1:11434` by default. Browser chat continues through the protected Command Center. The runtime does not expose an HTTP listener on the LAN.

## Lifecycle and limits

The web process supervises one `llama-server` child using an argument array, no shell, CPU-only flags, one parallel slot, and no context shifting. A private PID lease prevents a second N.O.M.A.D. process from starting another runtime and allows a later process to identify and stop an orphaned managed llama-server. Startup waits for loopback health and the expected model ID. Model loading and inference are serialized; model switches stop the previous process first. Requests unload the model after the configured idle interval. Provider shutdown handles normal N.O.M.A.D. shutdown and browser restart; crashes are detected and the next request can start a fresh process.

The facade estimates prompt use across every supplied system, user and assistant message, reserves up to 128 generated tokens, and sends the complete messages to the runtime. If the prompt does not fit, it returns an actionable context error; messages are never cut to fit. The server's no-context-shift option prevents the runtime from silently dropping prior context. One model can be resident at a time and one inference operation runs at a time. Cancellation releases the operation slot, after which a new request can run.

Thinking metadata, arbitrary Ollama pull URLs and production RAG are not claimed as native capabilities. Unknown catalog IDs receive an explicit error; users can import a local GGUF instead. Vision, tool calls, multiple resident models, larger contexts and parallel generation remain unverified. Local inference uses no cloud AI service or external runtime asset. Browser uploads need temporary disk space in addition to the final model file; the bounded server upload limit is 4 GiB.

## Native model catalog and management, December 9, 2026

The catalog is pinned to immutable Hugging Face revisions: [Qwen2.5 0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/tree/9217f5db79a29953eb74d5343926648285ec7e67), [Qwen2.5 1.5B](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/tree/91cad51170dc346986eccefdc2dd33a9da36ead9), [Qwen2.5 3B](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/tree/7dabda4d13d513e3e842b20f0d435c732f172cbe), and [Nomic Embed Text v1.5](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF/tree/0188c9bf409793f810680a5a431e7b899c46104c). The 0.5B model is the lightweight option (491,400,032 bytes; Apache-2.0); the 1.5B model is the recommended phone default (1,117,320,736 bytes; Apache-2.0); 3B is the higher-memory option (2,104,932,768 bytes; Qwen Research License); Nomic Embed Text v1.5 is 84,106,624 bytes (Apache-2.0). Catalog SHA-256 checksums are enforced for all four entries. Qwen 3B's checksum `626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d` matches the official pinned Hugging Face `x-linked-etag` response header and the previously measured on-device SHA-256. Metadata stores source revision, source URL, license, digest and verification time. Preserve each model's upstream license and model card; the runtime license does not cover model weights.

The management UI reports file size and estimated memory separately, shows available device memory/storage, warns when estimates exceed available memory, and exposes configurable context length and inference thread count. Initial defaults remain 512 context and two threads. For the tested Moto G Power, 1.5B is recommended; 0.5B is the lower-memory option and 3B is an explicitly higher-memory choice. Imported models are not restricted to this catalog, but must pass structural GGUF validation. This checks the fixed header and first metadata entry; it is not a full tensor-by-tensor parser. Use the **Verify** action for a full SHA-256 integrity digest.

The official-source Nomic download completed in 59 seconds in a disposable test directory. The received file was 84,106,624 bytes and matched SHA-256 `d4e388894e09cf3816e8b0896d81d265b55e7a9fff9ab03fe8bf4ef5e11295ac`. Automated import, invalid-file, cancellation/resume, low-storage, metadata, selection and removal results are recorded in the Milestone 4C verification block below. This is a macOS implementation gate; it has not been deployed to Android.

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

### Milestone 4C macOS verification, December 9, 2026

The model manager is implemented behind the existing Ollama facade and in the existing Models settings page. The unit suite covers structural header checks, resume after interrupted transfer using a fresh manager instance, cancellation retaining a partial, atomic publication, insufficient storage, unsafe local filenames, invalid GGUF and duplicate import. Local import and rediscovery after a fresh manager instance run with a fetcher that throws on any network request, exercising that offline management path. The production suite covers protected catalog access, metadata, multipart import, corrupted import rejection, full-file verification, unsafe deletion rejection, chat with an imported model, selected embedding model, and unloading the active model before deletion. Docker/remote mode keeps the original UI and API behavior. The pinned Nomic official download completed in 59 seconds and matched the expected full-file checksum. The native runtime, model management and browser upload continue to use local processes, disk and loopback; this feature adds no persistent service. Build, typecheck, the full unit suite (10 tests with the optional source-download gate), and all 13 production integration tests passed. Model management has not been deployed to Android; the physical force-kill crash recovery check remains assigned to Milestone 4G.

## Physical Android integration verification, December 8, 2026

The integrated adapter was deployed to the Moto G Power (2026), Android 16, ARM64, in the existing Termux profile. It detected llama.cpp 1.1.1 and used the benchmarked 1,117,320,736-byte Qwen2.5-1.5B-Instruct Q4_K_M model with 512 context, two CPU threads, one parallel slot and CPU-only inference. The existing N.O.M.A.D. chat route/UI completed non-stream and SSE requests, persisted conversation state, recovered after cancellation, and returned HTTP 413 for a prompt that exceeded context capacity. Nomic Embed Text v1.5 returned 768 dimensions. Simultaneous requests serialized; idle unload removed the runtime process and returned available memory close to baseline. Android Chrome completed inference while Wi-Fi and mobile data were disabled.

Runtime health reported `127.0.0.1:11434`; the inference server was not exposed to LAN. Mac Chrome reached chat through the authorized LAN-enabled Command Center at `0.0.0.0:8080`, with authentication disabled. A restart during active generation first exposed that HTTP shutdown could wait on the stream. Signal handling now interrupts the managed inference child before the web server drains connections. The corrected device build returned a shutdown event to the stream and automatically reconnected Chrome. The production suite includes this active-stream shutdown regression. On-device inference used approximately 1.3–1.5 GiB RSS and 103–125% CPU; temperature stayed around 45–49°C with Android thermal status 0. Full physical results and regression checks are in [ANDROID_VERIFICATION_REPORT.md](ANDROID_VERIFICATION_REPORT.md#milestone-4b-native-inference-physical-android-verification).

## Reproduce on macOS

Install `llama.cpp` with `brew install llama.cpp`, and place the two model files above in a disposable `NOMAD_HOME/data/models`. Check the files against the hashes in [MILESTONE_4A_AI_COMPATIBILITY.md](MILESTONE_4A_AI_COMPATIBILITY.md). Start the app with `NOMAD_SERVICE_BACKEND=native`, a private temporary `NOMAD_HOME`, and a loopback-only Command Center. Run the normal migration and seed commands on that temporary profile, then send an authenticated browser request to `/api/ollama/chat`. Use `/api/ollama/embeddings` with model `nomic-embed-text:v1.5` to verify embedding output. Never point this verification at an existing application profile or database.

## Licensing

`llama.cpp` is MIT-licensed. Qwen2.5 0.5B/1.5B and Nomic model files use Apache-2.0 in the pinned repositories; Qwen2.5 3B uses the Qwen Research License. Retain each model card, license and notices with redistributed weights. The app does not bundle or redistribute model files.
