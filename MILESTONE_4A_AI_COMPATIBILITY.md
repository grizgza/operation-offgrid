# Milestone 4A: AI compatibility audit

Audit date: 2026-12-08. Repository baseline: `modernize-termux` at `03f5c4c`. Upstream baseline: Project N.O.M.A.D. stable `v1.35.2`. This report is the compatibility gate for Milestone 4 production work. It records the current fork, the upstream feature baseline, Android/Termux constraints, and migration requirements. No AI production implementation was started as part of this audit.

## Findings

The fork retains the original React chat and model-management experience, Adonis API routes, OpenAI SDK-based chat adapter, SQLite conversation records, and RAG ingestion/search code. Its AI runtime is not yet native: local inference, model lifecycle, vector storage, and parts of ingestion depend on Docker-managed Ollama, Qdrant, and Redis/BullMQ. The native Termux service manager currently has no Ollama or Qdrant adapter. The existing `OllamaService` already speaks OpenAI-compatible chat and embeddings in addition to Ollama endpoints, making a fixed local `llama.cpp` server behind that service the lowest-disruption inference path.

The compatibility boundary must cover more than chat generation. `llama-server` provides useful OpenAI-compatible routes, but it is not an Ollama replacement for model pulls/deletion/show/tags, all model metadata, or every thinking/context parameter. Those capabilities need a native backend adapter while retaining the current frontend and `/api/ollama/*` contracts. RAG also needs a native vector-storage implementation and safe extraction adapters before the feature can be called native end-to-end.

## Source inventory

### Frontend and workflows

- Chat page and components: `admin/inertia/pages/chat.tsx`; `admin/inertia/components/chat/ChatInterface.tsx`, `ChatSidebar.tsx`, `ChatMessageBubble.tsx`, `ChatModal.tsx`, `ChatButton.tsx`, `ChatAssistantAvatar.tsx`, and `KnowledgeBaseModal.tsx`.
- Chat supports session history, create/select/rename/delete, clear-all confirmation, model selection, suggestions, optimistic message display, streamed and non-streamed responses, thinking/reasoning display, abortable streaming, Markdown/GFM rendering, and knowledge-base entry points. Session and message state is served by the API and persisted by the backend.
- Model settings: `admin/inertia/pages/settings/models.tsx`; download/job UI in `ActiveModelDownloads.tsx` and `ActiveEmbedJobs.tsx`; hooks `useOllamaModelDownloads.ts` and `useEmbedJobs.ts`; request wrappers in `admin/inertia/lib/api.ts`. The page manages available/installed models, search/filter, install/delete, download progress/cancellation, chat suggestions, assistant name, Flash Attention, and a remote OpenAI-compatible/Ollama URL with connection testing.
- Knowledge-base UI supports multi-file upload (up to five in the current UI), processing status, listing/deletion, directory sync, and failed-job cleanup. The current fork does not expose upstream collection grouping and per-file active/inactive toggles.
- Relevant current setting keys include `chat.suggestionsEnabled`, `chat.lastModel`, `rag.docsEmbedded`, `ai.assistantCustomName`, `ai.remoteOllamaUrl`, and `ai.ollamaFlashAttention`. Do not treat settings present only in newer upstream code as implemented in this fork.

### API and contracts

| Surface | Current route(s) | Existing behavior/contract to preserve |
| --- | --- | --- |
| Chat | `POST /api/ollama/chat` | Accepts `{model, messages:[{role,content}], stream?, sessionId?}`. Non-stream response is `{message:{content,thinking?},done,model}`. Streaming is SSE `text/event-stream` with `data:` JSON events containing `{message:{content,thinking?},done}`; errors use `{error:true}`. |
| Sessions | `GET/POST /api/chat/sessions`, `DELETE /api/chat/sessions/all`, `GET/PUT/DELETE /api/chat/sessions/:id`, `POST /api/chat/sessions/:id/messages` | Session list/detail/create/update/delete and message creation. List fields include `id,title,model,timestamp,lastMessage`; details include ordered messages with `id,role,content,timestamp`. |
| Suggestions | `GET /api/chat/suggestions` | Provides suggestions consumed by the existing chat UI. |
| Model catalog and install | `GET/POST/DELETE /api/ollama/models`, `GET /api/ollama/installed-models` | Catalog search/filter/pagination and recommended listing; install and delete; installed model names, sizes, digests and details. Download is asynchronous, reports progress through the existing Transmit/BullMQ path and supports cancellation. |
| Remote backend | `POST /api/ollama/configure-remote`, `GET /api/ollama/remote-status` | Validates a remote `/v1/models` endpoint, persists the configured URL, and reports connection state. Current implementation also has Docker lifecycle side effects that need separation from native mode. |
| Knowledge base | `POST /api/rag/upload`, `GET/DELETE /api/rag/files`, `GET /api/rag/active-jobs`, `GET/DELETE /api/rag/failed-jobs`, `GET /api/rag/job-status`, `POST /api/rag/sync` | Upload, list/remove, sync, and monitor embedding jobs. Preserve established payloads and job semantics for existing clients. |

