# Milestone 4E.4 — Optimized Native AI Production Integration

**Status: implementation-complete and deployed. Remaining production acceptance items are deferred to consolidated acceptance testing.**

## Deployment

- Production OFFGRID source revision: `d29d3cb` (`Describe one-thread native inference profile`).
- Previous production source revision: `2505363`; its release was preserved.
- The llama.cpp 1.2.0 candidate from 4E.3 is installed at the managed runtime path `$NOMAD_HOME/bin/llama-server` under `/data/data/com.termux/files/home/nomad-m2b`.
- Installed binary SHA-256: `f7895ad85ae9c0f3454b726a7a7db00bb79afea0c49f417443199ccef4e4067d`.
- Source: llama.cpp v1.2.0, commit `7b923e60af99239b876f33c192b736623ab573cf` (candidate work based on `f7691fe`). Build provenance: Android NDK `30.0.16248370`, Clang `21.0.0`, CMake `4.5.1`, Ninja `1.13.2`, Android API 28, ARM64 Release, KleidiAI `1.32.0`, static CPU build with runtime feature dispatch and OpenMP disabled. No global `-march` was forced.
- Provisioning scripts now stage the verified server into the managed runtime and record its checksum; the application does not depend on the temporary candidate directory. Build packaging excludes macOS metadata.
- Existing managed lifecycle, readiness handling, streaming, cancellation, diagnostics, API facade, model manager and loopback binding are retained. The runtime diagnostics parser accepts the v1.2 token timing format.
- No automatic rollback occurred. The previous application release and inference binary remain as recovery artifacts. Models, conversations, embeddings, account data and Kolibri files were not changed.

Deployment used a build-only Node heap cap; it was not persisted in runtime configuration. A deployment preflight used Python's SQLite library because the device does not have the `sqlite3` CLI. Final deployment verification reported health HTTP 200, SQLite integrity `ok`, and the expected engine checksum.

## Runtime profile and lifecycle correction

The validated Moto profile is **one inference thread**, **one batch thread** and **512 context tokens**, with the existing 512 batch/ubatch values. User-configurable thread selection remains available. The saved default model (Qwen3) and installed GGUF files were preserved. Idle unload remains set to 300 seconds.

Deployment verification exposed a lifecycle configuration bug: an unset persisted idle timeout was `null`; converting it with `Number(null)` yielded `0`, causing immediate unload after requests. A bounded configuration parser now treats null or empty as the 300-second default while preserving explicit numeric zero. Focused tests cover missing, explicit-zero, valid and malformed values. This restores warm model reuse without disabling intentional idle unloading.

## Focused results

| Check | Result |
| --- | --- |
| Production deployment, startup, health and SQLite | Pass. Health HTTP 200; SQLite integrity `ok`; installed engine hash matched. |
| Managed path and engine | Pass. Engine is in the production managed runtime, not the candidate directory; native API binds to loopback. |
| Models and conversations | Pass. Settings listed Qwen2.5-1.5B, Qwen3-1.7B and Nomic Embed Text; Qwen3 remained the saved default. Existing conversations remained visible. |
| Managed AI Assistant via Mac Chrome LAN | Pass. Qwen3 streamed through OFFGRID. A cold short response took 22.7 s; a subsequent warm one-word response took 10.6 s. This is substantially better than the previously observed multi-minute responses, but does not consistently meet the approximately five-second objective. |
| Runtime status and metrics | Partial. UI showed lifecycle ready, PID, uptime, queue wait, last response duration and idle-unload countdown. The warm response reported 5.9 s queue wait and 4.5 s response duration. Time-to-first-token and throughput remained unavailable (`—`), so instrumentation is incomplete. |
| Warm residency and idle unload | Pass with correction. Requests reused one server PID/model; after the configured idle period the runtime was observed unloaded, consistent with intentional resource management. |
| Qwen2.5 chat and model switching | Previously passed against the immediately preceding candidate integration: Qwen2.5 generated a response and conversation model switching worked. The production adapter/API path is preserved; a separate post-deployment Qwen2.5 UI response was not repeated. |
| Nomic embeddings | Previously passed against the managed API with HTTP 200 and a finite 768-dimensional vector. The embedding model remained installed; a post-deployment embedding request was not repeated. |
| Cancellation | Passed in the candidate integration and the code path is retained; it was not re-exercised after production deployment. |
| Offline inference | Pending. Radios were temporarily disabled and restored to their original enabled state. Android Chrome localhost did not have authenticated model access and showed “No models installed,” so offline inference is not claimed. No authentication control was bypassed. |
| LAN access | Pass. Mac Chrome reached the managed AI Assistant over the OFFGRID LAN endpoint; native inference remained loopback-only. |

The deployment build passed compiler checks, TypeScript typecheck and production build. Focused configuration and diagnostics tests passed. The diagnostics parser suite passed 3/3. Existing Vite warnings about runtime-resolved branding SVGs and large chunks remain. A broader test invocation could not bind local sockets in the sandbox (`EPERM`); it is not represented as passing.

## Deferred to consolidated acceptance testing

Milestone 4E.4 is accepted as implementation-complete. The optimized engine, KleidiAI acceleration, corrected idle-timeout handling and runtime diagnostics remain deployed. No further AI benchmarking or optimization milestone is being started. The following production acceptance items remain open for the broader consolidated acceptance phase:

- Android offline inference through the production interface.
- Production Qwen2.5 compatibility.
- Production embeddings and cancellation.
- Remaining inference timing metrics, including time-to-first-token and throughput.
- Sustained performance and thermal behavior.
- Qwen3.5-2B compatibility.

The approximately five-second warm-response objective is not consistently met; observed improvements remain significant, but sustained performance has not been accepted. Kolibri and unrelated services were not modified.
