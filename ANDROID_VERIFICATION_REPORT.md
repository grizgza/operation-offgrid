# Milestone 2B Android verification

Verification checkpoint on December 8, 2026. Source under test is `f34b803` on `modernize-termux`.

## Device and source transfer

| Check | Observation |
| --- | --- |
| Phone | Motorola Moto G Power (2026), Android 16, API 36 |
| Architecture | Android ABI `arm64-v8a`, kernel architecture `aarch64` |
| Memory | 7,842,348 KiB total and 3,511,132 KiB available at discovery |
| Storage | Android reported approximately 82 GiB available on the shared data volume. Termux-private free space still needs measurement inside the app. |
| ADB | Authorized USB device. The ADB shell could not enter the Termux app environment at discovery. |
| Source | Git archive of `f34b803` copied to `Download/nomad-termux-m2b-f34b803.tar.gz`; the Mac and phone produced the same SHA-256. The archive was generated from the committed tree. |
| Termux | Installed and opened F-Droid stable 0.118.3 (version code 1002) through ADB. Android denied `run-as` because the release is non-debuggable. Package candidates and toolchain versions need confirmation inside the app. |

Archive SHA-256: `db70d0a9dce5de5231a807e92946431e6212c97e7e7f8ba194ce95354259f5c5`.

## Outstanding checks

- Clean Termux installation, native toolchain and production build. SQLite's better-sqlite3 addon is required. SWC and the matching esbuild, Rollup and CSS tooling belong to the build. Sharp and Node libzim are optional runtime features and should be probed independently.
- SQLite migration, seed, integrity and persistence. Node-gyp failures need the compiler output and installed Node header path before changing the lockfile. Redis and production HTTP startup must also pass.
- Administrator enrollment, login, dashboard rendering, local assets, API authorization and unavailable-service status.
- Offline startup and restart, loopback-only default, explicit LAN access after enrollment, and restoration of loopback. Keep USB ADB attached throughout; plan any connectivity changes separately.
- Source tree and application state sizes, elapsed startup to HTTP readiness, idle CPU and RSS per owned process, Redis used memory, and process count. The discovery memory and storage samples are device capacity observations.

The [device procedure](ANDROID_TESTING.md) and [core installation guide](CORE_INSTALLATION.md) are the current runbooks. The compiler correction described below still needs a fresh on-device run. Milestone 2B remains open.


## Physical compiler failure and correction

The tester confirmed that a Termux package refresh and full upgrade resolved the system-library errors and Node.js 24.23.0 started. The original production build then failed loading the SWC 1.16.30 Android ARM64 binding. npm returned `ETARGET` for that artifact. The last matching stable Android pair in npm is 1.3.11.

The installed AdonisJS base tsconfig enabled `ts-node.swc`. This caused the ts-node-maintained ESM loader to load SWC when entering Ace, before the Assembler production compiler could run. Assembler 7.8.2 uses TypeScript and lists SWC only as its own development dependency. The project now explicitly disables SWC in its ts-node config and uses TypeScript transpile-only for the ESM loader. The production compiler and separate typecheck retain full TypeScript validation. Decorator and metadata flags remain inherited from AdonisJS, and the preflight verifies the actual emitted constructor metadata for an `@inject()` class. The matching `@swc/wasm@1.16.30` is published and supported by the loader's SWC adapter. The existing TypeScript dependency covers both required stages without an additional compiler.

A clean macOS npm 12 install passed the compiler metadata preflight, typecheck, production build, four Japa tests and four production tests. The installer now performs a full Termux package upgrade and explicitly checks the Node headers and SQLite addon. The fixed physical build, optional native probes and runtime acceptance remain pending. [Assembler compiler design](https://github.com/adonisjs/assembler#bundler)

## Native build passed; credential publication failed

The physical ARM64 Android run of `8738e9e` completed Vite and TypeScript production builds. During application initialization, the test device could create a temporary credential in the app-private Termux home but returned `EACCES` on the subsequent hard link. Both application-key generation and administrator enrollment used this operation. The denied syscall is confirmed from the on-device stack. A matching SELinux audit entry was unavailable through ADB, so the specific filesystem or policy rule behind the denial remains unconfirmed.

The correction uses the already-required SQLite driver to reserve the credential writer across processes. Under the reservation it verifies that the final path is absent, exclusively opens a same-directory staging file with mode `0600`, syncs and closes it, and publishes it with an atomic rename. The database used for that reservation contains no credential material. The operating system releases the reservation when a writer exits. A later writer can discard an unpublished staging file and retry. Existing final files retain their original contents and permissions.

The filesystem review found no remaining hard-link operations in application or installer source. Download publication and Kiwix library updates use same-directory rename, and native storage metrics use `statfs`. These are candidates for on-device verification, along with SQLite locking and the installer's reads from `/proc/<pid>/stat` for its own processes. Docker socket operations stay in the legacy backend. Keep the credential directory and the main SQLite database on Termux-private storage rather than shared Android storage.

The physical production **build gate passed**. Migration, enrollment, HTTP startup, offline and LAN checks, restart, persistence and resource measurements still require the credential-fixed on-device run.

On macOS, the TypeScript metadata preflight, typecheck and production build passed. All four Japa tests and six production tests passed. The new production regressions deny hard links with `EACCES`, race independent credential writers, check file modes and unchanged credentials, and interrupt a writer before publication to prove the next attempt can recover.


## Optional access controls

Fresh installs now open the Command Center directly on loopback. Administrator enrollment is optional. Prior credentials continue to require sign-in. Settings can persist authentication, password changes and LAN access independently. Passwordless LAN access requires explicit confirmation. The macOS suite passed eleven tests including credential crash recovery, localhost defaults, state persistence, session invalidation and confirmed passwordless LAN access. The native device must still verify the updated settings and full runtime lifecycle.
