# Milestone 6.0A.4 — Production Installer and Runtime Integration

## Result

The Android ARM64 prebuilt package is integrated with the native Termux
supervisor and was installed and exercised in a dedicated Moto G Power runtime.
This remains an isolated prototype, not a production deployment. Production is
still revision `d29d3cb`; its release, configuration, database, services,
content, and preferences were not changed. The source-based installer remains
available for development and recovery.

Implementation revisions: `c28856a` (prebuilt supervisor integration),
`5f55e47` (restartable installed supervisor), and `75aac4c` (optional libzim
fallback). The tested archive contains full Git revision
`75aac4ca20e2c4a9a11977ea56d097833a8318ae`.

## Runtime and installer integration

`install/install_prebuilt_termux.sh` installs only into a new directory under
the Termux home. It verifies official ARM64 Termux, Node 24/ABI 137, required
tools, archive SHA-256, safe archive paths and links, the internal manifest,
platform metadata, native SQLite loading, esbuild, and available storage. It
extracts to a temporary staging directory, installs an immutable release at
`releases/<revision>`, and atomically selects it through `current`. It refuses
existing targets and protected production/source paths. The runtime layout is:

```text
<runtime>/
  current -> releases/<revision>
  releases/<revision>/
  config/runtime.env
  data/                 # SQLite database and application data
  logs/
  run/
  redis/
  shared/
  supervisor/           # stable lifecycle entrypoints
```

The private persistent environment file defines `NOMAD_HOME`, database,
storage, ports, application key, and supervisor paths. The installer migrates
and seeds only the new runtime, then starts it through the managed native
supervisor and requires a healthy response. It does not compile TypeScript,
build frontend assets, install npm packages, or migrate an existing database.
The installer and supervisor are carried inside each Android package so the
runtime is independent of the development checkout.

The stable CLI is `supervisor/nomad_termux.sh {start|stop|restart|status}`.
The configured `NOMAD_SUPERVISOR_PATH` intentionally points at the token-checked
internal helper used by OFFGRID's application-initiated restart service; the
CLI wrapper reserves and supplies that token. Missing or unreadable persistent
configuration, invalid active-release pointers, absent database files, and
unknown nonempty source-install roots fail closed instead of creating a new
empty runtime. Existing source installs continue to use their configured
environment and build tree.

The release selector and persistence layout prepare for Milestone 6B; automated
release update, migration rollback, and release garbage collection are not part
of this milestone.

## npm install-script review

The Android packager uses npm's default blocked-script behavior and handles the
six packages individually. It does not enable all dependency scripts.

| Package | Purpose and effect | Result on Termux / treatment |
| --- | --- | --- |
| `@openzim/libzim@4.7.0` | Optional native ZIM metadata and text extraction. Its generic install downloads a glibc artifact and invokes node-gyp, which is not a valid Bionic provisioning path. | A local build against Termux libzim 9.8.2-2 linked but failed at load time with an unresolved C++ symbol. The application now recognizes the actual “Could not locate the bindings file” loader error. Kiwix catalog entries remain visible using archive filename, filename-derived title, and file size; extraction reports that the optional binding is unavailable. No unsupported binary is bundled. Actual Kiwix browsing/extraction through this new package is outside the focused core acceptance. |
| `cpu-features@0.0.10` | Optional SSH CPU acceleration used by `ssh2`; not required for the application’s core runtime. | `ssh2` imports and constructs its client without the optional accelerator. |
| `msgpackr-extract@3.0.7` | Optional native acceleration for MessagePack string extraction. | The JavaScript fallback packs and unpacks data correctly on Mac and in the Termux package. |
| `protobufjs@7.6.6` | Postinstall performs an advisory version-scheme check; runtime protobuf APIs are JavaScript. | Message encoding/decoding passed without running the postinstall. |
| `ssh2@1.17.0` | Install script attempts optional native crypto acceleration. The app has no direct core dependency on that acceleration. | Import and client construction passed without building a native accelerator. |
| `tesseract.js@7.0.0` | Postinstall is an OpenCollective message; OCR language data is provisioned separately. | Worker factory import passed; OCR itself still requires language data. |

`admin/tests/production/optional-install-scripts.test.mjs` exercises the
JavaScript fallbacks and package imports. The physical runtime confirmed the
libzim loader error is classified as the supported optional-binding case, and
`better-sqlite3` and Android esbuild load. Libzim-enabled ZIM extraction is a
known optional-service limitation, not a core installer failure.

## Build artifact and provenance

