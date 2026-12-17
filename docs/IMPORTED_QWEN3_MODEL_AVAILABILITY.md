# Imported Qwen3 Model Availability and Native Inference

## Result

The imported `Qwen3-1.7B-Q4_K_M.gguf` is a compatible native chat model on the Moto G Power. It is installed, registered as a chat model, selectable, and produces real streamed responses through OFFGRID. The original “selected model is unavailable” message came from chat selection handling that trusted a saved conversation model identifier even when it was no longer in the installed-model inventory. The resulting backend unknown-model response was converted to that generic availability message. This was an application selection-state defect, not evidence that llama.cpp could not load Qwen3.

The exact stale conversation record that first triggered the user-visible message was not independently recovered. The defective selection path was confirmed in the frontend, and the fix now validates saved IDs against the live installed model inventory before selecting them.

## Runtime and model findings

| Check | Finding |
|---|---|
| Imported model | `Qwen3-1.7B-Q4_K_M.gguf`; 1,107,409,472 bytes; SHA-256 `b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897` |
| Registration | Model manager reports installed/available and classifies it as `chat`; the default chat model is this exact filename. |
| Identifier mapping | Model inventory, chat selection, OpenAI-compatible request and llama.cpp server alias all use the exact GGUF basename. |
| Architecture | GGUF v3 metadata identifies `general.architecture=qwen3`; 310 tensors and 32 metadata entries. |
| Embedded template | `tokenizer.chat_template` is present and contains the `enable_thinking` switch. |
| Native runtime | llama.cpp `1.1.1`, Android ARM64, build `b0-unknown`, Clang 21. Qwen3 loaded and answered through the managed CPU-only server. |
| Runtime profile | Context 512, CPU threads 2, one parallel request, CPU-only. Settings also show a 300-second idle unload and 512 MiB free-memory reserve. |
| Family restrictions | No hard-coded family allowlist blocks imported GGUF chat models. Import classifies non-embedding GGUFs as chat; embedding classification and dimension handling remain separate. |
| MDXEditor dependency | The Termux dependency was present and did not contribute to model availability or inference. |

The installed llama.cpp runtime supports this model architecture and its template mechanism. The successful direct/native chat and deployed UI inference are the decisive compatibility evidence; no llama.cpp upgrade was needed.

## Correction

Commit `d3a91f5` changes chat session selection to accept a stored model only when that identifier exists in the current installed-model inventory. If a conversation references a removed model, OFFGRID falls back to the current valid selection (then the valid configured preference or first installed model) and repairs that conversation's model association. Changing the model in an existing conversation now persists that selection to the conversation.

For models whose embedded native template supports Qwen3's Jinja parameter, the native OpenAI-compatible request now sends `chat_template_kwargs: { enable_thinking: false }` for both streaming and non-streaming calls. The setting is narrowly matched to Qwen3 model IDs. Other native models, remote compatible backends, Ollama and embedding requests are unchanged. This gives a short, resource-conscious default without removing the template's supported ability to enable thinking.

## Verification

Focused regression tests passed **6/6**. TypeScript typecheck and production build passed. The production deployment used a fresh source directory and the existing Termux dependencies, retained the prior source release, did not run database migrations or install packages, and did not alter the persistent environment file or Kolibri runtime.

On the physical Moto after deployment:

- The model settings page showed Qwen3 selected as the default chat model, with llama.cpp 1.1.1, context 512, two threads, one-request execution and loopback listener `127.0.0.1:11434`.
- The managed chat interface streamed `4` for `2 + 2`, then streamed `ready` for a second prompt. The second short response completed in about six seconds end to end; this is not a controlled latency benchmark.
- The live model inventory continued to show the exact Qwen3 filename as installed. Before/after model checksums matched.
- OFFGRID health returned HTTP 200; application SQLite integrity was `ok` with zero foreign-key violations.
- The deployed application source revision is `d3a91f5`. The prior source release and model files were preserved; no rollback was performed.

The GGUF's embedded template explicitly supports both thinking states. Non-thinking behavior was exercised through the deployed chat path. A separate direct HTTP request with thinking enabled was attempted through the temporary ADB forward, but the connection closed because the on-demand inference listener was no longer reachable at that point. Thinking-on physical output is therefore **not verified**. The test did not change settings or model files. The initial inference settings were confirmed; precise Qwen3 time-to-first-token and sustained tokens/second were not captured.

## Resource comparison

The previous physical Qwen2.5-1.5B Q4_K_M run measured approximately **1.3–1.5 GiB RSS**, **2.76 s time to first token**, and **7.5 generated tokens/s** at 512 context and two threads ([Android verification report](../ANDROID_VERIFICATION_REPORT.md)). During the earlier Qwen3 load, the Moto reported approximately **1.72 GiB RSS** and **1.76 GiB high-water RSS**. These observations indicate higher memory use for Qwen3 on this device. Qwen3's exact time-to-first-token and generation rate were not isolated, so no throughput comparison is claimed. The brief post-deploy chat response time is not comparable to the controlled Qwen2.5 benchmark.

## Remaining notes

The Settings UI still displays a missing `qwen2.5:3b` retrieval rewrite-model advisory. That optional RAG/query-rewrite model is unrelated to native Qwen3 chat and was not changed. Qwen3 was selected as the existing current default on the inspected device; no model was auto-selected as part of import. Existing chat history and embedding model files were preserved.

The response confirms chat and non-thinking template compatibility. Thinking-enabled inference and a controlled Qwen3 performance benchmark remain open for a future focused check. No Kolibri code or state was modified.
