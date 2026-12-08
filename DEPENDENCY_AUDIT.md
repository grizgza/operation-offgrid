# Dependency audit

Snapshot: 2026-12-08, fork `d64f511`. Versions under Existing are locked versions unless an image, runtime or package source is identified. New versions are candidates subject to device tests, advisory fixes and peer constraints. The root npm project has zero declared dependencies.

## Compatibility matrix

| Component | Existing | Latest stable | Recommended target | Native Android compatibility | Required change or blocker | Verification |
| --- | --- | --- | --- | --- | --- | --- |
| Node.js | Docker 22; Termux unpinned | 26.14.0 | 24.23.0 LTS or newer supported 24 patch | Official Termux `nodejs-lts` | Locked libzim requires Node <25; locked better-sqlite3 excludes 26 | 24.23.0 macOS build/typecheck; recipe reviewed |
| npm | Installer unpinned; macOS 11.20.0 | 12.2.3 | Termux npm 12.2.3 after lock replay | Official companion package | Verify lock replay and lifecycle policy; prefer package-managed npm | macOS install verified |
| AdonisJS core / Lucid | 6.19.3 / 21.8.2 | 7.7.2 / 22.5.1 | 7.x / 22.x coordinated with peers | Server JS with native SQLite driver | Align auth, session, Shield, Cors, Vite, Transmit, Vine and Japa; migration fixtures | Registry and source |
| Adonis Inertia / Inertia React | 3.1.1 / 2.3.13 | 5.0.6 / 3.11.0 | Matched Adonis/Inertia major releases | JS/browser | Validate session changes, navigation and SSR/asset behavior | Registry and source |
| React / React DOM | 19.2.4 / 19.2.4 | 19.3.1 / 19.3.1 | Matched latest patched 19.x | Browser | Test peer deps and screens offline | Registry; macOS existing bundle |
| Vite | 6.4.2 | 8.4.2 | 8.x when Adonis/plugin peers permit and advisory ranges clear | Host CI preferred | Vite 8 bundler transition; test compiled manifest and static packaging | Registry; macOS existing build |
| TypeScript | 5.8.3 | 7.0.2 | 5.9.x initially if required by Ace toolchain, CI spike for 7 | v7 native compiler platform list lacks Android | Validate compiler/API consumers, decorators and build interoperability | Registry; macOS existing typecheck |
| SQLite / better-sqlite3 | Driver 12.6.2 (SQLite 3.51.2 on macOS) | SQLite 3.55.0 / driver 13.2.0 | Highest patched Node 24-compatible driver that builds on-device | SQLite recipe available; npm addon needs proof | Match headers, clang, make, Python and linker; retain driver until replacement passes Lucid transaction/migration parity | Registry and lockfile |
| Redis | Compose 7 Alpine, Termux unpinned | 8.12.2 | Termux 8.12.0 recipe or verified newer package | Native recipe | Keep loopback, queue reload and timeouts; inspect persistence and licensing | Recipe and releases |
| BullMQ / ioredis | 5.67.2 / 5.9.2 | 6.7.13 / 6.1.1 | Patched compatible releases, one shared connection where feasible | JS plus optional msgpackr addon | Verify retries, delayed jobs and restart recovery | Registry and source |
| Sharp / libvips | 0.34.5 / Docker apt unpinned | 0.35.6 / Termux recipe 8.18.8 | Patched Sharp on Termux libvips or maintained bounded image pipeline | No Android prebuilt Sharp assumed | Verify C++ addon against Termux libraries and test supported image formats | Upstream and recipe |
| SWC | 1.11.24 fixed | 1.16.30 | Patched release supported by Assembler, as build-only where possible | Locked optional binaries omit Android ARM64; use CI or validate a supported newer artifact | Investigate reason for pin; validate decorators and loader | Registry and lockfile |
| libzim | Node addon 4.0.0 | Wrapper 4.7.0 / C++ 9.8.2 | Android-built wrapper where feasible; independent Kiwix/CLI extraction as fallback | Termux C++ library via kiwix-tools; no proven npm addon path | Installer downloads and compiles native dependencies; review platform detection and C++ ABI | Registry and source |
| Kiwix | Image 3.8.1 | 3.8.2 | Termux kiwix-tools 3.8.2 | Official recipe | Replace Docker lifecycle and check OPDS, library XML and reindex | Package/release |
| Ollama | Image 0.18.1, JS client 0.6.3 | Server 0.40.21; JS 0.6.4 | Termux package, compatible client | Official recipe; CPU first | Preserve model state, test API features and Vulkan by device | Package/release |
| llama.cpp | No dedicated integration | 1.1.1 | Optional Termux package | Official recipe | Adapter and GGUF lifecycle; test memory and driver differences | Package/release |
| Qdrant | Image 1.16 series; JS 1.16.2 | Server 1.20.3; JS 1.20.0 | Optional Qdrant if reproducible Android build; otherwise evaluate embedded | Rust/NDK packaging pending | API/schema and filter parity, backup/export and reindex path | Release and source |
| Python / pip | No native pins | Python 3.14.10 Termux recipe; pip 26.3 on PyPI | Official Termux Python and python-pip under isolated service environments | Native interpreter; Python extension wheels require individual proof | Verify environment constraints, no global pip replacement | Recipe and PyPI |
| Kolibri | Container 0.12.8 | 0.19.5 | 0.19.5 if interpreter and dependency gates pass | Python service with possible native dependencies | Compare migrations/content imports and wheel support | PyPI and source |
| CyberChef | Container 10.22.1 | 11.7.0 | Static official release | Browser | Verify fully bundled offline assets and separate origin | Official release |
| FlatNotes | Container 5.5.4 | 5.5.5 | Optional 5.5.5 if Python dependencies work | Native Python feasibility pending | Preserve Markdown and enable auth | Official release |
| Maps | MapLibre 4.7.1 / PMTiles 4.4.0 / basemaps 5.7.0 | 6.21.0 / 4.5.0 / 5.7.2 | Patched MapLibre >=5.24.1, latest compatible PMTiles and basemaps | Browser assets; storage/range server needs implementation | Check styles, attribution, range, large files and offline mode | Registry, advisory and source |
| mysql2 / Dockerode | 3.16.2 / 4.0.9 | 3.26.1 / 5.0.1 | Remove mysql2 after legacy export decision; isolate Dockerode until native feature parity | Docker socket and lifecycle unsupported by design | Check import graph, legacy Compose, benchmarks and updater before deleting | Source and registry |
| Axios / tar | 1.15.0 / 7.5.11 | 1.22.0 / 8.1.5 | Patched releases outside all advisory ranges | JS | Validate download redirects, extraction controls and API changes | Audit and registry |

Adonis 6 and current installed peer set are useful as a reproduction baseline. Upgrade them as a group as soon as fixtures exist. Temporary TypeScript 5.x is justified by the existing decorator and Ace stack and absence of an Android compiler artifact on the observed TypeScript 7 npm release. Reassess all temporary constraints in Milestone 2. There is no approval here to ship vulnerable baseline versions.

Other native or platform-sensitive packages in the graph include `@tailwindcss/oxide`, `lightningcss`, `@swc/core`, `esbuild`, Rollup, `cpu-features`, `ssh2`, `msgpackr-extract`, `fsevents` and platform-specific Sharp/libvips artifacts. Check optional fallbacks and CPU cost. `fsevents` is macOS-only and optional. GraphicsMagick is an external tool used through `pdf2pic` and sunset package `gm`. Evaluate maintained PDF/thumbnail alternatives or isolate extraction as an optional bounded feature. Test `pdf-parse` canvas/platform dependencies and Tesseract WASM/language data offline. Confirm the package hosts, license and integrity of OCR models before bundling.