The chat persistence schema is `chat_sessions(id,title,model,created_at,updated_at)` and `chat_messages(id,session_id,role,content,created_at,updated_at)` with message-to-session cascade behavior. Conversation text currently lives in the existing SQLite database. Model files live in Ollama-managed storage; uploaded source files are under the runtime uploads path; chunks, embeddings, and their payloads live in Qdrant; job and progress state uses Redis/BullMQ. These are separate stores and all must be accounted for in backup, update, rollback, and migration design.

### Backend services and runtime assumptions

- `admin/app/services/ollama_service.ts` is already a partial compatibility facade. It uses the OpenAI SDK for `/v1/chat/completions`, streaming, and `/v1/embeddings`; it tries Ollama `/api/tags`, `/api/embed`, `/api/show`, `/api/delete`, and `/api/pull` where applicable. It extracts native `thinking` deltas and inline `<think>` sections. The controller adds the default system prompt, query rewrite, and RAG context before invoking it.
- `admin/app/services/rag_service.ts` embeds and chunks documents, uses a fixed Qdrant collection (`nomad_knowledge_base`) with 768-dimensional vectors and `nomic-embed-text:v1.5`, and stores source/chunk/date/article payloads. `EmbedFileJob` checks Docker service URLs for both Ollama and Qdrant. Work is queued with Redis/BullMQ.
- `determineFileType` recognizes images (`jpg/jpeg/png/gif/bmp/tiff/webp`), PDF, text-like (`txt/md/docx/rtf`), EPUB, and ZIM. Processing uses OCR, PDF text/OCR, EPUB/archive parsing, and ZIM article extraction. The ZIM path depends on `@openzim/libzim`; the project’s physical Termux verification found that native binding unavailable. The already-integrated local Kiwix service is a candidate source for local ZIM article extraction, subject to a bounded, tested adapter.
- `admin/app/services/docker_service.ts` and `ServiceSeeder` define Docker images, commands, port bindings, volumes, dependencies, health and resource handling. Ollama (`ollama/ollama:0.18.1`) stores models under its container volume and depends on Qdrant (`qdrant/qdrant:v1.16`); Qdrant stores vectors in its own volume. `system_service.ts` and GPU setup contain Docker/container assumptions including device passthrough. The native `service_manager.ts` currently implements Kiwix; other optional services are reported unsupported.
- Runtime configuration in `admin/config/runtime.ts` resolves the existing `NOMAD_HOME`, SQLite database, uploads and related persistent paths. Native AI must use these existing resolved paths and must not relocate or reset them.

## Feature parity matrix

Categories: **1** reuse unchanged; **2** reuse with minor modifications; **3** adapt through a native backend compatibility layer; **4** replace an Android/Termux-incompatible component; **5** defer or capability-gate because of physical hardware limits. A row can have more than one disposition where the interface is retained but its backend changes.

