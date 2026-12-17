# Milestone 6.0A.3 — Android Production Distribution

## Status and scope

The native Android ARM64/Termux distribution prototype is implemented, packaged and physically verified in isolated Moto G Power directories. This is not a production deployment. Production remains on `d29d3cb`; no live release, database, content, service configuration or user preference was changed.

The application payload was built from revision `b58d7bb26dfcfed8483ca1454090ca0246689c72`. Android package tooling is committed through `339f6443d9bfde42560d05ab089612b9887227db` (implementation commits `b58d7bb`, `12f7f9e`, `5bb7400`, `339f644`). The artifact is [offgrid-android-arm64-6a3-release.tar.gz](/Users/justingriswold/Documents/ChatGPT/nomad-termux/dist/android-arm64/offgrid-android-arm64-6a3-release.tar.gz); its hash-only sidecar is beside it.

## Distribution architecture

The packaging flow separates the cross-platform application payload from Android-native production dependencies:

1. Build the backend JavaScript and frontend on macOS with Node 24.
2. `scripts/package-production.sh` creates a portable payload containing compiled JavaScript, frontend output, migrations, resources, production package metadata and lockfile. Native dependencies are omitted.
3. `scripts/package-android-termux.sh` runs in native ARM64 Termux, verifies the portable archive paths and links before extraction, installs the locked production dependency tree against Termux Node headers/Bionic, validates SQLite and every bundled ELF, and creates the checksummed Android archive.
4. `scripts/install-android-prebuilt.sh` verifies the archive hash, safe paths/links, file manifest, architecture and Node module ABI. It installs only to a new dedicated target, creates a disposable database, migrates and seeds it, starts temporary loopback Redis and the app for HTTP checks, then writes a standalone `start.sh`. It refuses to overwrite an unrecognized directory or migrate production.

The target installer does not run TypeScript, Vite, npm install or native compilation. The Android packaging step does compile `better-sqlite3` against the Termux headers; this produces the prebuilt addon for later installations. The existing source-based installation path remains available for development and recovery.

## Reproducible build and install

On the Mac, use the isolated Homebrew Node 24 toolchain explicitly (Node 26 remains the global default):

```sh
cd admin
PATH="/opt/homebrew/opt/node@24/bin:$PATH" npm ci
PATH="/opt/homebrew/opt/node@24/bin:$PATH" npm run build
cd ..
PATH="/opt/homebrew/opt/node@24/bin:$PATH" PORTABLE_ONLY=1 \
  bash scripts/package-production.sh /private/tmp/offgrid-android-portable
```

Copy the portable `.tar.gz` and `scripts/package-android-termux.sh` to Termux Downloads. On the ARM64 Android device, install Node 24, its headers, Python, Clang and Make, then run:

```sh
bash ~/storage/downloads/package-android-termux.sh \
  ~/storage/downloads/offgrid-android-portable.tar.gz \
  "$HOME/offgrid-android-arm64.tar.gz"
```

Copy the Android archive, its `.sha256` sidecar and `scripts/install-android-prebuilt.sh` to the target Termux host. The installer also requires Node 24, Redis, curl, Python, tar and `sha256sum` (Termux coreutils). Use a new isolated directory for the prototype:

```sh
bash ~/storage/downloads/install-android-prebuilt.sh \
  "$HOME/offgrid-android-arm64.tar.gz" \
  "$HOME/offgrid-prebuilt-test"
```

The generated `start.sh` uses persistent paths beneath that chosen target and defaults to loopback port 8080. It expects Redis to be managed separately. The production service supervisor and release are not replaced by this prototype.

## Build provenance and archive

| Property | Verified value |
|---|---|
| Application version | `0.0.0` (current `admin` package metadata) |
| Application source revision | `b58d7bb26dfcfed8483ca1454090ca0246689c72` |
| Package tooling revision | `5bb740063e59174acde90ae37c609e5838133132`; validator correction committed as `339f6443d9bfde42560d05ab089612b9887227db` |
| Target | Android ARM64, native Termux/Bionic |
| Device Node / npm | Node `v24.23.0`, npm `12.2.3`, Node module ABI `137` |
| Mac build Node / npm | Node `v24.24.0`, npm `11.21.3` |
| Android build tools | Python `3.14.10`, Clang `21.1.8`, GNU Make `4.4.1` |
| Archive size | 153,659,774 bytes (146.54 MiB) |
| Archive SHA-256 | `6fff74d475b8ba97b2792311d327f6dee395ce5e16b0f2b309156fd59b3fdc36` |
| Archive file entries | 58,224 regular files; 58,223 covered by the internal manifest (the archive sidecar covers the entire archive) |
| Logical extracted payload | 558,226,045 bytes (532.37 MiB) |
| Android allocated extracted package | 731,234 KiB (714.10 MiB) |
| Installed isolated target | 731,605 KiB (714.46 MiB) |

The archive embeds `release.json`, `runtime-platform.json`, `INSTALL.txt`, `DEPENDENCIES.txt`, `native-modules.txt` and `SHA256SUMS`. The five Node addons plus Android `esbuild` executable are all ELF64 AArch64. Their combined file size is 49,700,657 bytes (47.40 MiB). The `better-sqlite3` addon opened an in-memory database and passed SQLite integrity before packaging. Foreign-platform `better-sqlite3` prebuilds and its test extension/object intermediates are excluded.

The portable intermediate measured 33,292 KiB allocated (32.51 MiB) and 14,724,161 compressed bytes (14.04 MiB). The native dependency manifest records all six ELF files, not only `.node` addons.

No credentials, local configuration, database, backup, model, ZIM, ROM, map archive or other user content is included.

## Storage comparison

