# Milestone 6.0A.2 — Production Dependency and Asset Optimization

## Implemented

Added `scripts/package-production.sh`. It takes the existing Adonis production build, copies it into a new isolated output directory, removes development dependency metadata, installs only locked runtime dependencies with `npm ci --omit=dev`, verifies the Node 24 runtime and loads `better-sqlite3`, then creates a compressed package. It preserves the development checkout and refuses to overwrite output. On Termux, set `npm_config_nodedir=$PREFIX` before packaging so native addons compile against the installed Node headers.

The packaging stage strips JavaScript source maps and the copied test tree. Existing local build allocation was 36,964 KiB. Source maps occupied 1,848 KiB across 245 files and copied tests occupied 544 KiB. The measured safe package input reduction is therefore **2,392 KiB (2.34 MiB)** before archive compression. Frontend delivery assets remain local and unchanged. No CDN references were added.

## Dependency decisions

- Dockerode remains a declared runtime dependency because `docker_service.ts` and `benchmark_service.ts` import it. Native Termux is the production adapter, while Docker-backed compatibility and benchmark pathways remain implemented. Removing it would remove a supported path.
- Adonis assembler, Vite, TypeScript, ESLint, Prettier, Japa and type packages are development/build dependencies already declared under `devDependencies`. The package stage omits them from the installed runtime tree.
- Runtime packages stay intact, including `better-sqlite3`, queues, Redis client, PDF tools, OCR, map libraries, AI clients and service adapters. This milestone does not remove features.
- `@tanstack/react-query-devtools` remains a frontend runtime dependency because the app can display development/staging query tools. The code imports it unconditionally and selects visibility at runtime. Moving it would require an explicit build environment contract and separate development verification, so it was retained.
- Optional native modules `@openzim/libzim` and `sharp` retain their existing optional dependency behavior. Termux package completeness must be proven on Node 24 ARM64 before changing that behavior.

## Verification and measured results

The current Mac reports Node `v26.13.1`, while the application package requires Node 24. No Node 24 installation was present in the inspected version managers. Therefore the production package build and native module smoke test could not run here. No dependencies were downloaded or installed. The package script's Bash syntax and disposable safeguards passed. The fixture confirms it refuses an existing output without altering its sentinel, and the Node version preflight fails before creating a package on the unsupported host.

| Measurement | Before | After / saving |
| --- | ---: | ---: |
| Build tree allocation | 36,964 KiB | Package stage excludes 1,848 KiB maps and 544 KiB tests, saving 2,392 KiB before compression |
| Development `node_modules` checkout | 781,440 KiB | Runtime-only install is specified by `npm ci --omit=dev`; exact installed size unmeasured because Node 24 is unavailable |
| Production frontend output | 12,348 KiB `public` within build | Preserved and served locally; no asset substitution |
| Required application/build files | Current `admin/build` allocation 36,964 KiB | Exact packaged allocation unmeasured pending Node 24 package execution |
| Core platform and optional service packages | No isolated clean-install baseline | No projected savings claimed |

The package stage is a prototype for 6.0A.3. Its package tree is separate from persistent NOMAD_HOME data, Termux service engines, and host-specific native packages. It does not deploy or alter the Moto. Migrations remain packaged under `database/migrations` and are run by the existing startup/install process.

## Remaining validation

Run this on an isolated Node 24 ARM64 Termux profile before production adoption. Verify `better-sqlite3`, optional `sharp`/libzim behavior, application startup, migrations, offline asset delivery, service registration, and optional service adapters. Compare `du -sk` of the full build and runtime-only package and record compressed archive size. Keep the current Android install process unchanged until this acceptance passes.

No production dependencies were removed, no service engines or data were changed, no cleanup was run, and no deployment occurred. Existing untracked user documents were preserved.
