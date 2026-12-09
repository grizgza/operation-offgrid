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
| Model download/install/delete | **3/4** | Replace Docker/Ollama pull lifecycle on native Termux with verified GGUF download/import, bounded storage checks, progress/cancel, atomic publication and rollback. Keep current endpoints/UI where semantics fit; explicitly represent unsupported operations/capabilities. |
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
- Fork source reviewed: `admin/inertia/components/chat/`, `admin/inertia/pages/{chat,settings/models}.tsx`, `admin/inertia/lib/api.ts`, `admin/start/routes.ts`, `admin/app/{controllers,services,jobs,models}`, `admin/config/runtime.ts`, `admin/database/`, and `admin/app/utils/fs.ts`.

## Milestone 4A disposition

**Audit complete; production implementation not started.** The recommended direction is to preserve the upstream UI, visual design, workflows, database and API contracts; introduce native adapters behind existing services; keep Docker mode functional for legacy environments; and capability-gate device-limited features. No AI source, runtime profile, database, downloaded content or model data was changed by this audit.
