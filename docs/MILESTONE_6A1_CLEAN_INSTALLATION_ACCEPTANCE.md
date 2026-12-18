# Milestone 6A.1 — Clean Android Installation Acceptance

## Result

**Conditional PASS.** The validated Android ARM64 package installed as a new
Termux runtime on the physical Moto G Power (2026), initialized its own
configuration and database, applied migrations and service seed data, started
under the managed supervisor, and served the application in Android Chrome.
The existing production runtime was not restarted or modified. The isolated
runtime has been stopped and retained for review; no cleanup was performed.

The remaining condition is a true offline install/start test. Wi-Fi and mobile
data were left enabled because disabling device radios would disrupt the live
production LAN service, and this non-rooted device has no isolated network
namespace available. The HTTP application was otherwise verified locally.

## Package and prerequisites

| Item | Verified value |
| --- | --- |
| Package revision | `a35452f499538117374483e21d0d40764a9324a6` |
| Target | Android ARM64 / Termux Bionic |
| Archive | `offgrid-5j4a-a35452f-android.tar.gz` |
| Archive size | 149,957,655 bytes (143.0 MiB) |
| SHA-256 | `caf7fff8f0d5b2fbf2ca29626c9647587af7696bc9d62de4478318e6013c7411` |
| Archive entries | 62,523 total; 58,230 regular files |
| Embedded integrity manifest | 58,229 entries, verified by installer |
| Device | Moto G Power (2026), Android 16 / SDK 36, `aarch64` |
| Termux | 0.118.3 |
| Node / npm | Node 24.23.0, npm 12.2.3, module ABI 137 |
| Redis | Termux Redis 8.12.1 |

The installer also requires official Termux tools `tar`, `python`, `sha256sum`,
`curl`, `redis-server`, `redis-cli` and `flock`. These prerequisites were
already present. The package includes the compiled application, production
JavaScript dependencies, frontend assets, Android-native Node modules,
migrations, seeders, runtime templates, and the managed supervisor. It does not
include user data, optional service runtimes/content, or a Node/Redis system
installation. General-purpose Android/Linux ARM64 Node addons are not a
substitute for the required Termux/Bionic package.

The fresh-install path itself uses the local archive and installed Termux
prerequisites; it does not run npm, compile native modules, or download
application dependencies. Provisioning the Termux prerequisites may require
internet access. Once those prerequisites and the package are present, the
installer is designed to operate without downloads, but offline execution of
this revision was not demonstrated in this run.

## Installation and isolation

The package checksum matched both the supplied sidecar and the expected
revision checksum. Installation used a new directory at
`$HOME/offgrid-6a1-acceptance`, app port `18087`, and Redis port `16382`. The
installer completed in **51.217 seconds** (including extraction, dependency
validation, migrations, service seeding, managed startup and its health gate).
The startup portion was not independently timed. A subsequent managed restart
completed and returned healthy in **23 seconds wall time**.

| Acceptance check | Result |
| --- | --- |
| Existing target protection | Pass. A second invocation against the same isolated target failed with “Runtime target already exists; refusing to overwrite it.” The isolated database SHA-256 was unchanged. |
| Package verification | Pass. The installer accepted the checksum and embedded manifest; the runtime release reports the package revision above. |
| Runtime initialization | Pass. Separate config, app key, `data/nomad.db`, logs, Redis state, process/run directory, shared directory, release and supervisor were created under the isolated root. The isolated key did not match the discovered production key. |
| Migrations and initial data | Pass. 33 `adonis_schema` records and seven seeded service rows; `PRAGMA integrity_check` returned `ok`. Installer reported migrations completed in 344 ms. |
| Native dependencies | Pass. Android `better-sqlite3` opened an in-memory database with integrity `ok`; Android esbuild reported 0.25.12. |
| Managed services | Pass. Isolated Redis, web and worker reported running. Redis responded `PONG`. |
| Application health | Pass. Isolated `/api/health` returned HTTP 200 before and after managed restart. Production `http://127.0.0.1:8080/api/health` remained HTTP 200 throughout and after isolated shutdown. |
| Local browser UI | Pass. Android Chrome rendered the Command Center and the Settings Access and native File Manager screens at `localhost:18087`. The fresh Access page showed its default authentication and LAN settings disabled; production preferences were untouched. |
| Frontend assets | Pass. The root page referenced 19 local JavaScript/CSS assets; all 19 returned HTTP 200 with local content types. `/`, `/home`, `/files`, `/settings/access`, and `/settings/apps` returned HTTP 200. |
| Optional service detection | Pass for the service states surfaced in Settings. Information Library and AI Assistant were detected as installed but stopped. File Sharing, Data Tools and Retro Gaming were not installed; Notes reported unsupported. Services not bundled/provisioned remain unavailable in a clean runtime. |
| Clean shutdown | Pass. The isolated supervisor stop closed port 18087 and Redis port 16382. Production health remained HTTP 200. |

