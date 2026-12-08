# Native ARM64 Android and Termux

Milestone 1 source and package assessment, 2026-12-08. Physical-device verification is pending for every row. An official package recipe establishes a packaging path. Android executable ABI, Node addon ABI, runtime behavior and integrations each need independent testing.

## Platform requirements

Target official stable Termux (GitHub release v0.118.3 at audit), modern Android phones and tablets and 64-bit Termux userspace. Record the actual app source, OS build and API level in test results. Test current stable Android and at least one older supported Android release on devices from different vendors. Match the Termux:Boot installation source/signing with Termux. Keep runtime binaries, data and SQLite in app-private storage. Use shared media storage only for explicitly imported/exported content after checking permissions, free space, large-file support and write behavior. [Termux](https://github.com/termux/termux-app) · [Termux:Boot](https://github.com/termux/termux-boot) · [Android releases](https://developer.android.com/about/versions)

For native npm addons use matching Termux Node headers and Android-built libraries. Verify any packaged ELF with `file` and `readelf -d` and load it under Termux Node. Standard Linux ARM64 glibc or musl builds target a different libc. Keep Vite, SWC, Tailwind native tools, esbuild and Rollup in the CI build where feasible. Any on-device build must independently prove its required binaries and fallbacks. A prebuilt browser bundle still leaves native server addon requirements.

## Services

| Service | Fork condition | Native path and acceptance gate |
| --- | --- | --- |
| Command Center and Redis | Partial implementation, launches via native scripts; readiness, auth and paths are incomplete. | Node 24 LTS and official Redis. Verify SQLite migrations, Redis queue/job recovery and offline browser assets. |
| Kiwix and ZIM | App integration exists, lifecycle and content mounts are Docker-managed. | Official `kiwix-tools` package has an ARM64 candidate. Verify library XML, localized catalogs, archive import, search and links from a browser. Preserve original ZIMs. |
| Maps | In-process map logic and UI exist. Storage paths assume Docker. | Keep bundled styles/glyphs/sprites and serve local PMTiles with range responses. Test world and regional data offline and map marker persistence. |
| Ollama | Container lifecycle and local/remote interfaces. | Official Termux recipe includes ARM64 and Vulkan configuration. CPU first, verify embeddings, chat streaming, cancellation, GGUF onboarding and configured RAM/disk caps. Thermal and device-specific Vulkan testing gate acceleration. |
| llama.cpp | No dedicated service integration. | Official Termux `llama-cpp` candidate. Test OpenAI-style API for chat and separate embedding support before exposing controls. Ollama model-pull, tags and lifecycle APIs need an adapter. |
| Qdrant | Container metadata and REST client in use for RAG. | No native path verified. Evaluate Rust/NDK build and storage semantics. Compare an embedded vector store only after verifying filter/query parity and migration. Recover via export or reproducible reindex from source documents. Basic chat and document browsing can remain independent. |
| Kolibri | Seeded third-party container pin 0.12.8. | Official PyPI wheel and current Termux Python are candidates. Verify interpreter range and compiled dependency support, first-time import and real offline content playback; a separate Android app has different integration tradeoffs. |
| CyberChef | Seeded container offering data utilities. | Verify official static release bundle, host assets locally and isolate utility origin from admin cookies. Verify browser requests offline. |
| FlatNotes | Seeded container with auth disabled. | Evaluate upstream Python dependency graph and build assets, bind privately and use authenticated access. Preserve Markdown directory, data and indexing. |
| Benchmark and diagnostics | Container/host assumptions and optional hosted submission. | Read Termux-accessible metrics and platform capability checks. Keep local results and disable submission in offline flows. |

[Official Termux package sources](https://github.com/termux/termux-packages/tree/master/packages)

## Device checks

Run the read-only environment checks in Termux on a test device.

```sh
termux-info
getprop ro.build.version.release
getprop ro.build.version.sdk
getprop ro.product.cpu.abilist
uname -m
dpkg --print-architecture
printf '%s\n' "$PREFIX"
df -h "$HOME"
awk '/MemTotal|MemAvailable/ {print}' /proc/meminfo
apt-cache policy nodejs-lts npm redis kiwix-tools ollama llama-cpp python python-pip libvips libzim
```

Expected: ARM64/aarch64, a writable app-private filesystem and package candidates from an official configured mirror. Record absent candidates or restricted metrics and continue independent checks. Installing packages is optional for this audit. On a fresh test profile, after `pkg update`, use `pkg install nodejs-lts npm redis kiwix-tools curl`. Verify `node -p 'process.platform + " " + process.arch + " " + process.version'` reports Android ARM64 Node 24, and `redis-server --version` prints the installed version. Verify Kiwix separately from the app from the checkout root:

```sh
kiwix-serve --address=127.0.0.1 --port=18090 install/wikipedia_en_100_mini_2026-01.zim
```

From another Termux session run `curl -fsS http://127.0.0.1:18090/ >/dev/null && echo Kiwix-HTTP-OK`. Expect `Kiwix-HTTP-OK`, and open the URL in the browser with Internet disconnected. Open and search an article. Stop the foreground server with Ctrl-C. The official package CLI should be checked with `kiwix-serve --help` if flags differ.

After the native application reaches its implementation milestones, run `curl -fsS http://127.0.0.1:8080/api/health` and expect HTTP 200. Repeat after restart, screen-off idle and a reboot with Termux:Boot enabled. From a second device use `curl --connect-timeout 5 -fsS http://DEVICE_LAN_IP:8080/api/health` with the phone on the same Wi-Fi. Expect connection failure by default and successful health after explicitly enabling LAN access. Verify admin actions require authentication. Disable Internet while retaining Wi-Fi, load UI/assets and downloaded content in a fresh browser session, and inspect network requests for remote dependencies. Test small fixture data, consume space within a disposable test volume/profile, interrupt an update while staging, then verify the previous release and data still work. Exact management CLI commands become release fixtures once implemented.

## Android lifecycle

Use a user-owned supervisor such as a small existing Termux-compatible process supervisor or a narrow process runner with a state lock, health checks, process identity, capped restart backoff and bounded logs. Run one worker where practical and start resource-heavy services on demand. Support opt-in Termux:Boot after first unlock and an opt-in wake lock that is released on shutdown. Record behavior under battery optimization, screen-off, low memory, network changes and OEM background process restrictions. A wake lock does not prevent all Android process termination. Limit model downloads and index concurrency by measured available RAM/disk. [Doze and App Standby](https://developer.android.com/training/monitoring-device-state/doze-standby)

## Milestone 2 checkpoint

The core now resolves data paths without container mounts and can build and boot on the development host. The preliminary Termux script checks ARM64, Termux and Node 24, and uses a package-provided Node header path when present. The build still needs Android confirmation for better-sqlite3, SWC or its fallback, Tailwind Oxide, Lightning CSS, esbuild and Rollup. Sharp and node-libzim are optional and load only in the features that need them. The package resolver and macOS build cannot certify an Android linker or addon ABI.

Use the [complete Android core procedure](ANDROID_TESTING.md). The earlier stand-alone Kiwix commands remain useful for the next milestone. The core bootstrap does not install Kiwix or the other optional services.

## Milestone 2B device discovery

An ARM64 phone is available over USB ADB. Android OS and ABI were identified through ADB; package candidates, native linkage and runtime checks require the Termux app environment. Results are tracked in the [Android verification report](ANDROID_VERIFICATION_REPORT.md).

## Compiler follow-up

The original Android build failed during Ace bootstrap because the inherited ts-node configuration enabled SWC and npm did not publish an Android ARM64 binding matching SWC 1.16.30. Ace now uses TypeScript through ts-node-maintained on all hosts, and Assembler continues to emit compiled JavaScript with TypeScript. The local preflight checks AdonisJS legacy decorator metadata. The frontend still needs working Android builds of esbuild, Rollup, Lightning CSS and Tailwind Oxide, and SQLite still needs its native addon. See the [verification report](ANDROID_VERIFICATION_REPORT.md) for physical results.

The `8738e9e` production build passed on physical ARM64 Android. Credential initialization then hit a denied hard-link operation in Termux-private storage. Both credential types now use a SQLite writer reservation and same-directory atomic rename. Verify first-run initialization and restart with the existing private data profile before treating the runtime as verified. See the [physical report](ANDROID_VERIFICATION_REPORT.md).