Source snapshots: [npm registry](https://registry.npmjs.org/) · [Termux packages](https://github.com/termux/termux-packages/tree/master/packages) · [Node release schedule](https://nodejs.org/en/about/previous-releases) · [SQLite](https://sqlite.org/changes.html) · [Sharp](https://sharp.pixelplumbing.com/install/) · [Kiwix](https://github.com/kiwix/kiwix-tools/releases) · [openZIM](https://github.com/openzim/libzim/releases) · [Ollama](https://github.com/ollama/ollama/releases) · [llama.cpp](https://github.com/ggml-org/llama.cpp/releases) · [Qdrant](https://github.com/qdrant/qdrant/releases) · [Redis](https://github.com/redis/redis/releases) · [Kolibri](https://pypi.org/project/kolibri/) · [pip](https://pypi.org/project/pip/) · [CyberChef](https://github.com/gchq/CyberChef/releases) · [FlatNotes](https://github.com/dullage/flatnotes/releases)

## Security and maintenance

`npm audit --package-lock-only --json` on the admin lockfile returned 74 affected package records including transitive effects (4 critical, 31 high, 38 moderate and 1 low). These counts describe the lockfile and advisory rules. Reachability on the deployed profile requires separate triage. MapLibre and tar are direct priorities. Investigate transitive cross-spawn and proxy-addr, then resolve remaining high findings including Axios, Sharp, Vite, Lucid and MySQL2. Review which findings are build-only and gate core and optional release artifacts independently. [MapLibre](https://github.com/advisories/GHSA-jrc7-96c5-q579) · [tar example](https://github.com/advisories/GHSA-7c32-79xj-j3jp) · [cross-spawn](https://github.com/advisories/GHSA-w3gc-668g-rf8f) · [proxy-addr](https://github.com/advisories/GHSA-jqcg-44mw-7w3h)

macOS install reported deprecated `gm@1.25.1`, `q@1.5.1`, `whatwg-encoding@3.1.1` and `glob@10.5.0`. Upgrade the parent or replace the integration. Verify `mysql2` removal against actual migration/export requirements. Auth and session are declared but effective authorization is absent from the audited kernel. Retain or replace them with tested auth support.

## Redistribution

The repository LICENSE is Apache-2.0. Root and admin manifests declare ISC, so resolve the inconsistent package metadata before distribution. For a release preserve applicable license texts, upstream notices, attribution and change notices. Generate a versioned SBOM from shipped artifacts, including native bundling and vendored browser assets. Record artifact origin, version, hash, sources and build instructions.

- Kiwix tools and Node libzim are GPL-family components. Verify the exact GPL terms and linking/distribution implications for the Node addon. Distributed covered binaries need corresponding source or another permitted method of offering source. Separate CLI use is worth evaluating as a different integration boundary. [Node libzim](https://github.com/openzim/node-libzim)
- Review the selected Redis licensing option and obligations, including the Termux Redis recipe's AGPL-3.0-only declaration. Check Sharp/libvips and linked LGPL libraries for notice, source and applicable relinking duties. [Redis licensing](https://redis.io/legal/licenses/) · [Termux libvips recipe](https://github.com/termux/termux-packages/blob/master/packages/libvips/build.sh)
- Verify upstream licenses for each release (including FlatNotes, Kolibri, CyberChef, Ollama, llama.cpp and Qdrant) and local font/glyph/sprite and OCR data licenses. Node/npm dependency package metadata is an inventory input and should be cross-checked against distributed license files.
- Validate media independently of code. Preserve OpenStreetMap/Protomaps attribution, applicable ODbL terms and notices and each ZIM/content pack or channel's underlying license. Record AI model redistribution, usage and attribution terms per model. SQLite is in the public domain upstream, with any bundled wrapper and third-party code reviewed separately. [OSM copyright](https://www.openstreetmap.org/copyright) · [SQLite copyright](https://sqlite.org/copyright.html)

## npm inventory

The admin lockfile contains 1,305 package locations across 1,151 distinct names. The manifest declares 86 direct dependencies including build/test dependencies. The tables group repeated installations by package name and list all resolved versions. The lockfile contains exact locations, dependencies, integrity, optionality, operating systems and CPU metadata. Platform-specific entries count as inventory even when npm skips them on the host. Latest versions come from official npm release metadata. License values here describe the locked packages. An em dash marks absent lockfile license metadata.

<details>
<summary>Direct runtime (64 names)</summary>

| Package | Locked version(s) | Latest stable | Locked license(s) | npm audit |
| --- | --- | --- | --- | --- |
| `@adonisjs/auth` | 9.6.0 | 10.1.1 | MIT | moderate |
| `@adonisjs/core` | 6.19.3 | 7.7.2 | MIT | moderate |
| `@adonisjs/cors` | 2.2.1 | 3.0.1 | MIT | moderate |
| `@adonisjs/inertia` | 3.1.1 | 5.0.6 | MIT | moderate |
| `@adonisjs/lucid` | 21.8.2 | 22.5.1 | MIT | high |
| `@adonisjs/session` | 7.7.1 | 8.4.0 | MIT | moderate |
| `@adonisjs/shield` | 8.2.0 | 9.0.1 | MIT | moderate |
| `@adonisjs/static` | 1.1.1 | 2.0.2 | MIT | moderate |
| `@adonisjs/transmit` | 2.0.2 | 3.0.3 | MIT | moderate |
| `@adonisjs/transmit-client` | 1.1.0 | 1.1.0 | MIT | — |
| `@adonisjs/vite` | 4.0.0 | 6.0.5 | MIT | moderate |
| `@chonkiejs/core` | 0.0.7 | 0.0.12 | MIT | — |
| `@headlessui/react` | 2.2.9 | 2.2.10 | MIT | — |
| `@inertiajs/react` | 2.3.13 | 3.11.0 | MIT | — |
| `@markdoc/markdoc` | 0.5.4 | 0.7.0 | MIT | — |
| `@openzim/libzim` | 4.0.0 | 4.7.0 | GPL-3.0 | moderate |
| `@protomaps/basemaps` | 5.7.0 | 5.7.2 | BSD-3-Clause | — |
| `@qdrant/js-client-rest` | 1.16.2 | 1.20.0 | Apache-2.0 | — |
| `@tabler/icons-react` | 3.36.1 | 3.56.0 | MIT | — |
| `@tailwindcss/vite` | 4.1.18 | 4.3.5 | MIT | — |
| `@tanstack/react-query` | 5.90.20 | 5.108.7 | MIT | — |
| `@tanstack/react-query-devtools` | 5.91.3 | 5.108.7 | MIT | — |
| `@tanstack/react-virtual` | 3.13.18 | 3.14.32 | MIT | — |
| `@uppy/core` | 5.2.0 | 6.3.2 | MIT | — |
| `@uppy/dashboard` | 5.1.0 | 6.0.3 | MIT | — |
| `@uppy/react` | 5.1.1 | 6.1.1 | MIT | — |
| `@vinejs/vine` | 3.0.1 | 4.4.0 | MIT | — |
| `@vitejs/plugin-react` | 4.7.0 | 6.3.1 | MIT | — |
| `autoprefixer` | 10.4.24 | 10.7.1 | MIT | — |
| `axios` | 1.15.0 | 1.22.0 | MIT | high |
| `better-sqlite3` | 12.6.2 | 13.2.0 | MIT | — |
| `bullmq` | 5.67.2 | 6.7.13 | MIT | moderate |
| `cheerio` | 1.2.0 | 1.2.0 | MIT | — |
| `compression` | 1.8.1 | 1.8.2 | MIT | high |
| `dockerode` | 4.0.9 | 5.0.1 | Apache-2.0 | moderate |
| `edge.js` | 6.4.0 | 6.5.2 | MIT | — |
| `fast-xml-parser` | 5.5.9 | 5.12.1 | MIT | moderate |
| `fuse.js` | 7.1.0 | 7.5.0 | Apache-2.0 | — |
| `jszip` | 3.10.1 | 3.10.2 | (MIT OR GPL-3.0-or-later) | — |
| `luxon` | 3.7.2 | 3.7.2 | MIT | — |
| `maplibre-gl` | 4.7.1 | 6.21.0 | BSD-3-Clause | critical |
| `mysql2` | 3.16.2 | 3.26.1 | MIT | high |
| `ollama` | 0.6.3 | 0.6.4 | MIT | — |
| `openai` | 6.27.0 | 7.71.0 | Apache-2.0 | — |
| `pdf-parse` | 2.4.5 | 2.4.5 | Apache-2.0 | — |
| `pdf2pic` | 3.2.0 | 3.2.0 | MIT | — |
| `pino-pretty` | 13.1.3 | 13.2.0 | MIT | — |
| `pmtiles` | 4.4.0 | 4.5.0 | BSD-3-Clause | — |
| `postcss` | 8.5.6 | 8.5.34 | MIT | high |
| `react` | 18.3.1, 19.2.4 | 19.3.1 | MIT | — |
| `react-adonis-transmit` | 1.0.1 | 1.0.1 | MIT | — |
| `react-dom` | 19.2.4 | 19.3.1 | MIT | — |
| `react-map-gl` | 8.1.0 | 8.1.3 | MIT | — |
| `react-markdown` | 10.1.0 | 10.1.0 | MIT | — |
| `reflect-metadata` | 0.2.2 | 0.2.2 | Apache-2.0 | — |
| `remark-gfm` | 4.0.1 | 4.0.1 | MIT | — |
| `sharp` | 0.34.5 | 0.35.6 | Apache-2.0 | high |
| `stopword` | 3.1.5 | 3.1.5 | MIT | — |
| `systeminformation` | 5.31.0 | 5.33.32 | — | high |
| `tailwindcss` | 4.1.18, 4.2.2 | 4.3.5 | MIT | — |
| `tar` | 7.5.11 | 8.1.5 | BlueOak-1.0.0 | critical |
| `tesseract.js` | 7.0.0 | 7.0.0 | Apache-2.0 | — |
| `url-join` | 5.0.0 | 6.0.0 | MIT | — |
| `yaml` | 2.8.3 | 2.9.1 | ISC | — |

</details>

<details>
<summary>Direct development (22 names)</summary>

| Package | Locked version(s) | Latest stable | Locked license(s) | npm audit |
| --- | --- | --- | --- | --- |
| `@adonisjs/assembler` | 7.8.2 | 8.6.2 | MIT | moderate |
| `@adonisjs/eslint-config` | 2.1.2 | 3.1.0 | MIT | — |
| `@adonisjs/prettier-config` | 1.4.5 | 1.5.0 | MIT | high |
| `@adonisjs/tsconfig` | 1.4.1 | 2.0.0 | MIT | — |
| `@japa/assert` | 4.2.0 | 4.2.0 | MIT | — |
| `@japa/plugin-adonisjs` | 4.0.0 | 5.2.0 | MIT | moderate |
| `@japa/runner` | 4.5.0 | 5.4.0 | MIT | — |
| `@swc/core` | 1.11.24 | 1.16.30 | Apache-2.0 | — |
| `@tanstack/eslint-plugin-query` | 5.91.4 | 5.108.7 | MIT | — |
| `@types/compression` | 1.8.1 | 1.8.1 | MIT | — |
| `@types/dockerode` | 4.0.1 | 4.0.2 | MIT | — |
| `@types/luxon` | 3.7.1 | 3.7.6 | MIT | — |
| `@types/node` | 18.19.130, 22.19.7, 24.10.10 | 26.6.11 | MIT | — |
| `@types/react` | 19.2.10 | 19.3.3 | MIT | — |
| `@types/react-dom` | 19.2.3 | 19.3.0 | MIT | — |
| `@types/stopword` | 2.0.3 | 2.0.3 | MIT | — |
| `eslint` | 9.39.2 | 10.16.0 | MIT | — |
| `hot-hook` | 0.4.0 | 1.1.0 | MIT | — |
| `prettier` | 3.8.1 | 3.10.2 | MIT | — |
| `ts-node-maintained` | 10.9.6 | 10.9.6 | MIT | — |
| `typescript` | 5.8.3 | 7.0.2 | Apache-2.0 | — |
| `vite` | 6.4.2 | 8.4.2 | MIT | high |

</details>

<details>
<summary>Transitive (1065 names)</summary>

| Package | Locked version(s) | Latest stable | Locked license(s) | npm audit |
| --- | --- | --- | --- | --- |
| `@adobe/css-tools` | 4.4.4 | 5.0.0 | MIT | — |
| `@adonisjs/ace` | 13.4.0 | 14.1.3 | MIT | — |
| `@adonisjs/application` | 8.4.2 | 9.1.1 | MIT | — |
| `@adonisjs/bodyparser` | 10.1.3 | 11.1.1 | MIT | high |
| `@adonisjs/config` | 5.0.3 | 6.1.0 | MIT | — |
| `@adonisjs/encryption` | 6.0.2 | 6.0.2 | MIT | — |
| `@adonisjs/env` | 6.2.0 | 7.1.1 | MIT | — |
| `@adonisjs/eslint-plugin` | 2.2.1 | 2.2.2 | MIT | — |
| `@adonisjs/events` | 9.0.2 | 10.2.0 | MIT | — |
| `@adonisjs/fold` | 10.2.1 | 11.1.1 | MIT | — |
| `@adonisjs/hash` | 9.1.1 | 10.1.1 | MIT | — |
| `@adonisjs/health` | 2.0.0 | 3.1.0 | MIT | — |
| `@adonisjs/http-server` | 7.8.1 | 9.4.1 | MIT | moderate |
| `@adonisjs/logger` | 6.0.7 | 7.1.1 | MIT | — |
| `@adonisjs/presets` | 2.6.4 | 3.0.0 | MIT | moderate |
| `@adonisjs/repl` | 4.1.2 | 5.0.0 | MIT | — |
| `@antfu/install-pkg` | 0.4.1, 1.1.0 | 2.1.0 | MIT | — |
| `@arr/every` | 1.0.1 | 1.0.1 | MIT | — |
| `@babel/code-frame` | 7.29.0 | 8.1.5 | MIT | — |
| `@babel/compat-data` | 7.29.0 | 8.1.5 | MIT | — |
| `@babel/core` | 7.29.0 | 8.1.5 | MIT | low |
| `@babel/generator` | 7.29.0 | 8.1.5 | MIT | — |
| `@babel/helper-compilation-targets` | 7.28.6 | 8.1.5 | MIT | — |
| `@babel/helper-globals` | 7.28.0 | 8.1.5 | MIT | — |
| `@babel/helper-module-imports` | 7.28.6 | 8.1.5 | MIT | — |
| `@babel/helper-module-transforms` | 7.28.6 | 8.1.5 | MIT | — |
| `@babel/helper-plugin-utils` | 7.28.6 | 8.1.5 | MIT | — |
| `@babel/helper-string-parser` | 7.27.1 | 8.1.5 | MIT | — |
| `@babel/helper-validator-identifier` | 7.28.5 | 8.1.5 | MIT | — |
| `@babel/helper-validator-option` | 7.27.1 | 8.1.5 | MIT | — |
| `@babel/helpers` | 7.28.6 | 8.1.5 | MIT | — |
| `@babel/parser` | 7.29.0 | 8.1.5 | MIT | — |
| `@babel/plugin-transform-react-jsx-self` | 7.27.1 | 7.29.7 | MIT | — |
| `@babel/plugin-transform-react-jsx-source` | 7.27.1 | 7.29.7 | MIT | — |
| `@babel/template` | 7.28.6 | 8.1.5 | MIT | — |
| `@babel/traverse` | 7.29.0 | 8.1.5 | MIT | — |
| `@babel/types` | 7.29.0 | 8.1.5 | MIT | — |
| `@balena/dockerignore` | 1.0.2 | 1.0.2 | Apache-2.0 | — |
| `@borewit/text-codec` | 0.2.1 | 0.2.3 | MIT | — |
| `@boringnode/bus` | 0.7.1 | 0.10.0 | MIT | — |
| `@boringnode/transmit` | 0.2.2 | 0.4.4 | MIT | — |
| `@chevrotain/cst-dts-gen` | 11.1.1 | 13.2.0 | Apache-2.0 | high |
| `@chevrotain/gast` | 11.1.1 | 13.2.0 | Apache-2.0 | high |
| `@chevrotain/regexp-to-ast` | 11.1.1 | 13.2.0 | Apache-2.0 | — |
| `@chevrotain/types` | 11.1.1 | 13.2.0 | Apache-2.0 | — |
| `@chevrotain/utils` | 11.1.1 | 13.2.0 | Apache-2.0 | — |
| `@chonkiejs/chunk` | 0.9.3 | 0.10.1 | MIT OR Apache-2.0 | — |
| `@colors/colors` | 1.5.0 | 1.6.1 | MIT | — |
| `@cspotcode/source-map-support` | 0.8.1 | 0.8.1 | MIT | — |
| `@emnapi/core` | 1.7.1 | 1.11.3 | MIT | — |
| `@emnapi/runtime` | 1.7.1, 1.8.1 | 1.11.3 | MIT | — |
| `@emnapi/wasi-threads` | 1.1.0 | 2.3.0 | MIT | — |
| `@esbuild/aix-ppc64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/android-arm` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/android-arm64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/android-x64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/darwin-arm64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/darwin-x64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/freebsd-arm64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/freebsd-x64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-arm` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-arm64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-ia32` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-loong64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-mips64el` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-ppc64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-riscv64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-s390x` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/linux-x64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/netbsd-arm64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/netbsd-x64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/openbsd-arm64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/openbsd-x64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/openharmony-arm64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/sunos-x64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/win32-arm64` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/win32-ia32` | 0.25.12 | 0.28.2 | MIT | — |
| `@esbuild/win32-x64` | 0.25.12 | 0.28.2 | MIT | — |
| `@eslint-community/eslint-utils` | 4.9.1 | 4.10.1 | MIT | — |
| `@eslint-community/regexpp` | 4.12.2 | 4.12.4 | MIT | — |
| `@eslint/config-array` | 0.21.1 | 0.23.7 | Apache-2.0 | — |
| `@eslint/config-helpers` | 0.4.2 | 0.7.0 | Apache-2.0 | — |
| `@eslint/core` | 0.15.2, 0.17.0 | 1.2.1 | Apache-2.0 | — |
| `@eslint/eslintrc` | 3.3.3 | 3.3.7 | MIT | — |
| `@eslint/js` | 9.39.2 | 10.0.1 | MIT | — |
| `@eslint/object-schema` | 2.1.7 | 3.0.5 | Apache-2.0 | — |
| `@eslint/plugin-kit` | 0.3.5, 0.4.1 | 0.7.3 | Apache-2.0 | — |
| `@faker-js/faker` | 9.9.0 | 10.6.0 | MIT | high |
| `@floating-ui/core` | 1.7.4 | 1.8.0 | MIT | — |
| `@floating-ui/dom` | 1.7.5 | 1.8.0 | MIT | — |
| `@floating-ui/react` | 0.26.28 | 0.27.20 | MIT | — |
| `@floating-ui/react-dom` | 2.1.7 | 2.1.9 | MIT | — |
| `@floating-ui/utils` | 0.2.10 | 0.2.12 | MIT | — |
| `@grpc/grpc-js` | 1.14.3 | 1.14.7 | Apache-2.0 | high |
| `@grpc/proto-loader` | 0.7.15, 0.8.0 | 0.8.1 | Apache-2.0 | — |
| `@humanfs/core` | 0.19.1 | 0.20.0 | Apache-2.0 | — |
| `@humanfs/node` | 0.16.7 | 0.17.0 | Apache-2.0 | moderate |
| `@humanwhocodes/module-importer` | 1.0.1 | 1.0.1 | Apache-2.0 | — |
| `@humanwhocodes/retry` | 0.4.3 | 0.4.3 | Apache-2.0 | — |
| `@img/colour` | 1.0.0 | 1.1.0 | MIT | — |
| `@img/sharp-darwin-arm64` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-darwin-x64` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-libvips-darwin-arm64` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-darwin-x64` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-linux-arm` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-linux-arm64` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-linux-ppc64` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-linux-riscv64` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-linux-s390x` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-linux-x64` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-linuxmusl-arm64` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-libvips-linuxmusl-x64` | 1.2.4 | 1.3.5 | LGPL-3.0-or-later | — |
| `@img/sharp-linux-arm` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-linux-arm64` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-linux-ppc64` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-linux-riscv64` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-linux-s390x` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-linux-x64` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-linuxmusl-arm64` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-linuxmusl-x64` | 0.34.5 | 0.35.6 | Apache-2.0 | — |
| `@img/sharp-wasm32` | 0.34.5 | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later AND MIT | — |
| `@img/sharp-win32-arm64` | 0.34.5 | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later | — |
| `@img/sharp-win32-ia32` | 0.34.5 | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later | — |
| `@img/sharp-win32-x64` | 0.34.5 | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later | — |
| `@inertiajs/core` | 2.3.13 | 3.11.0 | MIT | — |
| `@ioredis/commands` | 1.5.0 | 2.4.0 | MIT | — |
| `@isaacs/cliui` | 8.0.2 | 9.0.0 | ISC | — |
| `@isaacs/fs-minipass` | 4.0.1 | 4.0.1 | ISC | — |
| `@japa/core` | 10.3.0 | 10.4.0 | MIT | — |
| `@japa/errors-printer` | 4.1.4 | 4.1.4 | MIT | — |
| `@jest/diff-sequences` | 30.0.1 | 30.5.0 | MIT | — |
| `@jest/expect-utils` | 30.2.0 | 30.5.2 | MIT | — |
| `@jest/get-type` | 30.1.0 | 30.5.0 | MIT | — |
| `@jest/pattern` | 30.0.1 | 30.5.0 | MIT | — |
| `@jest/schemas` | 30.0.5 | 30.5.0 | MIT | — |
| `@jest/types` | 30.2.0 | 30.5.1 | MIT | — |
| `@jridgewell/gen-mapping` | 0.3.13 | 0.3.13 | MIT | — |
| `@jridgewell/remapping` | 2.3.5 | 2.3.5 | MIT | — |
| `@jridgewell/resolve-uri` | 3.1.2 | 3.1.3 | MIT | — |
| `@jridgewell/sourcemap-codec` | 1.5.5 | 1.6.0 | MIT | — |
| `@jridgewell/trace-mapping` | 0.3.31, 0.3.9 | 0.3.31 | MIT | — |
| `@js-sdsl/ordered-map` | 4.4.2 | 4.4.2 | MIT | — |
| `@mapbox/geojson-rewind` | 0.5.2 | 0.6.0 | ISC | — |
| `@mapbox/jsonlint-lines-primitives` | 2.0.2 | 2.0.3 | — | — |
| `@mapbox/point-geometry` | 0.1.0 | 1.1.0 | ISC | — |
| `@mapbox/tiny-sdf` | 2.0.7 | 2.3.0 | BSD-2-Clause | — |
| `@mapbox/unitbezier` | 0.0.1 | 1.0.0 | BSD-2-Clause | — |
| `@mapbox/vector-tile` | 1.3.1 | 3.0.0 | BSD-3-Clause | — |
| `@mapbox/whoots-js` | 3.1.0 | 3.1.0 | ISC | — |
| `@maplibre/maplibre-gl-style-spec` | 19.3.3, 20.4.0 | 27.1.0 | ISC | — |
| `@msgpackr-extract/msgpackr-extract-darwin-arm64` | 3.0.3 | 3.0.7 | MIT | — |
| `@msgpackr-extract/msgpackr-extract-darwin-x64` | 3.0.3 | 3.0.7 | MIT | — |
| `@msgpackr-extract/msgpackr-extract-linux-arm` | 3.0.3 | 3.0.7 | MIT | — |
| `@msgpackr-extract/msgpackr-extract-linux-arm64` | 3.0.3 | 3.0.7 | MIT | — |
| `@msgpackr-extract/msgpackr-extract-linux-x64` | 3.0.3 | 3.0.7 | MIT | — |
| `@msgpackr-extract/msgpackr-extract-win32-x64` | 3.0.3 | 3.0.7 | MIT | — |
| `@napi-rs/canvas` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-android-arm64` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-darwin-arm64` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-darwin-x64` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-linux-arm-gnueabihf` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-linux-arm64-gnu` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-linux-arm64-musl` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-linux-riscv64-gnu` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-linux-x64-gnu` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-linux-x64-musl` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/canvas-win32-x64-msvc` | 0.1.80 | 1.2.1 | MIT | — |
| `@napi-rs/wasm-runtime` | 1.1.0 | 1.3.0 | MIT | — |
| `@noble/hashes` | 1.8.0 | 2.5.0 | MIT | — |
| `@nodelib/fs.scandir` | 2.1.5 | 4.0.1 | MIT | — |
| `@nodelib/fs.stat` | 2.0.5 | 4.0.0 | MIT | — |
| `@nodelib/fs.walk` | 1.2.8 | 3.0.1 | MIT | — |
| `@npmcli/agent` | 3.0.0 | 5.0.2 | ISC | — |
| `@npmcli/fs` | 4.0.0 | 6.0.0 | ISC | — |
| `@paralleldrive/cuid2` | 2.3.1 | 3.3.0 | MIT | — |
| `@phc/format` | 1.0.0 | 1.0.0 | MIT | — |
| `@pinojs/redact` | 0.4.0 | 0.4.0 | MIT | — |
| `@pkgjs/parseargs` | 0.11.0 | 0.11.0 | MIT | — |
| `@pkgr/core` | 0.2.9 | 0.3.6 | MIT | — |
| `@poppinss/chokidar-ts` | 4.1.9 | 4.1.9 | MIT | — |
| `@poppinss/cliui` | 6.7.0 | 6.8.1 | MIT | — |
| `@poppinss/colors` | 4.1.6 | 4.1.6 | MIT | — |
| `@poppinss/dumper` | 0.6.5 | 0.7.0 | MIT | — |
| `@poppinss/exception` | 1.2.3 | 1.2.3 | MIT | — |
| `@poppinss/hooks` | 7.3.0 | 7.3.1 | MIT | — |
| `@poppinss/inspect` | 1.0.1 | 1.0.1 | MIT | — |
| `@poppinss/macroable` | 1.1.0 | 1.1.2 | MIT | — |
| `@poppinss/matchit` | 3.2.0 | 3.2.0 | MIT | — |
| `@poppinss/middleware` | 3.2.7 | 3.2.7 | MIT | — |
| `@poppinss/multiparty` | 2.0.1 | 3.0.1 | MIT | — |
| `@poppinss/object-builder` | 1.1.0 | 1.1.0 | MIT | — |
| `@poppinss/prompts` | 3.1.6 | 3.1.6 | MIT | — |
| `@poppinss/string` | 1.7.1 | 1.7.4 | MIT | — |
| `@poppinss/types` | 1.2.1 | 1.2.1 | MIT | — |
| `@poppinss/utils` | 6.10.1, 7.0.0-next.6 | 7.2.0 | MIT | — |
| `@poppinss/validator-lite` | 2.1.2 | 2.1.2 | MIT | — |
| `@protobufjs/aspromise` | 1.1.2 | 1.1.2 | BSD-3-Clause | — |
| `@protobufjs/base64` | 1.1.2 | 1.1.2 | BSD-3-Clause | — |
| `@protobufjs/codegen` | 2.0.4 | 2.0.5 | BSD-3-Clause | — |
| `@protobufjs/eventemitter` | 1.1.0 | 1.1.1 | BSD-3-Clause | — |
| `@protobufjs/fetch` | 1.1.0 | 1.1.1 | BSD-3-Clause | — |
| `@protobufjs/float` | 1.0.2 | 1.0.2 | BSD-3-Clause | — |
| `@protobufjs/inquire` | 1.1.0 | 1.1.2 | BSD-3-Clause | — |
| `@protobufjs/path` | 1.1.2 | 1.1.2 | BSD-3-Clause | — |
| `@protobufjs/pool` | 1.1.0 | 1.1.0 | BSD-3-Clause | — |
| `@protobufjs/utf8` | 1.1.0 | 1.1.2 | BSD-3-Clause | moderate |
| `@qdrant/openapi-typescript-fetch` | 1.2.6 | 1.2.6 | MIT | — |
| `@react-aria/focus` | 3.21.3 | 3.22.1 | Apache-2.0 | — |
| `@react-aria/interactions` | 3.26.0 | 3.28.1 | Apache-2.0 | — |
| `@react-aria/ssr` | 3.9.10 | 3.10.1 | Apache-2.0 | — |
| `@react-aria/utils` | 3.32.0 | 3.34.1 | Apache-2.0 | — |
| `@react-stately/flags` | 3.1.2 | 3.2.1 | Apache-2.0 | — |
| `@react-stately/utils` | 3.11.0 | 3.12.1 | Apache-2.0 | — |
| `@react-types/shared` | 3.32.1 | 3.37.1 | Apache-2.0 | — |
| `@rolldown/pluginutils` | 1.0.0-beta.27 | 1.1.1 | MIT | — |
| `@rollup/rollup-android-arm-eabi` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-android-arm64` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-darwin-arm64` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-darwin-x64` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-freebsd-arm64` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-freebsd-x64` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-arm-gnueabihf` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-arm-musleabihf` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-arm64-gnu` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-arm64-musl` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-loong64-gnu` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-loong64-musl` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-ppc64-gnu` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-ppc64-musl` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-riscv64-gnu` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-riscv64-musl` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-s390x-gnu` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-x64-gnu` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-linux-x64-musl` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-openbsd-x64` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-openharmony-arm64` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-win32-arm64-msvc` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-win32-ia32-msvc` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-win32-x64-gnu` | 4.59.0 | 4.70.0 | MIT | — |
| `@rollup/rollup-win32-x64-msvc` | 4.59.0 | 4.70.0 | MIT | — |
| `@sec-ant/readable-stream` | 0.4.1 | 0.7.1 | MIT | — |
| `@sinclair/typebox` | 0.34.48 | 0.34.52 | MIT | — |
| `@sindresorhus/is` | 6.3.1, 7.2.0 | 8.1.0 | MIT | — |
| `@sindresorhus/merge-streams` | 2.3.0, 4.0.0 | 4.0.0 | MIT | — |
| `@speed-highlight/core` | 1.2.14 | 2.2.3 | CC0-1.0 | — |
| `@stylistic/eslint-plugin` | 5.7.1 | 6.1.0 | MIT | — |
| `@swc/core-darwin-arm64` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/core-darwin-x64` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/core-linux-arm-gnueabihf` | 1.11.24 | 1.16.30 | Apache-2.0 | — |
| `@swc/core-linux-arm64-gnu` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/core-linux-arm64-musl` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/core-linux-x64-gnu` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/core-linux-x64-musl` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/core-win32-arm64-msvc` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/core-win32-ia32-msvc` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/core-win32-x64-msvc` | 1.11.24 | 1.16.30 | Apache-2.0 AND MIT | — |
| `@swc/counter` | 0.1.3 | 0.1.3 | Apache-2.0 | — |
| `@swc/helpers` | 0.5.18 | 0.5.24 | Apache-2.0 | — |
| `@swc/types` | 0.1.25 | 0.1.28 | Apache-2.0 | — |
| `@tabler/icons` | 3.36.1 | 3.56.0 | MIT | — |
| `@tailwindcss/node` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-android-arm64` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-darwin-arm64` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-darwin-x64` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-freebsd-x64` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-linux-arm-gnueabihf` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-linux-arm64-gnu` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-linux-arm64-musl` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-linux-x64-gnu` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-linux-x64-musl` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-wasm32-wasi` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-win32-arm64-msvc` | 4.1.18 | 4.3.5 | MIT | — |
| `@tailwindcss/oxide-win32-x64-msvc` | 4.1.18 | 4.3.5 | MIT | — |
| `@tanstack/query-core` | 5.90.20 | 5.108.7 | MIT | — |
| `@tanstack/query-devtools` | 5.93.0 | 5.108.7 | MIT | — |
| `@tanstack/virtual-core` | 3.13.18 | 3.19.17 | MIT | — |
| `@tokenizer/inflate` | 0.4.1 | 0.6.1 | MIT | — |
| `@tokenizer/token` | 0.3.0 | 0.3.0 | MIT | — |
| `@transloadit/prettier-bytes` | 0.3.5 | 2.0.0 | MIT | — |
| `@ts-morph/common` | 0.24.0 | 0.29.1 | MIT | moderate |
| `@tsconfig/node10` | 1.0.12 | 1.0.14 | MIT | — |
| `@tsconfig/node12` | 1.0.11 | 12.1.9 | MIT | — |
| `@tsconfig/node14` | 1.0.3 | 14.1.10 | MIT | — |
| `@tsconfig/node16` | 1.0.4 | 16.1.10 | MIT | — |
| `@tuyau/utils` | 0.0.7 | 0.0.9 | ISC | — |
| `@tybys/wasm-util` | 0.10.1 | 0.11.0 | MIT | — |
| `@types/babel__core` | 7.20.5 | 7.20.5 | MIT | — |
| `@types/babel__generator` | 7.27.0 | 7.27.0 | MIT | — |
| `@types/babel__template` | 7.4.4 | 7.4.4 | MIT | — |
| `@types/babel__traverse` | 7.28.0 | 7.28.0 | MIT | — |
| `@types/bindings` | 1.5.5 | 1.5.5 | MIT | — |
| `@types/body-parser` | 1.19.6 | 2.2.0 | MIT | — |
| `@types/chai` | 5.2.3 | 5.2.3 | MIT | — |
| `@types/connect` | 3.4.38 | 3.4.38 | MIT | — |
| `@types/debug` | 4.1.12 | 4.1.13 | MIT | — |
| `@types/deep-eql` | 4.0.2 | 4.0.2 | MIT | — |
| `@types/docker-modem` | 3.0.6 | 3.0.6 | MIT | — |
| `@types/estree` | 1.0.8 | 1.0.11 | MIT | — |
| `@types/estree-jsx` | 1.0.5 | 1.0.5 | MIT | — |
| `@types/express` | 5.0.6 | 5.0.6 | MIT | — |
| `@types/express-serve-static-core` | 5.1.1 | 5.1.3 | MIT | — |
| `@types/geojson` | 7946.0.16 | 7946.0.16 | MIT | — |
| `@types/geojson-vt` | 3.2.5 | 3.2.5 | MIT | — |
| `@types/hast` | 3.0.4 | 3.0.5 | MIT | — |
| `@types/he` | 1.2.3 | 1.2.3 | MIT | — |
| `@types/http-errors` | 2.0.5 | 2.0.5 | MIT | — |
| `@types/istanbul-lib-coverage` | 2.0.6 | 2.0.6 | MIT | — |
| `@types/istanbul-lib-report` | 3.0.3 | 3.0.3 | MIT | — |
| `@types/istanbul-reports` | 3.0.4 | 3.0.4 | MIT | — |
| `@types/jest` | 30.0.0 | 30.0.0 | MIT | — |
| `@types/json-schema` | 7.0.15 | 7.0.15 | MIT | — |
| `@types/linkify-it` | 3.0.5 | 5.0.0 | MIT | — |
| `@types/lodash` | 4.17.23 | 4.17.28 | MIT | — |
| `@types/lodash-es` | 4.17.12 | 4.17.12 | MIT | — |
| `@types/mapbox__point-geometry` | 0.1.4 | 1.0.87 | MIT | — |
| `@types/mapbox__vector-tile` | 1.3.4 | 2.0.0 | MIT | — |
| `@types/markdown-it` | 12.2.3 | 14.2.0 | MIT | — |
| `@types/mdast` | 4.0.4 | 4.0.4 | MIT | — |
| `@types/mdurl` | 2.0.0 | 2.0.0 | MIT | — |
| `@types/ms` | 2.1.0 | 2.1.0 | MIT | — |
| `@types/normalize-package-data` | 2.4.4 | 2.4.4 | MIT | — |
| `@types/pbf` | 3.0.5 | 3.0.5 | MIT | — |
| `@types/pluralize` | 0.0.33 | 0.0.33 | MIT | — |
| `@types/qs` | 6.14.0 | 6.15.1 | MIT | — |
| `@types/range-parser` | 1.2.7 | 1.2.7 | MIT | — |
| `@types/send` | 1.2.1 | 1.2.1 | MIT | — |
| `@types/serve-static` | 2.2.0 | 2.2.0 | MIT | — |
| `@types/ssh2` | 1.15.5 | 1.15.6 | MIT | — |
| `@types/stack-utils` | 2.0.3 | 2.0.3 | MIT | — |
| `@types/supercluster` | 7.1.3 | 7.1.3 | MIT | — |
| `@types/unist` | 2.0.11, 3.0.3 | 3.0.3 | MIT | — |
| `@types/validator` | 13.15.10 | 13.15.11 | MIT | — |
| `@types/yargs` | 17.0.35 | 17.0.35 | MIT | — |
| `@types/yargs-parser` | 21.0.3 | 21.0.3 | MIT | — |
| `@typescript-eslint/eslint-plugin` | 8.54.0 | 8.75.0 | MIT | moderate |
| `@typescript-eslint/parser` | 8.54.0 | 8.75.0 | MIT | moderate |
| `@typescript-eslint/project-service` | 8.54.0 | 8.75.0 | MIT | — |
| `@typescript-eslint/scope-manager` | 8.54.0 | 8.75.0 | MIT | — |
| `@typescript-eslint/tsconfig-utils` | 8.54.0 | 8.75.0 | MIT | — |
| `@typescript-eslint/type-utils` | 8.54.0 | 8.75.0 | MIT | moderate |
| `@typescript-eslint/types` | 8.54.0 | 8.75.0 | MIT | — |
| `@typescript-eslint/typescript-estree` | 8.54.0 | 8.75.0 | MIT | moderate |
| `@typescript-eslint/utils` | 8.54.0 | 8.75.0 | MIT | moderate |
| `@typescript-eslint/visitor-keys` | 8.54.0 | 8.75.0 | MIT | — |
| `@ungap/structured-clone` | 1.3.0 | 1.4.0 | ISC | — |
| `@uppy/components` | 1.1.0 | 2.1.1 | MIT | — |
| `@uppy/provider-views` | 5.2.2 | 5.2.2 | MIT | — |
| `@uppy/store-default` | 5.0.0 | 5.0.0 | MIT | — |
| `@uppy/thumbnail-generator` | 5.1.0 | 6.0.2 | MIT | — |
| `@uppy/utils` | 7.1.5 | 7.2.0 | MIT | — |
| `@vavite/multibuild` | 5.1.0 | 5.1.0 | MIT | — |
| `@vinejs/compiler` | 3.0.0 | 4.2.0 | MIT | — |
| `@vis.gl/react-mapbox` | 8.1.0 | 8.1.3 | MIT | — |
| `@vis.gl/react-maplibre` | 8.1.0 | 8.1.3 | MIT | — |
| `abbrev` | 3.0.1 | 5.0.0 | ISC | — |
| `abstract-logging` | 2.0.1 | 2.0.1 | MIT | — |
| `accepts` | 1.3.8 | 1.3.9 | MIT | — |
| `acorn` | 8.15.0 | 8.19.0 | MIT | — |
| `acorn-jsx` | 5.3.2 | 5.3.2 | MIT | — |
| `acorn-walk` | 8.3.4 | 8.3.5 | MIT | — |
| `agent-base` | 7.1.4 | 9.0.0 | MIT | — |
| `ajv` | 6.12.6 | 8.20.0 | MIT | moderate |
| `ansi-colors` | 4.1.3 | 4.1.3 | MIT | — |
| `ansi-escapes` | 7.2.0 | 7.3.0 | MIT | — |
| `ansi-regex` | 5.0.1, 6.2.2 | 6.6.0 | MIT | — |
| `ansi-styles` | 4.3.0, 5.2.0, 6.2.3 | 7.0.0 | MIT | — |
| `arg` | 4.1.3 | 5.0.2 | MIT | — |
| `argparse` | 2.0.1 | 3.0.4 | Python-2.0 | — |
| `arr-union` | 3.1.0 | 3.1.0 | MIT | — |
| `array-parallel` | 0.1.3 | 0.1.3 | MIT | — |
| `array-series` | 0.1.5 | 0.1.5 | MIT | — |
| `as-table` | 1.0.55 | 1.0.55 | MIT | — |
| `asn1` | 0.2.6 | 0.2.6 | MIT | — |
| `assertion-error` | 2.0.1 | 2.0.1 | MIT | — |
| `assign-symbols` | 1.0.0 | 2.0.2 | MIT | — |
| `astring` | 1.9.0 | 1.9.0 | MIT | — |
| `async-retry` | 1.3.3 | 1.3.3 | MIT | — |
| `asynckit` | 0.4.0 | 0.5.0 | MIT | — |
| `atomic-sleep` | 1.0.0 | 1.0.0 | MIT | — |
| `aws-ssl-profiles` | 1.1.2 | 1.1.2 | MIT | — |
| `bail` | 2.0.2 | 2.0.2 | MIT | — |
| `balanced-match` | 1.0.2, 4.0.4 | 5.0.0 | MIT | — |
| `base64-js` | 1.5.1 | 1.5.1 | MIT | — |
| `baseline-browser-mapping` | 2.9.19 | 2.11.43 | Apache-2.0 | moderate |
| `basic-auth` | 2.0.1 | 3.1.0 | MIT | — |
| `bcrypt-pbkdf` | 1.0.2 | 1.0.2 | BSD-3-Clause | — |
| `bindings` | 1.5.0 | 1.5.0 | MIT | — |
| `bl` | 4.1.0 | 7.0.19 | MIT | — |
| `bmp-js` | 0.1.0 | 0.1.0 | MIT | — |
| `boolbase` | 1.0.0 | 2.0.0 | ISC | — |
| `brace-expansion` | 1.1.12, 5.0.3 | 5.1.4 | MIT | high |
| `braces` | 3.0.3 | 3.0.3 | MIT | — |
| `browserslist` | 4.28.1 | 4.29.6 | MIT | high |
| `buffer` | 5.7.1 | 6.0.3 | MIT | — |
| `buildcheck` | 0.0.7 | 0.0.7 | — | — |
| `builtin-modules` | 5.0.0 | 5.5.0 | MIT | — |
| `bytes` | 3.1.2 | 3.1.2 | MIT | — |
| `bytewise` | 1.1.0 | 1.1.0 | MIT | — |
| `bytewise-core` | 1.2.3 | 1.2.3 | MIT | — |
| `cac` | 6.7.14 | 7.1.1 | MIT | — |
| `cacache` | 19.0.1 | 21.0.2 | ISC | moderate |
| `call-bind-apply-helpers` | 1.0.2 | 1.0.2 | MIT | — |
| `call-bound` | 1.0.4 | 1.0.4 | MIT | — |
| `callsites` | 3.1.0 | 4.2.0 | MIT | — |
| `camelcase` | 8.0.0 | 10.0.0 | MIT | — |
| `caniuse-lite` | 1.0.30001766 | 1.0.30001832 | CC-BY-4.0 | — |
| `case-anything` | 3.1.2 | 3.1.7 | MIT | — |
| `ccount` | 2.0.1 | 2.0.1 | MIT | — |
| `chai` | 6.2.2 | 6.3.0 | MIT | — |
| `chalk` | 4.1.2 | 6.0.1 | MIT | — |
| `change-case` | 5.4.4 | 5.4.4 | MIT | — |
| `character-entities` | 2.0.2 | 2.0.2 | MIT | — |
| `character-entities-html4` | 2.1.0 | 2.1.0 | MIT | — |
| `character-entities-legacy` | 3.0.0 | 3.0.0 | MIT | — |
| `character-reference-invalid` | 2.0.1 | 2.0.1 | MIT | — |
| `check-disk-space` | 3.4.0 | 4.0.0 | MIT | — |
| `cheerio-select` | 2.1.0 | 2.1.0 | BSD-2-Clause | — |
| `chevrotain` | 11.1.1 | 13.2.0 | Apache-2.0 | high |
| `chokidar` | 4.0.3 | 6.0.0 | MIT | — |
| `chownr` | 1.1.4, 3.0.0 | 3.0.0 | BlueOak-1.0.0, ISC | — |
| `ci-info` | 4.4.0 | 4.5.0 | MIT | — |
| `classnames` | 2.5.1 | 2.5.1 | MIT | — |
| `clean-regexp` | 1.0.0 | 1.0.0 | MIT | — |
| `cli-cursor` | 5.0.0 | 5.0.0 | MIT | — |
| `cli-table3` | 0.6.5 | 0.6.5 | MIT | — |
| `cli-truncate` | 5.1.1 | 6.2.0 | MIT | — |
| `cliui` | 8.0.1 | 9.0.1 | ISC | — |
| `clsx` | 2.1.1 | 2.1.1 | MIT | — |
| `cluster-key-slot` | 1.1.2 | 1.1.2 | Apache-2.0 | — |
| `code-block-writer` | 13.0.3 | 13.0.3 | MIT | — |
| `color-convert` | 2.0.1 | 3.1.3 | MIT | — |
| `color-name` | 1.1.4 | 2.1.1 | MIT | — |
| `colorette` | 2.0.19 | 2.0.20 | MIT | — |
| `combined-stream` | 1.0.8 | 1.0.8 | MIT | — |
| `comma-separated-tokens` | 2.0.3 | 2.0.3 | MIT | — |
| `commander` | 10.0.1 | 15.1.0 | MIT | — |
| `common-path-prefix` | 3.0.0 | 3.0.0 | ISC | — |
| `compressible` | 2.0.18 | 3.0.0 | MIT | — |
| `concat-map` | 0.0.1 | 0.0.2 | MIT | — |
| `content-disposition` | 0.5.4 | 3.1.0 | MIT | — |
| `content-type` | 1.0.5 | 3.1.1 | MIT | — |
| `convert-hrtime` | 5.0.0 | 5.0.0 | MIT | — |
| `convert-source-map` | 2.0.0 | 2.0.0 | MIT | — |
| `cookie` | 0.7.2, 1.1.1 | 2.0.2 | MIT | — |
| `cookie-es` | 2.0.0 | 3.1.1 | MIT | — |
| `copy-file` | 11.1.0 | 11.1.0 | MIT | — |
| `core-js-compat` | 3.48.0 | 3.51.0 | MIT | — |
| `core-util-is` | 1.0.3 | 1.0.3 | MIT | — |
| `cpu-features` | 0.0.10 | 0.0.10 | — | — |
| `cpy` | 11.1.0 | 13.2.3 | MIT | — |
| `create-require` | 1.1.1 | 1.1.1 | MIT | — |
| `cron-parser` | 4.9.0 | 5.10.7 | MIT | — |
| `cross-spawn` | 7.0.6 | 8.0.0 | MIT | critical |
| `csrf` | 3.1.0 | 3.1.0 | MIT | — |
| `css-select` | 5.2.2 | 7.0.0 | BSD-2-Clause | — |
| `css-what` | 6.2.2 | 8.1.0 | BSD-2-Clause | — |
| `csstype` | 3.2.3 | 3.2.4 | MIT | — |
| `data-uri-to-buffer` | 2.0.2 | 8.0.0 | MIT | — |
| `dateformat` | 4.6.3 | 5.0.5 | MIT | — |
| `dayjs` | 1.11.19 | 1.11.23 | MIT | — |
| `debug` | 2.6.9, 3.2.7, 4.3.4, 4.4.3 | 4.4.3 | MIT | — |
| `decode-named-character-reference` | 1.3.0 | 1.3.0 | MIT | — |
| `decompress-response` | 6.0.0 | 10.0.0 | MIT | — |
| `dedent` | 1.7.1 | 1.7.2 | MIT | — |
| `deep-extend` | 0.6.0 | 0.6.0 | MIT | — |
| `deep-is` | 0.1.4 | 0.1.4 | MIT | — |
| `delayed-stream` | 1.0.0 | 1.0.0 | MIT | — |
| `denque` | 2.1.0 | 2.1.0 | Apache-2.0 | — |
| `depd` | 2.0.0 | 2.0.0 | MIT | — |
| `dequal` | 2.0.3 | 2.0.3 | MIT | — |
| `destroy` | 1.2.0 | 1.2.0 | MIT | — |
| `detect-libc` | 2.1.2 | 2.1.2 | Apache-2.0 | — |
| `devlop` | 1.1.0 | 1.1.0 | MIT | — |
| `diff` | 4.0.4 | 9.0.0 | BSD-3-Clause | — |
| `dlv` | 1.1.3 | 1.1.3 | MIT | — |
| `docker-modem` | 5.0.6 | 5.0.7 | Apache-2.0 | — |
| `dom-serializer` | 2.0.0 | 3.2.0 | MIT | — |
| `domelementtype` | 2.3.0 | 3.0.0 | BSD-2-Clause | — |
| `domhandler` | 5.0.3 | 6.0.1 | BSD-2-Clause | — |
| `domutils` | 3.2.2 | 4.1.2 | BSD-2-Clause | — |
| `dotenv` | 16.6.1, 17.2.3 | 18.0.10 | BSD-2-Clause | — |
| `dunder-proto` | 1.0.1 | 1.0.1 | MIT | — |
| `earcut` | 3.0.2 | 3.2.4 | ISC | — |
| `eastasianwidth` | 0.2.0 | 0.3.0 | MIT | — |
| `edge-error` | 4.0.2 | 4.0.2 | MIT | — |
| `edge-lexer` | 6.0.4 | 6.0.5 | MIT | — |
| `edge-parser` | 9.1.0 | 9.1.1 | MIT | — |
| `edgejs-parser` | 0.2.18 | 0.2.19 | MIT | high |
| `ee-first` | 1.1.1 | 1.1.1 | MIT | — |
| `electron-to-chromium` | 1.5.283 | 1.5.502 | ISC | — |
| `emittery` | 1.2.0 | 2.2.0 | MIT | — |
| `emoji-regex` | 10.6.0, 8.0.0, 9.2.2 | 11.0.0 | MIT | — |
| `encodeurl` | 2.0.0 | 3.0.1 | MIT | — |
| `encoding` | 0.1.13 | 0.1.14 | MIT | — |
| `encoding-sniffer` | 0.2.1 | 1.0.2 | MIT | — |
| `end-of-stream` | 1.4.5 | 1.4.5 | MIT | — |
| `enhanced-resolve` | 5.18.4 | 5.27.2 | MIT | — |
| `enquirer` | 2.4.1 | 2.4.1 | MIT | — |
| `entities` | 4.5.0, 6.0.1, 7.0.1 | 9.0.0 | BSD-2-Clause | — |
| `env-paths` | 2.2.1 | 4.0.0 | MIT | — |
| `environment` | 1.1.0 | 1.1.0 | MIT | — |
| `err-code` | 2.0.3 | 3.0.1 | MIT | — |
| `error-stack-parser-es` | 1.0.5 | 2.0.1 | MIT | — |
| `es-define-property` | 1.0.1 | 1.0.1 | MIT | — |
| `es-errors` | 1.3.0 | 1.3.0 | MIT | — |
| `es-module-lexer` | 1.7.0 | 3.0.5 | MIT | — |
| `es-object-atoms` | 1.1.1 | 1.1.2 | MIT | — |
| `es-set-tostringtag` | 2.1.0 | 2.1.0 | MIT | — |
| `esbuild` | 0.25.12 | 0.28.2 | MIT | — |
| `escalade` | 3.2.0 | 3.2.0 | MIT | — |
| `escape-goat` | 4.0.0 | 4.0.0 | MIT | — |
| `escape-html` | 1.0.3 | 1.0.3 | MIT | — |
| `escape-string-regexp` | 1.0.5, 2.0.0, 4.0.0, 5.0.0 | 5.0.0 | MIT | — |
| `eslint-config-prettier` | 10.1.8 | 10.2.0 | MIT | — |
| `eslint-plugin-prettier` | 5.5.5 | 5.5.7 | MIT | — |
| `eslint-plugin-unicorn` | 60.0.0 | 80.0.0 | MIT | — |
| `eslint-scope` | 8.4.0 | 9.1.2 | BSD-2-Clause | — |
| `eslint-visitor-keys` | 3.4.3, 4.2.1 | 5.0.1 | Apache-2.0 | — |
| `esm` | 3.2.25 | 3.2.25 | MIT | — |
| `espree` | 10.4.0 | 11.2.0 | BSD-2-Clause | — |
| `esquery` | 1.7.0 | 1.7.0 | BSD-3-Clause | — |
| `esrecurse` | 4.3.0 | 4.3.0 | BSD-2-Clause | — |
| `estraverse` | 5.3.0 | 5.3.0 | BSD-2-Clause | — |
| `estree-util-is-identifier-name` | 3.0.0 | 3.0.0 | MIT | — |
| `esutils` | 2.0.3 | 2.0.3 | BSD-2-Clause | — |
| `etag` | 1.8.1 | 2.0.0 | MIT | — |
| `eventemitter3` | 5.0.4 | 5.0.4 | MIT | — |
| `exec-then` | 1.3.1 | 1.3.1 | MIT | — |
| `execa` | 9.6.1 | 10.2.1 | MIT | — |
| `exifr` | 7.1.3 | 7.1.3 | MIT | — |
| `expand-template` | 2.0.3 | 2.0.3 | (MIT OR WTFPL) | — |
| `expect` | 30.2.0 | 30.5.2 | MIT | — |
| `exponential-backoff` | 3.1.3 | 3.1.3 | Apache-2.0 | — |
| `extend` | 3.0.2 | 3.0.2 | MIT | — |
| `extend-shallow` | 2.0.1, 3.0.2 | 3.0.2 | MIT | — |
| `fast-copy` | 4.0.2 | 4.3.4 | MIT | moderate |
| `fast-deep-equal` | 3.1.3 | 3.1.3 | MIT | — |
| `fast-diff` | 1.3.0 | 1.3.0 | Apache-2.0 | — |
| `fast-glob` | 3.3.3 | 3.3.3 | MIT | — |
| `fast-json-stable-stringify` | 2.1.0 | 2.1.0 | MIT | — |
| `fast-levenshtein` | 2.0.6 | 3.0.0 | MIT | — |
| `fast-safe-stringify` | 2.1.1 | 2.1.1 | MIT | — |
| `fast-xml-builder` | 1.1.4 | 1.3.2 | MIT | high |
| `fastest-levenshtein` | 1.0.16 | 1.0.16 | MIT | — |
| `fastq` | 1.20.1 | 1.20.3 | ISC | — |
| `fdir` | 6.5.0 | 6.5.0 | MIT | — |
| `fflate` | 0.8.2 | 0.8.4 | MIT | moderate |
| `figures` | 6.1.0 | 6.1.0 | MIT | — |
| `file-entry-cache` | 8.0.0 | 11.1.5 | MIT | — |
| `file-type` | 21.3.2 | 22.3.0 | MIT | — |
| `file-uri-to-path` | 1.0.0 | 2.0.0 | MIT | — |
| `fill-range` | 7.1.1 | 7.1.1 | MIT | — |
| `find-cache-directory` | 6.0.0 | 6.0.0 | MIT | — |
| `find-up` | 5.0.0 | 8.0.0 | MIT | — |
| `find-up-simple` | 1.0.1 | 1.0.1 | MIT | — |
| `flat-cache` | 4.0.1 | 6.1.23 | MIT | — |
| `flatted` | 3.3.3 | 3.6.1 | ISC | high |
| `flattie` | 1.1.1 | 1.1.1 | MIT | — |
| `follow-redirects` | 1.16.0 | 1.16.3 | MIT | high |
| `foreground-child` | 3.3.1 | 4.0.3 | ISC | — |
| `form-data` | 4.0.5 | 4.0.7 | MIT | high |
| `forwarded` | 0.2.0 | 0.2.0 | MIT | — |
| `fraction.js` | 5.3.4 | 5.3.4 | MIT | — |
| `fresh` | 0.5.2 | 3.0.0 | MIT | — |
| `fs-constants` | 1.0.0 | 1.0.0 | MIT | — |
| `fs-minipass` | 3.0.3 | 3.0.3 | ISC | — |
| `fsevents` | 2.3.3 | 2.3.3 | MIT | — |
| `function-bind` | 1.1.2 | 1.1.2 | MIT | — |
| `generate-function` | 2.3.1 | 2.3.1 | MIT | — |
| `gensync` | 1.0.0-beta.2 | 0.1.0 (latest tag is 1.0.0-beta.2) | MIT | — |
| `geojson-vt` | 4.0.2 | 5.0.4 | ISC | — |
| `get-caller-file` | 2.0.5 | 2.0.5 | ISC | — |
| `get-east-asian-width` | 1.4.0 | 1.7.0 | MIT | — |
| `get-intrinsic` | 1.3.0 | 1.3.0 | MIT | — |
| `get-package-type` | 0.1.0 | 0.1.0 | MIT | — |
| `get-port` | 7.1.0 | 7.2.0 | MIT | — |
| `get-proto` | 1.0.1 | 1.0.1 | MIT | — |
| `get-source` | 2.0.12 | 2.0.12 | Unlicense | — |
| `get-stream` | 6.0.1, 9.0.1 | 9.0.1 | MIT | — |
| `get-value` | 2.0.6 | 4.1.0 | MIT | — |
| `getopts` | 2.3.0 | 2.3.0 | MIT | — |
| `github-from-package` | 0.0.0 | 0.0.0 | MIT | — |
| `gl-matrix` | 3.4.4 | 3.4.4 | MIT | — |
| `glob` | 10.5.0 | 15.0.2 | ISC | moderate |
| `glob-parent` | 5.1.2, 6.0.2 | 7.0.0 | ISC | — |
| `global-prefix` | 4.0.0 | 4.0.0 | MIT | — |
| `globals` | 14.0.0, 16.5.0 | 17.15.0 | MIT | — |
| `globby` | 14.1.0 | 16.2.4 | MIT | — |
| `gm` | 1.25.1 | 1.25.1 | MIT | — |
| `gopd` | 1.2.0 | 1.2.0 | MIT | — |
| `graceful-fs` | 4.2.11 | 4.2.12 | ISC | — |
| `has-flag` | 4.0.0 | 5.0.1 | MIT | — |
| `has-symbols` | 1.1.0 | 1.1.0 | MIT | — |
| `has-tostringtag` | 1.0.2 | 1.0.2 | MIT | — |
| `hasown` | 2.0.2 | 2.0.4 | MIT | — |
| `hast-util-to-jsx-runtime` | 2.3.6 | 2.3.7 | MIT | — |
| `hast-util-whitespace` | 3.0.0 | 3.0.0 | MIT | — |
| `he` | 1.2.0 | 2.0.0 | MIT | — |
| `helmet-csp` | 3.4.0 | 4.1.0 | MIT | — |
| `help-me` | 5.0.0 | 5.0.0 | MIT | — |
| `hosted-git-info` | 7.0.2, 9.0.2 | 10.1.1 | ISC | — |
| `html-entities` | 2.6.0 | 2.6.0 | MIT | — |
| `html-url-attributes` | 3.0.1 | 3.0.1 | MIT | — |
| `htmlparser2` | 10.1.0 | 12.0.0 | MIT | — |
| `http-cache-semantics` | 4.2.0 | 4.3.0 | BSD-2-Clause | — |
| `http-errors` | 2.0.1 | 2.0.1 | MIT | — |
| `http-proxy-agent` | 7.0.2 | 9.1.0 | MIT | — |
| `https-proxy-agent` | 7.0.6 | 9.1.0 | MIT | — |
| `human-signals` | 8.0.1 | 8.0.1 | Apache-2.0 | — |
| `iconv-lite` | 0.6.3, 0.7.2 | 0.7.3 | MIT | — |
| `idb-keyval` | 6.2.2 | 6.3.0 | Apache-2.0 | — |
| `ieee754` | 1.2.1 | 1.2.1 | BSD-3-Clause | — |
| `igniculus` | 1.5.0 | 1.5.0 | MIT | — |
| `ignore` | 5.3.2, 7.0.5 | 7.0.17 | MIT | — |
| `immediate` | 3.0.6 | 3.3.0 | MIT | — |
| `import-fresh` | 3.3.1 | 4.0.1 | MIT | — |
| `imurmurhash` | 0.1.4 | 0.1.4 | MIT | — |
| `indent-string` | 5.0.0 | 6.0.0 | MIT | — |
| `index-to-position` | 1.2.0 | 1.2.0 | MIT | — |
| `inflation` | 2.1.0 | 2.1.0 | MIT | — |
| `inherits` | 2.0.4 | 2.0.4 | ISC | — |
| `ini` | 1.3.8, 4.1.3 | 7.0.0 | ISC | — |
| `inline-style-parser` | 0.2.7 | 0.2.9 | MIT | — |
| `interpret` | 2.2.0 | 3.1.1 | MIT | — |
| `ioredis` | 5.9.2 | 6.1.1 | MIT | — |
| `ip-address` | 10.1.0 | 10.7.7 | MIT | high |
| `ipaddr.js` | 1.9.1 | 2.5.0 | MIT | — |
| `is-alphabetical` | 2.0.1 | 2.0.1 | MIT | — |
| `is-alphanumerical` | 2.0.1 | 2.0.1 | MIT | — |
| `is-builtin-module` | 5.0.0 | 5.0.0 | MIT | — |
| `is-core-module` | 2.16.1 | 2.18.0 | MIT | — |
| `is-decimal` | 2.0.1 | 2.0.1 | MIT | — |
| `is-extendable` | 0.1.1, 1.0.1 | 1.0.1 | MIT | — |
| `is-extglob` | 2.1.1 | 2.1.1 | MIT | — |
| `is-fullwidth-code-point` | 3.0.0, 5.1.0 | 5.1.0 | MIT | — |
| `is-glob` | 4.0.3 | 4.0.3 | MIT | — |
| `is-hexadecimal` | 2.0.1 | 2.0.1 | MIT | — |
| `is-number` | 7.0.0 | 7.0.0 | MIT | — |
| `is-plain-obj` | 4.1.0 | 4.1.0 | MIT | — |
| `is-plain-object` | 2.0.4 | 5.1.0 | MIT | — |
| `is-property` | 1.0.2 | 1.0.2 | MIT | — |
| `is-stream` | 4.0.1 | 4.0.1 | MIT | — |
| `is-unicode-supported` | 2.1.0 | 2.1.0 | MIT | — |
| `is-url` | 1.2.4 | 1.2.4 | MIT | — |
| `isarray` | 1.0.0 | 2.0.5 | MIT | — |
| `isexe` | 2.0.0, 3.1.1 | 4.0.0 | ISC | — |
| `isobject` | 3.0.1 | 4.1.1 | MIT | — |
| `jackspeak` | 3.4.3 | 4.2.3 | BlueOak-1.0.0 | — |
| `jest-diff` | 30.2.0 | 30.5.2 | MIT | — |
| `jest-matcher-utils` | 30.2.0 | 30.5.2 | MIT | — |
| `jest-message-util` | 30.2.0 | 30.5.1 | MIT | — |
| `jest-mock` | 30.2.0 | 30.5.2 | MIT | — |
| `jest-regex-util` | 30.0.1 | 30.5.0 | MIT | — |
| `jest-util` | 30.2.0 | 30.5.1 | MIT | — |
| `jiti` | 2.6.1 | 2.7.0 | MIT | — |
| `joycon` | 3.1.1 | 3.1.1 | MIT | — |
| `js-stringify` | 1.0.2 | 1.0.2 | MIT | — |
| `js-tokens` | 4.0.0 | 10.0.2 | MIT | — |
| `js-yaml` | 4.1.1 | 5.5.1 | MIT | high |
| `jsesc` | 3.0.2, 3.1.0 | 3.1.0 | MIT | — |
| `json-buffer` | 3.0.1 | 3.0.1 | MIT | — |
| `json-schema-traverse` | 0.4.1 | 1.0.0 | MIT | — |
| `json-stable-stringify-without-jsonify` | 1.0.1 | 1.0.1 | MIT | — |
| `json-stringify-pretty-compact` | 3.0.0, 4.0.0 | 4.0.0 | MIT | — |
| `json5` | 2.2.3 | 2.2.3 | MIT | — |
| `jsonschema` | 1.5.0 | 1.5.0 | MIT | — |
| `junk` | 4.0.1 | 4.0.1 | MIT | — |
| `kdbush` | 4.0.2 | 4.1.0 | ISC | — |
| `keyv` | 4.5.4 | 6.2.0 | MIT | — |
| `kind-of` | 6.0.3 | 6.0.3 | MIT | — |
| `kleur` | 4.1.5 | 4.1.5 | MIT | — |
| `knex` | 3.1.0 | 3.3.0 | MIT | — |
| `knex-dynamic-connection` | 3.2.0 | 5.1.1 | MIT | — |
| `laravel-precognition` | 1.0.1 | 2.1.1 | MIT | — |
| `levn` | 0.4.1 | 0.4.1 | MIT | — |
| `lie` | 3.3.0 | 3.3.0 | MIT | — |
| `lightningcss` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-android-arm64` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-darwin-arm64` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-darwin-x64` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-freebsd-x64` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-linux-arm-gnueabihf` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-linux-arm64-gnu` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-linux-arm64-musl` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-linux-x64-gnu` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-linux-x64-musl` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-win32-arm64-msvc` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `lightningcss-win32-x64-msvc` | 1.30.2 | 1.33.0 | MPL-2.0 | — |
| `locate-path` | 6.0.0, 7.2.0 | 8.0.0 | MIT | — |
| `lodash` | 4.18.1 | 4.18.1 | MIT | — |
| `lodash-es` | 4.17.23 | 4.18.1 | MIT | high |
| `lodash.camelcase` | 4.3.0 | 4.3.0 | MIT | — |
| `lodash.defaults` | 4.2.0 | 4.2.0 | MIT | — |
| `lodash.isarguments` | 3.1.0 | 3.1.0 | MIT | — |
| `lodash.merge` | 4.6.2 | 4.6.2 | MIT | — |
| `log-update` | 7.0.2 | 8.0.0 | MIT | — |
| `long` | 5.3.2 | 5.3.2 | Apache-2.0 | — |
| `longest-streak` | 3.1.0 | 3.1.0 | MIT | — |
| `loose-envify` | 1.4.0 | 1.4.0 | MIT | — |
| `lru-cache` | 10.4.3, 11.2.5, 5.1.1 | 11.5.4 | BlueOak-1.0.0, ISC | — |
| `lru.min` | 1.1.3 | 1.1.5 | MIT | — |
| `magic-string` | 0.30.21 | 1.4.5 | MIT | — |
| `make-error` | 1.3.6 | 1.3.6 | ISC | — |
| `make-fetch-happen` | 14.0.3 | 16.0.2 | ISC | moderate |
| `markdown-table` | 3.0.4 | 3.1.0 | MIT | — |
| `matchit` | 1.1.0 | 1.1.0 | MIT | — |
| `math-intrinsics` | 1.1.0 | 1.1.0 | MIT | — |
| `mdast-util-find-and-replace` | 3.0.2 | 3.0.5 | MIT | — |
| `mdast-util-from-markdown` | 2.0.2 | 2.1.0 | MIT | — |
| `mdast-util-gfm` | 3.1.0 | 3.1.0 | MIT | — |
| `mdast-util-gfm-autolink-literal` | 2.0.1 | 2.1.2 | MIT | — |
| `mdast-util-gfm-footnote` | 2.1.0 | 2.1.0 | MIT | — |
| `mdast-util-gfm-strikethrough` | 2.0.0 | 2.0.1 | MIT | — |
| `mdast-util-gfm-table` | 2.0.0 | 2.0.1 | MIT | — |
| `mdast-util-gfm-task-list-item` | 2.0.0 | 2.0.1 | MIT | — |
| `mdast-util-mdx-expression` | 2.0.1 | 2.0.1 | MIT | — |
| `mdast-util-mdx-jsx` | 3.2.0 | 3.2.2 | MIT | — |
| `mdast-util-mdxjs-esm` | 2.0.1 | 2.0.1 | MIT | — |
| `mdast-util-phrasing` | 4.1.0 | 4.1.0 | MIT | — |
| `mdast-util-to-hast` | 13.2.1 | 13.2.2 | MIT | — |
| `mdast-util-to-markdown` | 2.1.2 | 2.2.6 | MIT | — |
| `mdast-util-to-string` | 4.0.0 | 4.0.0 | MIT | — |
| `media-typer` | 1.1.0 | 2.0.0 | MIT | — |
| `memoize` | 10.2.0 | 11.0.0 | MIT | — |
| `merge2` | 1.4.1 | 1.4.1 | MIT | — |
| `micromark` | 4.0.2 | 4.0.3 | MIT | — |
| `micromark-core-commonmark` | 2.0.3 | 2.0.4 | MIT | — |
| `micromark-extension-gfm` | 3.0.0 | 3.0.0 | MIT | — |
| `micromark-extension-gfm-autolink-literal` | 2.1.0 | 2.1.0 | MIT | — |
| `micromark-extension-gfm-footnote` | 2.1.0 | 2.1.0 | MIT | — |
| `micromark-extension-gfm-strikethrough` | 2.1.0 | 2.1.0 | MIT | — |
| `micromark-extension-gfm-table` | 2.1.1 | 2.1.2 | MIT | — |
| `micromark-extension-gfm-tagfilter` | 2.0.0 | 2.0.0 | MIT | — |
| `micromark-extension-gfm-task-list-item` | 2.1.0 | 2.1.0 | MIT | — |
| `micromark-factory-destination` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-factory-label` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-factory-space` | 2.0.1 | 2.1.0 | MIT | — |
| `micromark-factory-title` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-factory-whitespace` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-character` | 2.1.1 | 2.1.1 | MIT | — |
| `micromark-util-chunked` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-classify-character` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-combine-extensions` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-decode-numeric-character-reference` | 2.0.2 | 2.0.2 | MIT | — |
| `micromark-util-decode-string` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-encode` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-html-tag-name` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-normalize-identifier` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-resolve-all` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-sanitize-uri` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-subtokenize` | 2.1.0 | 2.1.0 | MIT | — |
| `micromark-util-symbol` | 2.0.1 | 2.0.1 | MIT | — |
| `micromark-util-types` | 2.0.2 | 2.0.3 | MIT | — |
| `micromatch` | 4.0.8 | 4.0.8 | MIT | — |
| `mime` | 1.6.0 | 4.1.2 | MIT | — |
| `mime-db` | 1.52.0, 1.54.0 | 1.54.0 | MIT | — |
| `mime-match` | 1.0.2 | 1.0.2 | ISC | — |
| `mime-types` | 2.1.35, 3.0.2 | 3.0.2 | MIT | — |
| `mimic-function` | 5.0.1 | 5.0.1 | MIT | — |
| `mimic-response` | 3.1.0 | 4.0.0 | MIT | — |
| `minimatch` | 3.1.5, 9.0.8 | 11.0.11 | ISC | moderate |
| `minimist` | 1.2.8 | 1.2.8 | MIT | — |
| `minipass` | 3.3.6, 7.1.2 | 7.1.3 | ISC | — |
| `minipass-collect` | 2.0.1 | 2.0.1 | ISC | — |
| `minipass-fetch` | 4.0.1 | 6.0.1 | MIT | — |
| `minipass-flush` | 1.0.5 | 2.0.1 | ISC | — |
| `minipass-pipeline` | 1.2.4 | 3.0.1 | ISC | — |
| `minipass-sized` | 1.0.3 | 2.0.0 | ISC | — |
| `minizlib` | 3.1.0 | 3.1.0 | MIT | — |
| `mkdirp` | 3.0.1 | 3.0.1 | MIT | — |
| `mkdirp-classic` | 0.5.3 | 0.5.3 | MIT | — |
| `ms` | 2.0.0, 2.1.2, 2.1.3 | 2.1.3 | MIT | — |
| `msgpackr` | 1.11.5 | 2.1.4 | MIT | — |
| `msgpackr-extract` | 3.0.3 | 3.0.7 | MIT | — |
| `murmurhash-js` | 1.0.0 | 1.0.0 | MIT | — |
| `mustache` | 4.2.0 | 4.2.0 | MIT | — |
| `named-placeholders` | 1.1.6 | 1.1.6 | MIT | — |
| `namespace-emitter` | 2.0.1 | 2.0.1 | MIT | — |
| `nan` | 2.25.0 | 2.30.0 | MIT | — |
| `nanoid` | 3.3.11, 5.1.6 | 6.0.2 | MIT | high |
| `napi-build-utils` | 2.0.0 | 2.0.0 | MIT | — |
| `natural-compare` | 1.4.0 | 1.4.0 | MIT | — |
| `negotiator` | 0.6.3, 0.6.4, 1.0.0 | 1.1.0 | MIT | — |
| `node-abi` | 3.87.0 | 4.43.0 | MIT | — |
| `node-abort-controller` | 3.1.1 | 3.1.1 | MIT | — |
| `node-addon-api` | 8.5.0 | 8.9.2 | MIT | — |
| `node-fetch` | 2.7.0 | 3.3.2 | MIT | — |
| `node-gyp` | 11.5.0 | 13.1.0 | MIT | moderate |
| `node-gyp-build-optional-packages` | 5.2.2 | 5.2.2 | MIT | — |
| `node-releases` | 2.0.27 | 2.0.67 | MIT | — |
| `nopt` | 8.1.0 | 10.0.1 | ISC | — |
| `normalize-package-data` | 6.0.2, 8.0.0 | 9.0.0 | BSD-2-Clause | — |
| `normalize-url` | 8.1.1 | 10.0.0 | MIT | — |
| `npm-run-path` | 6.0.0 | 6.0.0 | MIT | — |
| `nth-check` | 2.1.1 | 3.0.1 | BSD-2-Clause | — |
| `object-assign` | 4.1.1 | 4.1.1 | MIT | — |
| `object-hash` | 3.0.0 | 3.0.0 | MIT | — |
| `object-inspect` | 1.13.4 | 1.14.0 | MIT | — |
| `on-exit-leak-free` | 2.1.2 | 2.1.2 | MIT | — |
| `on-finished` | 2.4.1 | 2.4.2 | MIT | — |
| `on-headers` | 1.1.0 | 1.1.0 | MIT | — |
| `once` | 1.4.0 | 1.4.0 | ISC | — |
| `onetime` | 7.0.0 | 8.0.0 | MIT | — |
| `opencollective-postinstall` | 2.0.3 | 2.0.3 | MIT | — |
| `optionator` | 0.9.4 | 0.9.4 | MIT | — |
| `p-event` | 6.0.1 | 8.0.2 | MIT | — |
| `p-filter` | 4.1.0 | 4.1.0 | MIT | — |
| `p-limit` | 3.1.0, 4.0.0 | 7.3.3 | MIT | — |
| `p-locate` | 5.0.0, 6.0.0 | 7.0.0 | MIT | — |
| `p-map` | 7.0.4 | 7.1.2 | MIT | — |
| `p-queue` | 8.1.1 | 10.0.0 | MIT | — |
| `p-timeout` | 6.1.4 | 8.1.0 | MIT | — |
| `package-json-from-dist` | 1.0.1 | 1.0.1 | BlueOak-1.0.0 | — |
| `package-manager-detector` | 0.2.11, 1.6.0 | 1.10.0 | MIT | — |
| `pako` | 1.0.11 | 3.0.3 | (MIT AND Zlib) | — |
| `parent-module` | 1.0.1 | 3.2.0 | MIT | — |
| `parse-entities` | 4.0.2 | 4.0.2 | MIT | — |
| `parse-imports` | 2.2.1 | 3.0.0 | Apache-2.0 AND MIT | — |
| `parse-json` | 8.3.0 | 8.3.0 | MIT | — |
| `parse-ms` | 4.0.0 | 5.0.0 | MIT | — |
| `parse5` | 7.3.0 | 8.1.1 | MIT | — |
| `parse5-htmlparser2-tree-adapter` | 7.1.0 | 8.0.2 | MIT | — |
| `parse5-parser-stream` | 7.1.2 | 8.1.1 | MIT | — |
| `parseurl` | 1.3.3 | 1.3.3 | MIT | — |
| `path-browserify` | 1.0.1 | 1.0.1 | MIT | — |
| `path-exists` | 4.0.0 | 5.0.0 | MIT | — |
| `path-expression-matcher` | 1.2.0 | 1.6.2 | MIT | — |
| `path-key` | 3.1.1, 4.0.0 | 4.0.0 | MIT | — |
| `path-parse` | 1.0.7 | 1.0.7 | MIT | — |
| `path-scurry` | 1.11.1 | 4.1.1 | BlueOak-1.0.0 | — |
| `path-type` | 6.0.0 | 6.0.0 | MIT | — |
| `pbf` | 3.3.0 | 5.2.1 | BSD-3-Clause | — |
| `pdfjs-dist` | 5.4.296 | 6.5.438 | Apache-2.0 | — |
| `pg-connection-string` | 2.6.2 | 2.14.1 | MIT | — |
| `picocolors` | 1.1.1 | 1.1.1 | ISC | — |
| `picomatch` | 2.3.1, 4.0.3 | 4.0.7 | MIT | high |
| `pino` | 10.3.0 | 10.4.0 | MIT | — |
| `pino-abstract-transport` | 3.0.0 | 3.0.0 | MIT | — |
| `pino-std-serializers` | 7.1.0 | 7.1.0 | MIT | — |
| `pkg-dir` | 8.0.0 | 9.0.0 | MIT | — |
| `pluralize` | 8.0.0 | 8.0.0 | MIT | — |
| `postcss-value-parser` | 4.2.0 | 4.2.0 | MIT | — |
| `potpack` | 2.1.0 | 2.1.0 | ISC | — |
| `preact` | 10.28.3 | 11.3.0 | MIT | — |
| `prebuild-install` | 7.1.3 | 7.1.3 | MIT | — |
| `prelude-ls` | 1.2.1 | 1.2.1 | MIT | — |
| `prettier-linter-helpers` | 1.0.1 | 1.0.1 | MIT | — |
| `prettier-plugin-edgejs` | 1.0.6 | 1.0.7 | MIT | high |
| `pretty-bytes` | 6.1.1 | 7.2.0 | MIT | — |
| `pretty-format` | 30.2.0 | 30.5.1 | MIT | — |
| `pretty-hrtime` | 1.0.3 | 1.0.3 | MIT | — |
| `pretty-ms` | 9.3.0 | 10.0.0 | MIT | — |
| `printable-characters` | 1.0.42 | 1.0.42 | Unlicense | — |
| `proc-log` | 5.0.0 | 7.0.0 | ISC | — |
| `process-nextick-args` | 2.0.1 | 2.0.1 | MIT | — |
| `process-warning` | 5.0.0 | 6.0.0 | MIT | — |
| `promise-retry` | 2.0.1 | 2.0.1 | MIT | — |
| `property-information` | 7.1.0 | 7.2.0 | MIT | — |
| `protobufjs` | 7.5.5 | 8.8.1 | BSD-3-Clause | high |
| `protocol-buffers-schema` | 3.6.1 | 3.6.1 | MIT | — |
| `proxy-addr` | 2.0.7 | 2.0.8 | MIT | critical |
| `proxy-from-env` | 2.1.0 | 2.1.0 | MIT | — |
| `pump` | 3.0.3 | 3.0.4 | MIT | — |
| `punycode` | 2.3.1 | 2.3.1 | MIT | — |
| `q` | 1.5.1 | 1.5.1 | MIT | — |
| `qs` | 6.14.2 | 6.17.1 | BSD-3-Clause | moderate |
| `quansync` | 0.2.11 | 1.0.0 | MIT | — |
| `queue-microtask` | 1.2.3 | 1.2.3 | MIT | — |
| `quick-format-unescaped` | 4.0.4 | 4.0.4 | MIT | — |
| `quickselect` | 2.0.0, 3.0.0 | 3.0.0 | ISC | — |
| `random-bytes` | 1.0.0 | 1.0.0 | MIT | — |
| `range-parser` | 1.2.1 | 2.0.0 | MIT | — |
| `raw-body` | 3.0.2 | 4.0.0 | MIT | — |
| `rc` | 1.2.8 | 1.2.8 | (BSD-2-Clause OR MIT OR Apache-2.0) | — |
| `react-is` | 18.3.1 | 19.3.1 | MIT | — |
| `react-refresh` | 0.17.0 | 0.19.0 | MIT | — |
| `react-shallow-renderer` | 16.15.0 | 16.15.0 | MIT | — |
| `react-test-renderer` | 18.3.1 | 19.3.1 | MIT | — |
| `read-package-up` | 11.0.0, 12.0.0 | 12.0.0 | MIT | — |
| `read-pkg` | 10.0.0, 9.0.1 | 10.1.0 | MIT | — |
| `readable-stream` | 2.3.8, 3.6.2 | 4.8.0 | MIT | — |
| `readdirp` | 4.1.2 | 5.1.1 | MIT | — |
| `real-require` | 0.2.0 | 1.0.0 | MIT | — |
| `rechoir` | 0.8.0 | 1.0.0 | MIT | — |
| `redis-errors` | 1.2.0 | 1.2.0 | MIT | — |
| `redis-parser` | 3.0.0 | 3.0.0 | MIT | — |
| `regenerator-runtime` | 0.13.11 | 0.14.1 | MIT | — |
| `regexp-tree` | 0.1.27 | 0.1.27 | MIT | — |
| `regjsparser` | 0.12.0 | 1.0.1 | BSD-2-Clause | — |
| `remark-parse` | 11.0.0 | 11.0.0 | MIT | — |
| `remark-rehype` | 11.1.2 | 11.1.2 | MIT | — |
| `remark-stringify` | 11.0.0 | 11.0.0 | MIT | — |
| `require-directory` | 2.1.1 | 2.1.1 | MIT | — |
| `resolve` | 1.22.11 | 1.22.14 | MIT | — |
| `resolve-from` | 4.0.0, 5.0.0 | 5.0.0 | MIT | — |
| `resolve-protobuf-schema` | 2.1.0 | 2.1.0 | MIT | — |
| `restore-cursor` | 5.1.0 | 5.1.0 | MIT | — |
| `retry` | 0.12.0, 0.13.1 | 0.13.1 | MIT | — |
| `reusify` | 1.1.0 | 1.1.0 | MIT | — |
| `rndm` | 1.2.0 | 1.2.0 | MIT | — |
| `rollup` | 4.59.0 | 4.70.0 | MIT | — |
| `run-parallel` | 1.2.0 | 1.2.0 | MIT | — |
| `rw` | 1.3.3 | 1.3.3 | BSD-3-Clause | — |
| `safe-buffer` | 5.1.2, 5.2.1 | 5.2.1 | MIT | — |
| `safe-stable-stringify` | 2.5.0 | 3.0.1 | MIT | — |
| `safer-buffer` | 2.1.2 | 2.1.2 | MIT | — |
| `scheduler` | 0.23.2, 0.27.0 | 0.28.0 | MIT | — |
| `secure-json-parse` | 4.1.0 | 4.1.1 | BSD-3-Clause | — |
| `semver` | 6.3.1, 7.7.3 | 7.8.6 | ISC | — |
| `send` | 0.19.2 | 1.2.1 | MIT | — |
| `seq-queue` | 0.0.5 | 0.0.5 | — | — |
| `serialize-error` | 12.0.0 | 13.1.0 | MIT | — |
| `serve-static` | 1.16.3 | 2.2.1 | MIT | — |
| `set-value` | 2.0.1 | 4.1.0 | MIT | — |
| `setimmediate` | 1.0.5 | 1.0.5 | MIT | — |
| `setprototypeof` | 1.2.0 | 1.2.0 | ISC | — |
| `shallow-equal` | 3.1.0 | 3.1.0 | MIT | — |
| `shebang-command` | 2.0.0 | 2.0.0 | MIT | — |
| `shebang-regex` | 3.0.0 | 4.0.0 | MIT | — |
| `side-channel` | 1.1.0 | 1.1.1 | MIT | — |
| `side-channel-list` | 1.0.0 | 1.0.1 | MIT | — |
| `side-channel-map` | 1.0.1 | 1.0.1 | MIT | — |
| `side-channel-weakmap` | 1.0.2 | 1.0.2 | MIT | — |
| `signal-exit` | 4.1.0 | 4.1.0 | ISC | — |
| `simple-concat` | 1.0.1 | 1.0.1 | MIT | — |
| `simple-get` | 4.0.1 | 4.0.1 | MIT | — |
| `slash` | 3.0.0, 5.1.0 | 5.1.0 | MIT | — |
| `slashes` | 3.0.12 | 3.0.12 | ISC | — |
| `slice-ansi` | 7.1.2 | 10.0.1 | MIT | — |
| `slugify` | 1.6.6 | 1.6.9 | MIT | — |
| `smart-buffer` | 4.2.0 | 4.2.0 | MIT | — |
| `socks` | 2.8.7 | 2.8.11 | MIT | — |
| `socks-proxy-agent` | 8.0.5 | 10.1.0 | MIT | — |
| `sonic-boom` | 4.2.0 | 5.0.2 | MIT | — |
| `sort-asc` | 0.2.0 | 0.2.0 | MIT | — |
| `sort-desc` | 0.2.0 | 0.2.0 | MIT | — |
| `sort-object` | 3.0.3 | 3.0.3 | MIT | — |
| `source-map` | 0.6.1 | 0.8.0 | BSD-3-Clause | — |
| `source-map-js` | 1.2.1 | 1.3.0 | BSD-3-Clause | high |
| `space-separated-tokens` | 2.0.2 | 2.0.2 | MIT | — |
| `spdx-correct` | 3.2.0 | 4.0.0 | Apache-2.0 | — |
| `spdx-exceptions` | 2.5.0 | 2.5.0 | CC-BY-3.0 | — |
| `spdx-expression-parse` | 3.0.1 | 5.0.0 | MIT | — |
| `spdx-license-ids` | 3.0.22 | 3.0.24 | CC0-1.0 | — |
| `split-ca` | 1.0.1 | 1.0.1 | ISC | — |
| `split-lines` | 3.0.0 | 3.0.0 | MIT | — |
| `split-string` | 3.1.0 | 6.1.0 | MIT | — |
| `split2` | 4.2.0 | 4.2.0 | ISC | — |
| `sqlstring` | 2.3.3 | 2.3.3 | MIT | — |
| `ssh2` | 1.17.0 | 1.17.0 | — | — |
| `ssri` | 12.0.0 | 14.0.0 | ISC | — |
| `stack-utils` | 2.0.6 | 2.0.6 | MIT | — |
| `stacktracey` | 2.1.8 | 2.2.0 | Unlicense | — |
| `standard-as-callback` | 2.1.0 | 2.1.0 | MIT | — |
| `statuses` | 2.0.2 | 3.0.0 | MIT | — |
| `string-width` | 4.2.3, 5.1.2, 7.2.0, 8.1.1 | 9.0.0 | MIT | — |
| `string-width-cjs` | 4.2.3 | 5.1.1 | MIT | — |
| `string_decoder` | 1.1.1, 1.3.0 | 1.4.0 | MIT | — |
| `stringify-attributes` | 4.0.0 | 5.0.0 | MIT | — |
| `stringify-entities` | 4.0.4 | 4.0.5 | MIT | — |
| `strip-ansi` | 6.0.1, 7.1.2 | 7.2.0 | MIT | — |
| `strip-ansi-cjs` | 6.0.1 | 8.0.0 | MIT | — |
| `strip-bom` | 3.0.0 | 5.0.0 | MIT | — |
| `strip-final-newline` | 4.0.0 | 4.0.0 | MIT | — |
| `strip-indent` | 4.1.1 | 4.1.1 | MIT | — |
| `strip-json-comments` | 2.0.1, 3.1.1, 5.0.3 | 5.1.0 | MIT | — |
| `strnum` | 2.2.2 | 2.5.1 | MIT | — |
| `strtok3` | 10.3.4 | 10.8.0 | MIT | — |
| `style-to-js` | 1.1.21 | 2.0.2 | MIT | — |
| `style-to-object` | 1.0.14 | 2.0.2 | MIT | — |
| `supercluster` | 8.0.1 | 9.1.0 | ISC | — |
| `supports-color` | 10.2.2, 7.2.0 | 11.0.0 | MIT | — |
| `supports-preserve-symlinks-flag` | 1.0.0 | 1.0.0 | MIT | — |
| `synckit` | 0.11.12 | 0.12.3 | MIT | — |
| `tabbable` | 6.4.0 | 6.5.3 | MIT | — |
| `tagged-tag` | 1.0.0 | 1.0.0 | MIT | — |
| `tapable` | 2.3.0 | 2.3.6 | MIT | — |
| `tar-fs` | 2.1.4 | 3.1.4 | MIT | — |
| `tar-stream` | 2.2.0 | 3.3.0 | MIT | — |
| `tarn` | 3.0.2 | 3.1.2 | MIT | — |
| `tempura` | 0.4.1 | 1.0.1 | MIT | — |
| `tesseract.js-core` | 7.0.0 | 6.1.2 | Apache-2.0 | — |
| `thread-stream` | 4.0.0 | 4.2.1 | MIT | — |
| `tildify` | 2.0.0 | 3.0.0 | MIT | — |
| `time-span` | 5.1.0 | 5.1.0 | MIT | — |
| `tinyexec` | 0.3.2, 1.0.2 | 1.5.1 | MIT | — |
| `tinyglobby` | 0.2.15 | 0.2.17 | MIT | — |
| `tinyqueue` | 3.0.0 | 3.0.0 | ISC | — |
| `tmp-cache` | 1.1.0 | 1.1.0 | MIT | — |
| `to-regex-range` | 5.0.1 | 5.0.1 | MIT | — |
| `toidentifier` | 1.0.1 | 1.0.1 | MIT | — |
| `token-types` | 6.1.2 | 6.2.0 | MIT | — |
| `tqdm` | 2.0.3 | 2.0.3 | ISC | — |
| `tr46` | 0.0.3 | 7.0.0 | MIT | — |
| `trim-lines` | 3.0.1 | 3.0.1 | MIT | — |
| `trough` | 2.2.0 | 2.2.0 | MIT | — |
| `ts-api-utils` | 2.4.0 | 2.5.0 | MIT | — |
| `ts-morph` | 23.0.0 | 28.0.0 | MIT | moderate |
| `ts-node` | 10.9.2 | 10.9.2 | MIT | — |
| `tsconfig-paths` | 4.2.0 | 4.2.0 | MIT | — |
| `tslib` | 2.8.1 | 2.9.1 | 0BSD | — |
| `tsscmp` | 1.0.6 | 1.0.6 | MIT | — |
| `tunnel-agent` | 0.6.0 | 0.6.0 | Apache-2.0 | — |
| `tweetnacl` | 0.14.5 | 1.0.3 | Unlicense | — |
| `type-check` | 0.4.0 | 0.4.0 | MIT | — |
| `type-fest` | 4.41.0, 5.4.3 | 6.0.3 | (MIT OR CC0-1.0) | — |
| `type-is` | 2.0.1 | 3.0.0 | MIT | — |
| `typescript-eslint` | 8.54.0 | 8.75.0 | MIT | moderate |
| `typewise` | 1.0.3 | 1.0.3 | MIT | — |
| `typewise-core` | 1.2.0 | 1.2.0 | MIT | — |
| `uglify-js` | 3.19.3 | 3.19.3 | BSD-2-Clause | — |
| `uid-safe` | 2.1.5 | 2.1.5 | MIT | — |
| `uint8array-extras` | 1.5.0 | 1.6.0 | MIT | — |
| `undici` | 6.24.1, 7.24.3 | 8.14.1 | MIT | high |
| `undici-types` | 5.26.5, 6.21.0, 7.16.0 | 8.14.1 | MIT | — |
| `unicorn-magic` | 0.1.0, 0.3.0 | 0.4.1 | MIT | — |
| `unified` | 11.0.5 | 11.0.5 | MIT | — |
| `union-value` | 1.0.1 | 2.0.1 | MIT | — |
| `unique-filename` | 4.0.0 | 6.0.0 | ISC | — |
| `unique-slug` | 5.0.0 | 7.0.0 | ISC | — |
| `unist-util-is` | 6.0.1 | 6.0.1 | MIT | — |
| `unist-util-position` | 5.0.0 | 5.0.0 | MIT | — |
| `unist-util-stringify-position` | 4.0.0 | 4.0.0 | MIT | — |
| `unist-util-visit` | 5.1.0 | 5.2.0 | MIT | — |
| `unist-util-visit-parents` | 6.0.2 | 6.1.0 | MIT | — |
| `unpipe` | 1.0.0 | 1.0.0 | MIT | — |
| `update-browserslist-db` | 1.2.3 | 1.4.0 | MIT | — |
| `uri-js` | 4.4.1 | 4.4.1 | BSD-2-Clause | — |
| `use-sync-external-store` | 1.6.0 | 1.7.0 | MIT | — |
| `util-deprecate` | 1.0.2 | 1.0.2 | MIT | — |
| `uuid` | 10.0.0, 11.1.0 | 14.0.3 | MIT | moderate |
| `v8-compile-cache-lib` | 3.0.1 | 3.0.1 | MIT | — |
| `validate-npm-package-license` | 3.0.4 | 4.0.0 | Apache-2.0 | — |
| `validator` | 13.15.26 | 13.15.35 | MIT | — |
| `vary` | 1.1.2 | 2.0.0 | MIT | — |
| `vfile` | 6.0.3 | 6.0.3 | MIT | — |
| `vfile-message` | 4.0.3 | 4.0.4 | MIT | — |
| `vite-plugin-restart` | 0.4.2 | 2.0.0 | MIT | — |
| `vt-pbf` | 3.1.3 | 3.1.3 | MIT | — |
| `wasm-feature-detect` | 1.8.0 | 1.10.1 | Apache-2.0 | — |
| `webidl-conversions` | 3.0.1 | 8.0.1 | BSD-2-Clause | — |
| `whatwg-encoding` | 3.1.1 | 3.1.1 | MIT | — |
| `whatwg-fetch` | 3.6.20 | 3.6.20 | MIT | — |
| `whatwg-mimetype` | 4.0.0 | 5.0.0 | MIT | — |
| `whatwg-url` | 5.0.0 | 17.3.0 | MIT | — |
| `which` | 2.0.2, 4.0.0, 5.0.0 | 7.0.0 | ISC | — |
| `wildcard` | 1.1.2 | 2.0.1 | MIT | — |
| `word-wrap` | 1.2.5 | 1.2.5 | MIT | — |
| `wordwrap` | 1.0.0 | 1.0.0 | MIT | — |
| `wrap-ansi` | 7.0.0, 8.1.0, 9.0.2 | 10.0.2 | MIT | — |
| `wrap-ansi-cjs` | 7.0.0 | 8.0.0 | MIT | — |
| `wrappy` | 1.0.2 | 1.0.2 | ISC | — |
| `y18n` | 5.0.8 | 5.0.8 | ISC | — |
| `yallist` | 3.1.1, 4.0.0, 5.0.0 | 5.0.0 | BlueOak-1.0.0, ISC | — |
| `yargs` | 17.7.2 | 18.2.1 | MIT | — |
| `yargs-parser` | 21.1.1 | 22.0.0 | ISC | — |
| `yn` | 3.1.1 | 5.1.0 | MIT | — |
| `yocto-queue` | 0.1.0, 1.2.2 | 1.2.2 | MIT | — |
| `yoctocolors` | 2.1.2 | 2.2.0 | MIT | — |
| `youch` | 3.3.4, 4.1.0-beta.13 | 4.1.1 | MIT | — |
| `youch-core` | 0.3.3 | 0.3.3 | MIT | — |
| `youch-terminal` | 2.2.3 | 2.2.3 | MIT | — |
| `zlibjs` | 0.3.1 | 0.3.1 | MIT | — |
| `zwitch` | 2.0.4 | 2.0.4 | MIT | — |

</details>

## Milestone 2 lockfile and advisories

The inventory above remains the Milestone 1 baseline. The checked-in admin lockfile is the authoritative resolved inventory for Milestone 2. npm 12 lifecycle approvals are version-scoped to better-sqlite3, SWC and esbuild. Optional library setup remains independent of core boot.

| Component | Milestone 1 | Milestone 2 |
| --- | --- | --- |
| Node | Docker 22 and unpinned Termux Node | Node 24 LTS, macOS tested at 24.23.0 |
| Adonis core / bodyparser | 6.19.3 / 10.1.3 | 6.21.0 / 10.1.7 |
| Assembler / Lucid / Adonis Inertia | 7.8.2 / 21.8.2 / 3.1.1 | same compatible major set |
| Session / Shield / Transmit | 7.7.1 / 8.2.0 / 2.0.2 | same versions, enabled sessions and CSRF; bounded Redis event transport |
| React / React DOM | 19.2.4 / 19.2.4 | 19.3.1 / 19.3.1 |
| Vite / TypeScript | 6.4.2 / 5.8.3 | 6.4.6 / 5.9.3 |
| better-sqlite3 / bundled SQLite (macOS) | 12.6.2 / 3.51.2 | 13.2.0 / 3.54.1 |
| BullMQ / ioredis | 5.67.2 / 5.9.2 | 5.81.6 / 5.11.1 |
| Sharp / SWC / Node libzim | 0.34.5 / 1.11.24 / 4.0.0 | 0.35.6 / 1.16.30 / 4.7.0 |
| MapLibre / react-map-gl | 4.7.1 / 8.1.0 | 6.21.0 / 8.1.3 |
| PMTiles / Protomaps basemaps | 4.4.0 / 5.7.0 | 4.5.0 / 5.7.2 |
| Axios / tar | 1.15.0 / 7.5.11 | 1.22.0 / 8.1.5 application; node-gyp resolves 7.5.24 |
| Dockerode | 4.0.9 | 5.0.1, explicit legacy adapter |
| mysql2 / Adonis auth | 3.16.2 / 9.6.0 | removed; SQLite and local administrator session cover current use |
| cross-spawn / proxy-addr | 7.0.6 / 2.0.7 | 7.1.2 / 2.0.8 |

Audit records can represent a vulnerable package or a parent affected by a transitive dependency. Distinct advisories count unique advisory URLs in npm's `via` objects. Production audit includes optional and production peer dependencies. Development-only here means records present in the full audit and absent from `--omit=dev`, so it is not a standalone audit of all dev packages.

| Lockfile/profile | Affected records | Critical | High | Moderate | Low | Distinct advisories |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Before, full | 74 | 4 | 31 | 38 | 1 | 190 |
| Before, production | 58 | 4 | 23 | 30 | 1 | 182 |
| Before, development-only difference | 16 | 0 | 8 | 8 | 0 | 8 |
| After, full | 19 | 0 | 3 | 16 | 0 | 28 |
| After, production | 18 | 0 | 3 | 15 | 0 | 28 |
| After, development-only difference | 1 | 0 | 0 | 1 | 0 | 0 |

To reproduce against either revision, run `npm audit --package-lock-only --json` and `npm audit --package-lock-only --omit=dev --json` from its `admin` directory. Results can change as npm updates advisories. The final lockfile has zero critical records. The application uses patched tar, MapLibre, cross-spawn and proxy-addr resolutions.

### Remaining compatibility constraints

- **Adonis 6.21.0 and companions → Adonis 7.7.2, Lucid 22.5.1 and Assembler 8.6.2.** Core 7 needs a coordinated peer upgrade, including Vite, Inertia, sessions, Shield and Transmit. Two high records remain, both attributable to Faker 9.9.0 in Lucid's factory dependency. The core does not call Faker factories with user input. Adonis core/HTTP server and Assembler minimatch account for the other advisory families. Keep loopback as the default, restrict network access and run migration, auth and build parity tests in a dedicated framework upgrade. [Faker advisory](https://github.com/advisories/GHSA-qxc2-j82w-r537) · [Adonis releases](https://github.com/adonisjs/core/releases)
- **Vite 6.4.6 → 8.4.2.** Adonis Vite 4.0.0 constrains the current build to Vite 6. Upgrade the framework adapter and check browser manifests, Tailwind and MapLibre bundling together. The current Vite lock resolution had no direct Vite advisory in the final npm snapshot.
- **TypeScript 5.9.3 → newer compatible compiler.** A TypeScript 6.0.3 probe failed on existing catch handlers that assume an Error shape. TypeScript 7's native compiler package list does not include Android ARM64. Narrow the error-handling types with a focused compiler update. Evaluate the next compatible compiler line separately or compile in host CI and ship the verified build to Termux.
- **BullMQ 5.81.6 / ioredis 5.11.1 → BullMQ 6 / ioredis 6.** Preserve the currently matched Redis adapter. BullMQ 5 changed its application-facing Redis call signatures within the major line. Test delayed jobs, cancellation and worker shutdown again before moving both majors.
- **Ace jsonschema 1.4.1 → patched upstream release.** The existing Ace 13 range selected 1.5.0, which threw `Invalid URL` during command metadata discovery on Node 24.23.0. The override applies only to Ace. Current npm audit listed no advisory for the selected pin. Remove it after a compatible release passes compiled command discovery, worker startup and enrollment.
- **Node-gyp 13.1.0 → release supporting tar 8.** The third high record is confined to Node-gyp's nested tar 7.5.24 used at build time. A scoped upgrade probe replacing it with tar 8.1.5 failed extracting a clean official Node headers download with `extract needs input or file`. The compatible lockfile built from an empty header cache. Use official Termux Node headers when available, retain verified artifact sources and move to an upstream Node-gyp release with a compatible patched extractor. Application archive extraction uses tar 8.1.5.
- **Native modules.** better-sqlite3 13.2.0 compiled and reported SQLite 3.54.1 on macOS. Sharp, SWC and Node libzim loaded there. Sharp and Node libzim are optional runtime imports to keep a failed optional addon from blocking core boot. Termux still needs a successful Bionic build/load of better-sqlite3 and platform evaluation of SWC, Tailwind, Lightning CSS, esbuild and Rollup. Preserve the SQLite interface while investigating compiler and header errors. The sunset GraphicsMagick wrapper remains in optional document processing scope.

## Milestone 2B compiler correction

The earlier SWC entries describe the Milestone 2 lockfile. The current lockfile removes `@swc/core` and its platform artifacts. The remaining `@swc/helpers` entry is a JavaScript helper package used by the frontend dependency graph. The last stable npm publication of `@swc/core-android-arm64` is 1.3.11, with a matching optional artifact in `@swc/core@1.3.11`. Version 1.16.30 publishes Linux and macOS ARM64 artifacts but no Android ARM64 counterpart. Neither a historical pin nor a Linux ABI substitution is required. [Android artifact metadata](https://registry.npmjs.org/@swc%2fcore-android-arm64) · [SWC 1.16.30 metadata](https://registry.npmjs.org/@swc%2fcore/1.16.30)