The isolated database and configuration are distinct from production. The
isolated app used its own Redis port and process supervision. It did not use
production databases, passwords, service data or content. No production
listener or database was changed.

### Storage-root isolation finding

The first File Manager roots request revealed that the Termux app normally
derives shared-storage discovery from `$HOME/storage`; with the default shared
Termux HOME, the isolated instance could enumerate the existing removable
storage root. No user files were opened or modified. We stopped the isolated
service, assigned it a dedicated empty `HOME` under its own runtime, cleared
only the test-created storage-location registry, and restarted the isolated
runtime. Its subsequent roots response contained only unavailable, empty
internal categories under the isolated home and no removable-storage root.
The Android File Manager screen then showed those locations as unavailable.
This confirms the isolation boundary for this test; it also documents that
future side-by-side Termux instances must use distinct HOME and storage roots.
No package or production source code was changed for this runtime-only setup.

## Measured footprint

| Measurement | Result |
| --- | ---: |
| Compressed archive | 143.0 MiB |
| Archive logical regular-file payload | 528.70 MiB |
| Archive payload rounded to 4 KiB blocks | 693.49 MiB estimate |
| Complete installed isolated runtime (`du -sk`) | 728,078 KiB / 711.01 MiB allocated |
| Installed `node_modules` | 690,185 KiB / 674.01 MiB allocated |
| Compiled build directory | 29,502 KiB / 28.81 MiB allocated |
| Frontend `build/public` | 7,609 KiB / 7.43 MiB allocated |
| SQLite database | 253,952 bytes / 0.24 MiB (plus empty WAL and 32 KiB SHM while open) |
| Current free internal storage after install | 29,754,356 KiB / 28.38 GiB |
| Installer's conservative free-space floor | 1,599,476 KiB / 1.53 GiB |

The per-directory `du` figures overlap and must not be summed. The full-runtime
figure is the total. The installer computes a conservative preflight floor as
archive size plus twice the 4 KiB-rounded extracted payload plus 32 MiB for
staging and runtime overhead. Peak temporary storage was not sampled directly;
the 1.53 GiB value is the installer estimate, not a measured peak. The clean
database and shared directory contain no imported user content.

## Failure handling and offline limits

The existing five disposable archive-safety tests recorded in the 5J.4A
preparation report were reused; they cover unsafe archive paths/links, invalid
package metadata/checksums, and rejection of existing/protected targets. The
current package's existing-target refusal was additionally verified on device,
with the isolated DB unchanged. The full set was not repeated. Insufficient
storage and interrupted extraction were not induced on the physical device;
installer preflight and prior disposable safety evidence remain the basis for
those cases.

No device-wide radios were toggled. Doing so would interrupt the live LAN
production application, and no per-process firewall/network namespace was
available without root. Thus offline startup is **not passed** by this
milestone. Prior 6A.4 offline results apply to that earlier package/runtime,
not to the current `a35452f` archive.

## Remaining work

- Repeat startup with WAN blocked while preserving the local production LAN,
  when a safe isolated network test is available.
- Continue with 6A.2 packaging/update acceptance. This clean installer remains
  fresh-runtime-only and is not a production update mechanism.
- Optional services require their supported separate provisioning; the clean
  package does not include their runtimes or content.
- Keep the isolated runtime and its task-created staging files until separately
  approved for cleanup.

Production remains on source-based revision
`a35452f499538117374483e21d0d40764a9324a6`. The isolated test services were
stopped. No rollback, deployment, production restart, Kolibri change, cleanup,
or user-content modification occurred. `PUBLIC_DOMAIN_EBOOKS_REPORT.md` and
the other pre-existing untracked user documents remain untouched.
