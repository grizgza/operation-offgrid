# Project status

2026-12-08. Milestone 1 audit of fork `d64f511` in the modernization branch. Implementation awaits approval. The application source, scripts and lockfiles were preserved during the audit.

## macOS baseline

Apple Silicon macOS, Darwin 25.6.0. Tested from a temporary `git archive` checkout with a disposable database and loopback listeners. System Node 26.13.1 triggered engine mismatches for better-sqlite3 and node-libzim. The initial sandboxed registry request failed DNS resolution. Network-approved retry with Node 24.23.0 and npm 11.20.0 completed installation.

| Check | Observed result |
| --- | --- |
| Root `npm test` | Exit 1, explicit placeholder in the root manifest. |
| Admin `npm ci` | Succeeded, 1,183 packages installed on this platform. npm warned about deprecated packages and uncovered install scripts. |
| Admin `npm run build` | Passed. Adonis compiled TypeScript and Vite produced the frontend, with a large-chunk warning. |
| Admin `npm run typecheck` | Passed. |
| Admin `npm test` | Without env, boot rejected required settings. With explicit env and Redis 7.2.13, Japa reported `NO TESTS EXECUTED` and exit 1 with an ioredis connection-closed error and a Vite WebSocket port warning while an earlier, stalled baseline invocation was still holding that port. The temporary process was stopped. Only the Japa bootstrap exists in the tree. |
| Native module imports | better-sqlite3 opened an in-memory database and reported SQLite 3.51.2. Sharp and node-libzim imported. |
| Production migration, seed and HTTP | Migration and seed exited 1. Server exited before answering the loopback health request. All three logs showed failure to create `/app` for the hardcoded production logger. |
| Development migration, seed and HTTP | /api/health returned `{"status":"ok"}`. SQLite integrity check returned `ok` with 26 migrations and six seeded services. Both CLI operations applied their changes but exited 1 on ioredis shutdown. Diagnose queue teardown before relying on their exit status in installers. |
| Shell syntax | `bash -n` passed for installer, lifecycle and sidecar shell scripts. |
| npm security audit | 74 affected package records, 4 critical and 31 high. Full inventory and remediation priorities are in the dependency audit. |

## Linux and Android

Linux runtime verification was outside this host baseline. Upstream explicitly supports a containerized Linux deployment. No claim is made about the fork's Linux runtime.

ADB started with local listener permission and enumerated zero devices. No service has passed a native Android test. Official Termux recipes exist for Node LTS, Redis, Kiwix, Ollama and llama.cpp, among other dependencies. Android startup remains blocked in part by containers in the service-management path and the hardcoded production logger. The command center scripts can print success without HTTP readiness. Pending device checks cover clean installation and updates, database/queue persistence, Kiwix and maps offline, LAN isolation, resource limits, reboot, and backup/restore.

## Milestones

| Milestone | Status |
| --- | --- |
| 1 Audit and plan | Documentation and baseline evidence ready for review. |
| 2 Core modernization | Pending approval. |
| 3 Native offline services | Pending. |
| 4 Installation and updates | Pending. |
| 5 Android lifecycle | Pending. |
| 6 Web UI and LAN | Pending. |
| 7 Security hardening | Pending. |
| 8 Testing and release | Pending. |

[Modernization plan](MODERNIZATION_PLAN.md) · [Dependency audit](DEPENDENCY_AUDIT.md) · [Android compatibility and checks](ANDROID_COMPATIBILITY.md)
