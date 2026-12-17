# Milestone 6.0A.2 — Production Dependency and Asset Optimization

## Implemented

Added `scripts/package-production.sh`. It takes the existing Adonis production build, places compiled files under the expected `build/` directory, removes development dependency metadata, source maps and copied tests, installs only locked runtime dependencies with `npm ci --omit=dev`, verifies Node 24 and loads `better-sqlite3`, records OS/architecture/Node metadata, and creates a compressed package. It preserves the development checkout and refuses to overwrite output. On Termux, set `npm_config_nodedir=$PREFIX` before packaging so native addons compile against the installed Node headers.

The packaging stage strips JavaScript source maps and the copied test tree. The fresh Node 24 build occupied 40,348 KiB. Source maps occupy 1,848 KiB across 245 files and copied tests occupy 544 KiB. The measured build-tree reduction is therefore **2,392 KiB (2.34 MiB)** before archive compression. Frontend delivery assets remain local and unchanged. No CDN references were added.

## Dependency decisions

- Dockerode remains a declared runtime dependency because `docker_service.ts` and `benchmark_service.ts` import it. Native Termux is the production adapter, while Docker-backed compatibility and benchmark pathways remain implemented. Removing it would remove a supported path.
- Adonis assembler, Vite, TypeScript, ESLint, Prettier, Japa and type packages are development/build dependencies already declared under `devDependencies`. The package stage omits them from the installed runtime tree.
- Runtime packages stay intact, including `better-sqlite3`, queues, Redis client, PDF tools, OCR, map libraries, AI clients and service adapters. This milestone does not remove features.
- `@tanstack/react-query-devtools` remains a frontend runtime dependency because the app can display development/staging query tools. The code imports it unconditionally and selects visibility at runtime. Moving it would require an explicit build environment contract and separate development verification, so it was retained.
- Optional native modules `@openzim/libzim` and `sharp` retain their existing optional dependency behavior. Termux package completeness must be proven on Node 24 ARM64 before changing that behavior.

## Verification and measured results

Installed Homebrew `node@24` 24.24.0 as a keg-only version and used `/opt/homebrew/opt/node@24/bin` first in the command-local `PATH`. npm resolved to 11.21.3. Node 26 remained installed and was not force-linked. Homebrew upgraded shared `simdjson` and SQLite dependencies during installation, which temporarily broke the old Node 26 binary's linked simdjson ABI. Reinstalling Homebrew Node restored a working Node 26, now 26.15.0. The global default remains Node 26. No shell configuration changed.

The production build passed on Node 24.24.0. The isolated package installed 958 npm packages versus 1,218 in the full development install, excluding **260 packages**. Its production `node_modules` occupies 726,156 KiB versus 781,440 KiB for development dependencies, saving **55,284 KiB (54.0 MiB, 7.07%)**. The app and dependency trees are not hard-linked. The extracted package is **758,740 KiB (741.0 MiB)** and the compressed archive is **180,972 KiB (176.7 MiB)**. The full development dependency plus build trees total 821,788 KiB, a direct measured comparison of **63,048 KiB (61.6 MiB, 7.67%)** lower for the package. Counts are npm's installed package entries, not unique source projects.

| Measurement | Before | Production package | Savings |
| --- | ---: | ---: | ---: |
| npm package entries | 1,218 dev install | 958 runtime install | 260 entries (21.3%) |
| Dependency allocation | 781,440 KiB | 726,156 KiB | 55,284 KiB (54.0 MiB, 7.07%) |
| App build plus dependencies | 821,788 KiB | 758,740 KiB | 63,048 KiB (61.6 MiB, 7.67%) |
| Compiled build tree before packaging | 40,348 KiB | 37,956 KiB after map/test removal | 2,392 KiB (2.34 MiB) |
| Local frontend public assets | 12,348 KiB | 12,348 KiB | 0 KiB. Preserved and tested locally. |
| Extracted distribution | Not applicable | 758,740 KiB (741.0 MiB) | Measured |
| Compressed tar.gz | Not applicable | 180,972 KiB (176.7 MiB) | Measured |
| Temporary packaging | One 40,348 KiB build, 781,440 KiB dev tree | Separate 758,740 KiB package and staging copy | Peak is higher during packaging; exact transient peak not measured |

The production startup fixture passed against the generated package. It performed migrations and seed on a disposable database, started Redis and the app on isolated loopback ports, checked HTTP health and the Kiwix service routes, and passed SQLite integrity. It also checked frontend delivery behavior. The macOS fixture correctly reports native Kiwix as unavailable on this host. The focused fixture test passed 1/1. `scripts/test-production-package.sh`, shell syntax checks and `git diff --check` passed. The package includes migration files. The smoke test ran `migration:run` and `db:seed` successfully. The package contained 58,336 files compared with 64,244 regular files in the full development dependency tree. These counts have different scopes because the package includes the application and runtime tree, while the development count covers only `node_modules`.

The package tree is separate from persistent NOMAD_HOME data and Termux services. It did not deploy to or modify the Moto.

## Platform compatibility

The final package is explicitly tagged for **Darwin ARM64, Node 24.24.0**. It contains macOS native files such as `better-sqlite3` prebuilds, `sharp`, `lightningcss`, Rollup and other platform-selected optional packages. It must not be installed on Android. `better-sqlite3` and `sharp` need Android/Bionic-compatible binaries or device-side builds against the exact Termux Node 24 headers. `@openzim/libzim` is optional and its install scripts were not approved by the package policy, so this host package does not establish its working behavior. The optimized llama.cpp binary, Redis, Kiwix and Copyparty are separately managed native/service packages and are not bundled into this archive. Full Android distribution integration remains for 6.0A.3.

## Remaining validation

For 6.0A.3, produce a Termux ARM64 artifact with Node 24 and Bionic-native dependencies. Validate `better-sqlite3`, optional `sharp`/libzim behavior, startup, migration, offline asset delivery and service registration. Keep platform-independent compiled JS, templates, migration files and local frontend assets separate from native addons and optional service engines. Keep the existing Android install process unchanged until that acceptance passes.

No production dependencies were removed, no service engines or data were changed, no cleanup was run, and no deployment occurred. Existing untracked user documents were preserved.