| Feature/component | Current baseline and disposition | Milestone 4A recommendation / parity gate |
| --- | --- | --- |
| Chat React UI, Markdown, history/sidebar, suggestions | **1** | Keep the existing components, styling, keyboard/mobile behavior and user workflows. Change only if an independently verified upstream parity feature requires it. |
| Chat/session API and SQLite records | **1** | Keep route shapes and session/message schema. Add contract tests against both stream and non-stream paths; do not make engine-specific payloads leak into React. |
| Streaming and cancellation | **2** | Retain SSE and existing abort behavior. Verify clean cancellation, disconnect handling, partial output and worker shutdown with the native adapter. |
| Model selection UI and `/api/ollama/*` façade | **2/3** | Preserve route and UI compatibility. Add an engine/capability-aware service behind the existing facade; map GGUF identity and metadata without pretending unsupported Ollama operations exist. |
| Model download/install/delete | **2/3** | 4C reuses the original Models page and Docker/remote workflow; the native adapter supplies pinned GGUF download/import, bounded storage checks, progress/cancel/resume, integrity validation, atomic publication and active-model-safe removal. The physical Android upload, active removal, restart persistence, offline operation and service regressions are recorded in the completed 4C report. |
| Native inference | **3/4** | Add a fixed-path, fixed-argument Termux process adapter for `llama-server`; no user-provided executable or shell string. Keep the web process as the sole supervisor and use local loopback binding by default. |
| RAG chat/retrieval and embeddings | **3/4** | Preserve controller-level RAG workflow and embedding API behind interfaces. Replace Docker service discovery with native capabilities. Evaluate a no-extra-daemon persistent vector store; retain collection IDs, vectors, dimensions, document/chunk IDs and complete payload metadata during migration. |
| RAG files/jobs UI and routes | **1/2** | Keep upload/list/remove/sync/job contracts. Reimplement the queue backend with existing Redis if resource/operations fit, or a durable SQLite-backed job mechanism; retain observable progress, failure and retry semantics. |
| PDF, text, image and EPUB ingestion | **2/4** | Preserve supported formats and safe limits. Validate every parser/OCR dependency under Bionic/Termux; substitute incompatible native modules only behind the ingestion service contract. |
| ZIM ingestion | **3/4** | Replace unavailable `@openzim/libzim` binding with a bounded adapter to the existing local Kiwix service if article metadata/text parity is demonstrated. Do not read arbitrary URLs or spawn caller-controlled commands. |
| Docker service catalog, health, logs, GPU/container controls | **4** | Keep stored legacy service records and Docker mode for existing compatible installations. In native Termux, use capability/status reporting and fixed process health checks; defer Docker-only controls, NVIDIA/AMD passthrough, and container resource panels. |
| Newer upstream controls: response style, context window, thinking defaults, task model, relevance threshold/check | **2/3/5** | Audit each against current engine support and reproduce upstream settings/API/UI where feasible. Treat unsupported sampler/context/vision features as capabilities rather than silently accepting no-op settings. |
| Upstream knowledge-base per-file enablement and collections | **2/3** | Bring forward the upstream workflow only with a persisted migration for current single-collection Qdrant payloads and reliable rollback. |
| Vision/image chat | **3/5** | Preserve upstream workflow/API compatibility if desired, but capability-gate on model metadata and memory. Defer broad vision inference on the verified low-memory phone until a quantized model and resource envelope pass physical testing. |
| Large models, large corpora, OCR-heavy indexing and concurrent inference | **5** | Offer clear capability/resource warnings, storage preflight, bounded concurrency and cancellation. Do not imply all upstream model sizes are practical on every Android device. |

### Milestone 4B disposition

The 4B implementation applies these dispositions without changing the baseline table: chat UI and conversation persistence remain **1**; chat/SSE and cancellation use **2**; the Ollama facade maps native GGUF chat, local file metadata, lifecycle and embeddings through **3**. Docker and configured remote backends remain available. Native model installation/deletion, Qdrant/RAG, ingestion jobs, vision, tool calls and large-context Android workloads remain deferred/capability-gated; no existing UI workflow or database schema was removed or rewritten.

## Upstream feature baseline

The source baseline is the current fork plus official Project N.O.M.A.D. stable `v1.35.2`, not a fresh rewrite. The release notes and tagged source add or describe features beyond this fork, including image attachments/model vision capability, source/date citations, context-window budgeting, response-style profiles, structured task calls for titles/chips/query rewriting, optional retrieval/relevance checks, task-model configuration, per-file knowledge-base enablement/collections, and model thinking controls. Each is a parity item to account for before its area is declared complete; Android hardware may change availability, not erase the feature from the parity record.

## Native inference adapter assessment

**Recommendation: retain Ollama API compatibility at the application boundary, and evaluate `llama.cpp`/`llama-server` as the native inference engine.** This is likely the smallest frontend change because the existing `OllamaService` already uses OpenAI-compatible chat and embeddings and already has fallbacks from Ollama tags/embed endpoints to `/v1/models` and `/v1/embeddings`. The current UI can continue to address the existing Adonis routes.

