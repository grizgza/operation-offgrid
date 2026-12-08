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

The [device procedure](ANDROID_TESTING.md) and [core installation guide](CORE_INSTALLATION.md) are the current runbooks. No installation fixes have been validated on the phone. Milestone 2B remains open.