Measurements below use logical file sizes for cross-platform comparison; Termux `du` allocation is listed separately because its 4 KiB allocation per small file inflates the physical total.

| Component | Development source tree | Android package | Change |
|---|---:|---:|---:|
| `node_modules` logical bytes | 581.98 MiB | 494.95 MiB | 87.03 MiB lower (14.95%) |
| Compiled build logical bytes | 31.24 MiB | 29.84 MiB | 1.40 MiB lower |
| `build/public` | 10.81 MiB | 10.81 MiB | unchanged |
| `build/public/assets` | 5.02 MiB | 5.02 MiB | unchanged |
| Combined build + dependencies | 613.21 MiB | 532.37 MiB | 80.85 MiB lower (13.18%) |

The source `node_modules` measurement is the Mac ARM64 development tree; the Android measurement is the Termux ARM64 production tree, so native platform packages differ as well as omitted development packages. The production install contained 954 packages and excluded the 260 development packages recorded in the accepted 6.0A.2 audit. The final archive contains five native Node addons and one Android-specific executable; it has no Mac-native addon.

The accepted 6.0A.2 macOS package measured 741.0 MiB extracted and 176.7 MiB compressed, with 61.6 MiB reported savings. Its allocated-size methodology and Darwin dependencies differ, so the Android values above should not be treated as a direct apples-to-apples replacement measurement. The Android archive is 30.16 MiB (17.1%) smaller compressed than that macOS artifact.

The installer’s storage preflight estimated a 1,572 MiB temporary peak for archive + extraction stage + installed copy + safety allowance. At the final physical install, 42,483 MiB was available. The peak is a conservative estimate, not a sampled high-water measurement. A separate npm production dependency install took approximately 3 minutes during package creation; this is a one-time packaging operation, not part of the prebuilt target install.

## Focused automated verification

- Shell syntax checks passed for the portable packager, Android packager and installer.
- Four archive safety fixtures passed: safe member, traversal/absolute-path rejection, ARM64 versus foreign ELF rejection, and in-package versus escaping link targets.
- Disposable malicious portable archives were run through the Termux packager. A `../escape` member and an escaping symlink were each rejected before extraction and produced no output archive.
- Existing production packaging safeguard tests passed (overwrite refusal and failed preflight leaves no output).
- The final Android archive validator streamed all 58,224 files, verified all 58,223 embedded checksums, checked the external SHA-256, confirmed Android/ARM64 metadata, validated `better-sqlite3`, all `.node` addons and Android `esbuild`, and checked the native dependency manifest.

## Physical Moto verification

All checks used dedicated `offgrid-prebuilt-6a3-*` Termux targets and random loopback application/Redis ports. No production port or `NOMAD_HOME` was used.

| Check | Result |
|---|---|
| Archive extraction and hashes | Pass; installer verified the archive and every internal checksum |
| Fresh database migrations | Pass; completed in 428 ms |
| Service registration | Pass; 7 service rows seeded |
| SQLite integrity | Pass (`ok`) |
| Native dependency loading | Pass; better-sqlite3 integrity check and application startup succeeded |
| Native modules and executable | Pass; all five `.node` addons loaded in Node; Android `esbuild` ran and reported `0.25.12` |
| Isolated health | Pass, `{"status":"ok"}` |
| Frontend delivery | Pass, HTTP 200 |
| Native File Manager route `/files` | Pass, HTTP 200 |
| Cold app startup in installer check | 6 seconds |
| Full timed fresh install | 91 seconds, including verification, migration, seed, health checks and copy |
| Generated launcher | `bash -n start.sh` passed; its offline launch passed |
| Offline startup | Wi-Fi and mobile data disabled; SQLite remained `ok`, health JSON was healthy, frontend and `/files` each returned HTTP 200 |
| Existing compatible target handling | Pass; final archive checksum verified and same-revision/ABI target recognized without changing files or database |
| Network restoration | Wi-Fi and mobile data returned to their prior enabled settings |

The installer’s temporary Redis and application processes were stopped after each check. The live production installation and services were not restarted. The optional-service status endpoints were not smoke-tested.

## Platform dependencies and limitations

- The Android package is built on-device using Node headers and Bionic; generic Linux ARM64 and macOS ARM64 binaries are not reused.
- Prebuilt installation requires Node 24 with ABI 137, Redis, curl, Python, tar and `sha256sum`. Building the package additionally requires Node headers, Clang and Make.
- npm 12 reported six install scripts blocked by its script-approval policy: `@openzim/libzim`, `cpu-features`, `msgpackr-extract`, `protobufjs`, `ssh2` and `tesseract.js`. This did not prevent core migrations, health, frontend or File Manager checks. Optional functionality that depends on those install-script side effects remains unverified; in particular, this milestone does not establish a Termux libzim/Kiwix runtime.
- llama.cpp, Kolibri, Kiwix, EmulatorJS, CyberChef, translation engines, Copyparty and user content remain separate provisioning concerns. The core archive does not bundle their service runtimes or content.
- The prototype installer can install into a new isolated runtime or recognize a compatible same-revision/ABI target. It deliberately cannot upgrade, replace or migrate the existing production deployment, and `start.sh` has not been integrated with the production supervisor.
- The application package version remains the repository’s current `0.0.0` metadata; the Git revision and archive checksum provide artifact identity.

## Acceptance and next step

The Android ARM64 archive and repeatable packaging/install prototype are ready for review. Physical isolation, offline startup, core native dependencies, migrations and HTTP delivery passed. This milestone does not authorize production rollout; adopting the prebuilt runtime in the supported managed production lifecycle requires a separately approved integration and deployment step. Existing source installation remains the recovery path.