Compatibility is not complete out of the box. `llama-server` documents OpenAI-compatible `/v1/models`, `/v1/chat/completions` (including streaming), and `/v1/embeddings`; it does not promise Ollama `/api/pull`, `/api/delete`, `/api/show`, `/api/tags`, `/api/embed` shapes or full parameter parity. Implement explicit backend methods and capability metadata for model discovery, GGUF install/remove, context limits, thinking/reasoning, embeddings and vision. Map them into the existing application contracts, with clear unsupported responses where behavior cannot be matched. Preserve native Ollama support for Docker deployments and remote Ollama/OpenAI-compatible mode.

The upstream `llama.cpp` Android documentation covers Termux builds and Android ARM64/NDK configurations. This demonstrates a viable technical route, not proven performance on every phone. Prefer CPU-first ARM64, bounded parallelism, memory/storage preflight, and quantized models. Benchmark on the actual target before selecting default model sizes. The previously verified Moto G Power (2026) has 7.48 GB physical RAM, but available memory varied; treat 1B/3B-class quantized models as initial candidates and defer larger models, vision and heavy concurrent RAG until measured. These are engineering estimates, not a universal compatibility promise.

For vectors, preserve Qdrant-backed behavior where Docker remains available. For Termux, compare an in-process/on-disk option against the current vector/search contract, storage growth and backup behavior. Do not choose a native SQLite extension until its Android ABI/build/installability is verified. A migration must preserve vector values and dimensions, stable point IDs, document source, chunk ordering, article/date metadata, active state and retrieval scoring behavior. The existing database and uploads must remain intact through conversion and rollback.

## Security, licensing and acceptance gates

- Bind inference and any local vector endpoint to loopback; expose them only through the authenticated/authorized Command Center. Keep CSRF/origin/host checks on mutations and validate remote backend URLs against SSRF, redirect, credential-leak and LAN policy risks.
- Use only fixed application-owned executable paths and argument arrays. Downloads require trusted source policy, checksums/signatures where available, size/disk limits, temporary staging, validation and atomic promotion. Do not accept archive traversal or symlinks escaping the chosen model directory.
- Keep each upstream project’s license notices and model-specific license/usage terms with its downloaded artifact metadata. llama.cpp code licensing does not grant rights to model weights. Users remain responsible for supplying/accepting model weights and terms where required.
- Acceptance must include route contract tests, SSE and abort tests, session persistence, model list/install failure recovery, embedding parity, retrieval fixtures, parser limits, database/vector migration and rollback, offline operation, restart behavior, auth/LAN enforcement, and physical CPU/RAM/storage measurements. Compare representative prompts and retrieval results with the Docker baseline before switching any existing profile.

## References