The final physical archive was built in native Termux ARM64 using Node
`v24.23.0`, npm `12.2.3`, module ABI `137`, Termux/Bionic dependencies, and the
committed Android package tooling. It contains compiled backend/frontend
assets, migrations, production dependencies, native Android modules, supervisor
scripts, and the prebuilt installer. It excludes the development dependency
set and user data.

| Measurement | Verified value |
| --- | ---: |
| Archive | `offgrid-android-arm64-6a4c.tar.gz` |
| Archive SHA-256 | `4009f712f76d3e6a33c9f06a073d16a76cee964dc7b54f5dc2a7cc751aac9ab5` |
| Archive bytes | 153,452,602 (146.34 MiB) |
| Logical extracted payload | 558,255,678 bytes (532.40 MiB) |
| Archive entries | 58,230 total; 58,229 covered by internal manifest |
| Android allocated package directory | 731,269 KiB (714.13 MiB) |
| Packages | 954 production packages; 260 development packages excluded |

The archive was independently validated, including its platform metadata,
internal SHA-256 manifest and native dependency set. These package metrics
describe the isolated artifact only; no cleanup or production storage change
was performed.

## Automated verification

- `npm run typecheck`: passed.
- Production build: passed; existing unresolved topographic SVG and large-chunk
  warnings remain informational.
- Focused production tests: 8/8 passed (`runtime-discovery` and
  `optional-install-scripts`).
- Installer and supervisor `bash -n`: passed.
- Android archive safety self-test: 4/4 passed.
- `git diff --check`: passed.

The broader production test suite was not used as an acceptance gate: its
loopback listener cases are blocked by this Mac execution sandbox. No unrelated
regression suite was run.

## Physical Moto verification

The final package was installed at the dedicated isolated path
`$HOME/offgrid-runtime-6a4c` with application port `18086` and Redis port
`16381`. It was not pointed at `~/nomad-m2b` or any production data. The
installer completed its checksum, native dependency checks, migrations,
seeding, managed start, and health check. The retained task-created isolated
runtime and package directories were not deleted.

| Check | Result |
| --- | --- |
| Android ARM64 / Node ABI validation | Pass: Termux ARM64, Node 24.23.0, ABI 137 |
| Fresh isolated install | Pass; dedicated release, config, data and runtime directories created |
| Existing target refusal | Pass in the preceding isolated attempt; installer refused to overwrite and the database hash remained unchanged |
| Missing configuration | Pass in the preceding isolated attempt; launcher refused to guess/create a runtime |
| Release symlink confinement | Pass in automated disposable-fixture test |
| Application and Redis start | Pass; managed Redis, web and worker processes reported running |
| Service registration | Pass; isolated seed created 7 service catalog rows |
| Health | Pass, HTTP 200 after installation, normal start, and managed restart |
| Command Center and File Manager | Pass, HTTP 200 for `/` and `/files` |
| SQLite persistence/integrity | Pass before and after managed restart; 29 tables and `integrity_check = ok` |
| Native modules | Pass: better-sqlite3 and Android esbuild `0.25.12`; optional libzim failure correctly classified |
| Managed stop | Pass; Redis, web and worker no longer reported as managed processes |
| Offline startup/restart | Pass on the final `75aac4c` runtime with Wi-Fi and mobile data disabled; health and `/files` returned 200, SQLite integrity remained `ok`, managed restart returned health 200, then clean stop completed |
| Network restoration | Pass; Wi-Fi and mobile data restored to enabled, airplane mode remained disabled |
| Production isolation | Pass; production `d29d3cb`, its services, database, settings, Kolibri, and user content were not modified |

The full user-facing service catalog was not exhaustively smoke-tested. Seven
service catalog rows were seeded, but optional engine availability was not
validated as part of this core installer milestone. Kiwix's unavailable native
libzim binding has the explicit fallback described above; separately
provisioned engines still need their own acceptance checks.

## Remaining limitations and next step

- The archive is tied to Node major 24 and module ABI 137. A future Termux Node
  ABI change requires a newly built and validated Android archive.
- The installer is fresh-runtime-only. Milestone 6B must implement staged
  upgrade, active-release selection, database/configuration backup, and
  explicit recovery without automatic destructive rollback.
- Optional Kolibri, llama.cpp, Kiwix, EmulatorJS, CyberChef, translation,
  Copyparty, language/model assets, and user content are provisioned separately.
- Native libzim is not available in this package; safe catalog metadata
  fallback works, while operations needing its native extractor are reported
  unavailable.
- The physical prototype was verified in Termux on the Moto, but the package
  has not been adopted by production.

Milestone 6.0A.4 is complete as an isolated installer/supervisor integration
prototype. Production remains on `d29d3cb`; the next step is review and then
separately authorized production integration/deployment work.