- [Project N.O.M.A.D. stable releases](https://github.com/Crosstalk-Solutions/project-nomad/releases) and [v1.35.2 release](https://github.com/Crosstalk-Solutions/project-nomad/releases/tag/v1.35.2)
- Tagged upstream implementation: [`ollama_service.ts`](https://github.com/Crosstalk-Solutions/project-nomad/blob/v1.35.2/admin/app/services/ollama_service.ts), [`rag_service.ts`](https://github.com/Crosstalk-Solutions/project-nomad/blob/v1.35.2/admin/app/services/rag_service.ts), [`embed_file_job.ts`](https://github.com/Crosstalk-Solutions/project-nomad/blob/v1.35.2/admin/app/jobs/embed_file_job.ts), [`models.tsx`](https://github.com/Crosstalk-Solutions/project-nomad/blob/v1.35.2/admin/inertia/pages/settings/models.tsx), [`routes.ts`](https://github.com/Crosstalk-Solutions/project-nomad/blob/v1.35.2/admin/start/routes.ts)
- [`llama.cpp` Android/Termux build documentation](https://github.com/ggml-org/llama.cpp/blob/master/docs/android.md) and [`llama-server` API documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)
- [Ollama API documentation](https://github.com/ollama/ollama/blob/main/docs/api.md) and the tested [Ollama v0.40.21 release](https://github.com/ollama/ollama/releases/tag/v0.40.21)
- Tested model cards and license metadata: [Qwen2.5 0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF), [Qwen2.5 1.5B](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF), [Qwen2.5 3B](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF), and [Nomic Embed Text v1.5](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF)
- Fork source reviewed: `admin/inertia/components/chat/`, `admin/inertia/pages/{chat,settings/models}.tsx`, `admin/inertia/lib/api.ts`, `admin/start/routes.ts`, `admin/app/{controllers,services,jobs,models}`, `admin/config/runtime.ts`, `admin/database/`, and `admin/app/utils/fs.ts`.

## Milestone 4A disposition

**Audit complete; production implementation not started.** The recommended direction is to preserve the upstream UI, visual design, workflows, database and API contracts; introduce native adapters behind existing services; keep Docker mode functional for legacy environments; and capability-gate device-limited features. No AI source, runtime profile, database, downloaded content or model data was changed by this audit.

## Milestone 4A.2 physical runtime evaluation

Evaluation date: 2026-12-08. Device: connected Moto G Power (2026), Android 16/API 36, Termux 0.118.3 (F-Droid), AArch64/ARM64. The 4A.1 audit was committed first as `3c53996`. This milestone evaluated packages and models in Termux's separate `$HOME/nomad-ai-benchmark` directory. It did not change `NOMAD_HOME`, `NOMAD_ENV_FILE`, the Android runtime profile, the application database, existing credentials, Kiwix content, PMTiles archives, or base assets. The two radios were temporarily disabled for the offline check and restored to their original enabled state. The authorized Command Center policy (LAN enabled, authentication disabled) was left unchanged.

### Physical device and installed runtime

| Measurement | Result |
| --- | --- |
| Physical RAM | 7,842,348 kB (about 7.48 GiB) |
| CPU | 8 ARM64 cores: 6 Cortex-A55 plus 2 Cortex-A76; NEON available |
| Storage | `/data` 107 GiB total; 72 GiB free after the benchmark files and Termux packages were installed |
| Available RAM before individual model runs | Varied from about 2.7 to 3.8 GiB with background services and memory reclaim |
| Termux native packages | `llama-cpp` 1.1.1-1 (23,660 kB installed); `ollama` 0.40.21 (63,692 kB); `libandroid-spawn` 0.3 (96 kB) |
| Package change | 22.2 MB downloaded; no package upgrades or removals |
| llama.cpp build | `llama-server` 1.1.1, Clang 21.0.0, Android AArch64 |

The Termux package build ran natively on the phone. The Ollama Termux package also ran natively; its model runner identified itself as `llamacpp`. No root, Docker, proot, persistent helper, or model-serving LAN listener was used. The temporary inference endpoints were `127.0.0.1:18180`, `127.0.0.1:18181` and `127.0.0.1:18182`. Socket inspection confirmed loopback binding. After each benchmark, the temporary servers were stopped; final process inspection showed only the pre-existing Command Center, worker, Redis and Kiwix processes.

### Model sizes, provenance and measured results

The GGUF files were downloaded from the authors' Hugging Face repositories while the device was online, hashed on-device, and then used for offline tests. File sizes below are exact decimal bytes. Qwen2.5 0.5B/1.5B and Nomic Embed Text v1.5 publish Apache-2.0 model licenses; Qwen2.5 3B carries its Qwen Research License. The model-specific license and notices still need to travel with any redistributed weight. [Qwen 0.5B GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF), [Qwen 1.5B GGUF](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF), [Qwen 3B GGUF](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF), [Nomic Embed Text v1.5 GGUF](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF).

| Model | File size | SHA-256 | Model/context | Load | Stream first token | Prompt processing | Decode | Idle RSS / peak RSS |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Qwen2.5-0.5B-Instruct Q4_K_M | 491,400,032 B | `74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db` | 512 | 3–4 s | 1.22–1.92 s | 30.23–32.95 tokens/s in two short runs | 21.64–21.85 tokens/s in two runs; a separate 12-token sample was an anomalous 0.35 tokens/s | 594,452 / 819,268 kB |
| Qwen2.5-1.5B-Instruct Q4_K_M | 1,117,320,736 B | `6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e` | 512 | 7 s | 2.76 s | 12.53 tokens/s | 7.50 tokens/s | 1,404,400 / 1,614,720 kB |
| Qwen2.5-3B-Instruct Q4_K_M | 2,104,932,768 B | `626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d` | 512 | 12 s | 11.70 s | 2.72 tokens/s | 4.18 tokens/s | 2,597,368 / 2,851,844 kB |
| Nomic Embed Text v1.5 Q4_K_M | 84,106,624 B | `d4e388894e09cf3816e8b0896d81d265b55e7a9fff9ab03fe8bf4ef5e11295ac` | 512, 2 threads | about 0.5 s to server-ready | n/a | 10-token embedding took about 0.9 s | n/a | 121,404 kB RSS at readiness |

The table's chat rates come from the server's own prompt/eval timings. The browser-style API client separately measured first-token and total latency. The 0.5B results varied materially between repeated runs; treat its 21.6–21.9 tokens/s samples as indicative, not a sustained guarantee. During a separate 4-thread, 24-token comparison the response did not complete within the 120-second client timeout. Two-thread runs completed and are the basis for the recommendations below. A single on-device `top` sample during active inference showed the 3B process using about 84–100% of one core (the Android display has 800% for all eight cores); the earlier 4-thread attempt reached about 190% before timeout. CPU was not pegged across all cores.

At idle, Qwen 0.5B RSS was 593,920 kB at 512 context and 612,292 kB at 2048 context, a measured 18,372 kB increase. `MemAvailable` fell by about 21–26 MiB between those loaded states. This measures model/server idle allocation only; KV cache grows as prompts and generated tokens occupy the context. Do not treat the idle comparison as a bound on a full 2k-token conversation. Qwen 0.5B peak RSS during generation was about 800 MiB; the 1.5B and 3B peaks were about 1.54 GiB and 2.72 GiB. After unload, available memory returned to roughly 3.0–3.9 GiB in the sampled runs. The embedding model returned one 768-dimensional vector, matching the current RAG dimension.

Android thermal status remained `0` (no reported throttling). Available thermal readings during this short session were approximately 45–49 °C for CPU and 32–36 °C for the skin sensor; the device did not reach its reported CPU throttling threshold. This was not a prolonged soak test, so it does not establish sustained thermal performance.

During active inference, Command Center `/api/health` and Kiwix both returned HTTP 200. In the first 0.5B comparison the health samples were 31.7 and 33.5 ms for Command Center and about 4.5 ms for Kiwix; later model runs again returned 200. SQLite and production data paths were not opened or modified by the benchmark.

### Offline, streaming, cancellation and lifecycle findings

- With Wi-Fi and mobile data disabled, llama-server `/v1/models` and a local `/v1/chat/completions` request returned HTTP 200 and generated `OK.`. No DNS, internet connection, CDN or remote model registry was involved in inference. Wi-Fi and mobile data were restored to their original enabled state after the test.
- llama-server's OpenAI-compatible SSE stream delivered tokens. Closing the client stream after the first content delta was acknowledged by the server (`cancel task` in its log); the client cancelled after 1.56 s, `/health` returned 200, and a subsequent chat returned 200. The API server remained responsive after cancellation.
- A 512-context llama.cpp server started, served, stopped and was started again at the same loopback address during the repeated tests. No server process or listener remained afterward.
- Ollama `0.40.21` started, imported a local Qwen GGUF without fetching model weights, and exposed `/api/version`, `/api/tags`, `/api/show`, streaming `/api/chat`, and OpenAI-compatible `/v1/chat/completions`. `/api/show` reported Qwen2 metadata, 630,167,424 parameters, Q4_K_M, 32,768 trained context, 896 embedding width, and the requested 512 serving context. This is useful for compatibility but is not identical to the app's installed-model shape.
- Calling Ollama `/api/embed` on the text-generation model returned HTTP 501, as expected for a model without the embedding capability. Importing Nomic locally enabled both Ollama `/api/embed` and `/v1/embeddings`; each returned one 768-dimensional vector. In this sample those embedding endpoints took 8.9 s and 7.44 s respectively. Ollama's generation and embedding paths therefore need explicit model capability selection, not just endpoint fallback.
- Ollama's `create`/tags/show routes make local GGUF import and metadata discovery possible; `api/delete` can remove an installed model. Its loopback daemon starts a separate llama.cpp runner, so it adds a manager process and a roughly 64 MiB installed package over the direct llama.cpp package. The Ollama model registry/pull lifecycle is not a drop-in substitute for the current catalog/download UI: native Termux must still stage and validate weights, report download progress/cancel, maintain hashes/licenses, and represent unsupported remote catalog operations. A server restart and model cleanup were exercised in an isolated benchmark-only model store.
- Neither engine test called the existing React AI screens or mutating AI routes. This report makes no claim that production frontend/API integration is complete; that is gated for Milestone 4B.

### Runtime and model recommendation

**Select direct Termux `llama.cpp`/`llama-server` behind an application-owned Ollama-compatibility adapter.** It is already a successful local ARM64 package, has the smallest package footprint, exposes the exact OpenAI-compatible chat/stream/embedding protocols the current facade uses, binds to loopback, and avoids Ollama's additional supervisor/runner layer. Keep Ollama as the comparison/fallback adapter for environments that already use it; its API behavior is closer for model tags/show/delete, while direct llama.cpp requires those shapes to be synthesized by the app's model registry. The two runtimes share the llama.cpp engine in this Termux package comparison, so the evaluation did not establish a performance advantage for Ollama.

Recommended starting capability profile for this device:

- Default model: Qwen2.5-1.5B-Instruct Q4_K_M, one active model, 512-token configured context, two inference threads. It completed locally with 7.5 generated tokens/s and a 2.76-second first token while using about 1.54 GiB peak RSS. Use Qwen2.5-0.5B Q4_K_M as a low-memory option; its lower memory cost is attractive but measured generation varied sharply. Offer Qwen2.5-3B Q4_K_M only as an explicitly slower, memory-heavy option; its 11.7-second first token and 4.18 tokens/s are materially worse for chat on this phone.
- Start with 512 context for 1.5B and 3B; allow 512–2048 for 0.5B after conversation-length behavior is validated. Do not equate a model's metadata maximum with a safe Android setting. Bound batch/ubatch size, use one concurrent generation, and unload when idle. Set a 2-thread default; allow tuning only after a repeatable device benchmark.
- Use free-memory preflight rather than just physical RAM. Suggested initial gates: 0.5B requires at least 1 GiB available; 1.5B at least 2 GiB; 3B at least 3 GiB. Keep an additional system reserve and refuse to load if the configured model/context would exceed it. Revisit these thresholds using cold-start and sustained-load measurements before shipping.
- Nomic Embed Text v1.5 Q4_K_M is compatible with the current 768-dimensional RAG vectors. Use `search_query:` and the appropriate document/task prefix as prescribed by its model card. Keep embedding concurrency low and measure full-document ingestion separately; this single-input endpoint test did not evaluate corpus throughput or retrieval quality.

The 3B result shows that this phone can load and generate with a 3B Q4 model at 512 context, but it does not justify making 3B the default. Larger models, larger active contexts, multiple resident models, OCR-heavy ingestion, and simultaneous RAG/chat remain unverified or resource-limited. Do not promise these capabilities for other Android devices based on this one handset.

### Milestone 4B implementation and remaining work

The 4B implementation is complete and macOS-verified. It followed the feature-preservation gates above and added a native inference supervisor behind the existing backend service; it did not rewrite React, conversation persistence, or the database schema.

Completed in 4B:

1. A fixed-argument `llama-server` supervisor binds to `127.0.0.1`, supports on-demand loading, a configurable idle unload, process leasing, crash recovery, runtime version/health, start/stop/restart, cancellation, serialized inference and graceful application shutdown.
2. `OllamaService` routes native chat and streaming through llama.cpp while retaining Docker and configured remote Ollama/OpenAI-compatible paths. It reports local GGUF file metadata and returns explicit unsupported responses for native model pull/delete and native RAG routes.
3. Settings expose the recommended Qwen2.5-1.5B Q4_K_M filename, 512 context, two threads, idle unload and a configurable available-memory reserve. Complete prompt history is budgeted with generation reserve; context shifting is disabled so the server fails rather than silently discarding prior context.
4. Native Nomic embeddings return and validate 768-dimensional vectors. The existing React model settings show native runtime state and files without invoking the remote model catalog in native mode.
5. Automated integration coverage exercises request/SSE contracts, cancellation and recovery, serialization, context overflow, missing models, explicit unsupported model operations, 768-dimensional embeddings, service controls, idle unload, crash recovery, restart and process cleanup. The production suite also covers existing maps, Kiwix and CyberChef.

Not included in 4B: production GGUF model management, native vector persistence and RAG, document ingestion/job replacement, vision, or tool calling. The Android integration was deployed and physically verified in the existing runtime profile; its configuration, database, credentials and downloaded application content were preserved. The 4C model-management layer was deployed and its required physical browser upload, real-model inference, active unload/removal, restart persistence, offline operation, and regression checks passed; see the physical verification report.

### Physical Android disposition and feature parity update

The 4C implementation is verified on macOS and the Moto G Power (2026), Android 16, ARM64. Feature parity remains: React chat and SQLite conversation persistence are reused unchanged (**1**); the original Models settings page, Docker/remote model workflows and shared settings controls are reused with native-mode conditional behavior (**2**); catalog downloads, local GGUF import/discovery/verification/removal, storage checks, metadata and default model selection are adapted through the native backend compatibility layer (**3**). Physical Android checks now cover catalog and metadata, local valid/invalid file handling, 491 MB browser upload and sampled memory, real inference through the original chat UI, active-model removal, restart persistence, 0.5B/1.5B/Nomic inference, offline inference and CyberChef operation, both Florence map schemas, Kiwix, loopback inference binding, defaults, SQLite integrity and installed-content preservation. Available-storage reporting was exercised on-device; an artificial low-storage state was not created on the phone, while deterministic insufficient-space rejection passes in the unit suite. Docker Ollama and configured remote backends remain on their existing paths. Native vector storage/RAG, document ingestion/job replacement, vision and tool calls remain deferred or capability-gated (**5**); no working frontend workflow or database schema was removed. The Android crash/force-kill recovery check remains tracked for Milestone 4G. See the [physical verification report](ANDROID_VERIFICATION_REPORT.md#milestone-4c-native-model-management-physical-android-verification-december-9-2026).

## Milestone 4B macOS verification

Homebrew `llama.cpp` 1.1.1 ran the actual Qwen2.5-1.5B-Instruct Q4_K_M model (1,117,320,736 bytes) and Nomic Embed Text v1.5 Q4_K_M from local files in a disposable profile. The non-stream response succeeded with a 14.2-second cold request including load. Warm SSE produced its first content at about 1.2 seconds. Stream cancellation was followed by a successful chat. Nomic returned one 768-dimensional vector. `lsof` confirmed the runtime socket listened only on `127.0.0.1`; configured idle unload stopped the model. An earlier preflight probe based on `os.freemem()` was corrected to use `systeminformation.mem().available`, which reported 13.0 GiB available on this macOS host while free pages were low.

The real Mac test kept host connectivity enabled; it verified that inference used only local model files and loopback APIs. The separately recorded 4A Android bench verified inference with Wi-Fi and mobile data disabled. The Mac test profile was temporary and removed after verification; no production app data or Android profile was changed. Detailed operating instructions and capability boundaries are in [NATIVE_AI_RUNTIME.md](NATIVE_AI_RUNTIME.md).

### Reproducible Termux setup and benchmark

Use the existing Termux app and install only the native packages needed for the comparison. Do not run a broad package upgrade for this benchmark:

```sh
pkg install -y llama-cpp ollama
mkdir -p "$HOME/nomad-ai-benchmark/models"
cd "$HOME/nomad-ai-benchmark/models"
```

Download the exact model files used above while online (then disconnect the network for inference):

```sh
curl -fL 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf' -o qwen05-q4km.gguf
curl -fL 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf' -o qwen15-q4km.gguf
curl -fL 'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf' -o qwen30-q4km.gguf
curl -fL 'https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF/resolve/main/nomic-embed-text-v1.5.Q4_K_M.gguf' -o nomic-embed-q4km.gguf
```

Verify the downloads against the hashes in the model table (`sha256sum *.gguf`), then push and run the repository harness:

```sh
# On the Mac, from the project repository:
adb push scripts/benchmark-termux-ai.sh /sdcard/Download/benchmark-termux-ai.sh

# In Termux:
bash /sdcard/Download/benchmark-termux-ai.sh
```

The harness writes only to `$HOME/nomad-ai-benchmark` and `/sdcard/Download/nomad-ai-benchmark-results`, never `NOMAD_HOME`. It starts one localhost-only server at a time, records load/first-token/server prompt and decode timings/RSS/health, then stops the server. The device run used Wi-Fi and mobile-data disable through `adb shell svc wifi disable` and `adb shell svc data disable`; after the offline test, restore the device's pre-test radio states. For direct manual API checks use `curl http://127.0.0.1:PORT/health`, `/v1/models`, `/v1/chat/completions`, and `/v1/embeddings`; do not change `--host 127.0.0.1`.

## Milestone 4A.2 disposition

**Physical runtime evaluation complete.** `llama.cpp` is the selected Termux engine, with the existing Ollama facade retained as the compatibility boundary. The 4A benchmark validated offline streaming, cancellation, one compatible embedding model, runtime restarts, localhost binding and concurrent Command Center/Kiwix health. Throughput varied materially in repeated 0.5B samples, and this was a short run rather than a thermal soak. Android production enablement remains unperformed; long-context, sustained-load and RAG-throughput work remains deferred.
