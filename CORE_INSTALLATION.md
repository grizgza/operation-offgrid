# Install the Operation OFFGRID core

Operation OFFGRID runs the Command Center, SQLite, Redis-backed downloads and administrative authentication in Termux. Optional native services are managed separately and may require their own assets, content or Android storage permissions. Use [Android testing](ANDROID_TESTING.md) for device procedures.

## Android ARM64 prebuilt installation

The preferred production path is the Android/Termux prebuilt package. It requires official ARM64 Termux, Node 24, Redis, Python, curl, tar, `sha256sum`, and `flock`; installation does not compile native modules. Copy the archive, its `.sha256` sidecar and the matching `install/install_prebuilt_termux.sh` to Termux. Choose a new runtime directory (the installer refuses existing paths and the current `nomad-m2b` production root):

```sh
bash ~/storage/downloads/install_prebuilt_termux.sh \
  "$HOME/offgrid-android-arm64.tar.gz" \
  "$HOME/offgrid-runtime"
```

The runtime contains immutable revision directories under `releases/`, a `current` release selector, and separate `config`, `data`, `logs`, `run`, `redis`, and `shared` directories. `config/runtime.env` is private and is the explicit source of persistent paths and ports. Use the installed manager for lifecycle operations:

```sh
bash "$HOME/offgrid-runtime/supervisor/nomad_termux.sh" status
bash "$HOME/offgrid-runtime/supervisor/nomad_termux.sh" stop
bash "$HOME/offgrid-runtime/supervisor/nomad_termux.sh" start
```

The installer prepares only a fresh runtime; it does not upgrade an existing source or production installation. Release switching and rollback remain future work. The source installer below remains the development and recovery workflow.

The installed runtime stores persistent paths and settings in `config/runtime.env`; managed commands refuse to guess a replacement runtime when that configuration or its database is missing. Use the installed `supervisor/nomad_termux.sh` wrapper for interactive lifecycle commands. OFFGRID application-initiated restarts use the private token-checked helper configured by the installer. Milestone 6.0A.4 records the physical isolated install, restart, integrity, and offline results in [the installer integration report](docs/MILESTONE_6_0A4_PRODUCTION_INSTALLER_INTEGRATION.md). This prototype has not replaced the production installation.

## macOS or Linux development host

Use a maintained Node 24 LTS release, npm, Python 3, make, a C/C++ compiler and a local Redis server. macOS uses the Command Line Tools compiler. The SQLite addon compiles during installation for the installed Node runtime.

In one terminal, start a disposable test Redis instance. For an installation that must retain queued jobs, use your existing persistent loopback Redis profile or configure append-only persistence in an app-private directory.

```sh
redis-server --bind 127.0.0.1 --port 16379 --save '' --appendonly no
```

In a second terminal at the checkout root:

```sh
cd admin
export NODE_ENV=production
export NOMAD_HOME="$HOME/.nomad"
export REDIS_PORT=16379
npm ci --include=dev
npm run build
cd build
node ace.js migration:run --force
node ace.js db:seed
node bin/server.js
```

Open `http://127.0.0.1:8080`. Use **Settings → Access** to enable authentication or LAN access as needed. Upgraded profiles keep existing credentials and authentication settings. In another terminal, `curl -fsS http://127.0.0.1:8080/api/health` should return `{"status":"ok"}`. For file downloads, run `node ace.js queue:work --queue=downloads` from the built app with the same environment. Stop the worker, then the web server, then the Redis instance you started. Ctrl-C and SIGTERM initiate shutdown. The worker waits for active jobs. Production HTTP shutdown allows five seconds for open sockets, including event streams.

To verify a deployment using the production manifests independently of the source dependency tree, copy `admin/build` to a separate directory, run `npm ci --omit=dev` there, then launch it using the same procedure. Build once for the target runtime and install its native runtime dependencies for the target architecture and libc.

## Configuration and data

Configuration can be supplied through exported variables. Use absolute paths for a stable configuration when launching from different directories.

| Setting | Default or behavior |
| --- | --- |
| `HOST` / `PORT` | `127.0.0.1` / `8080`. After restart, a saved LAN preference selects `0.0.0.0` when enabled or `127.0.0.1` when disabled. Until a preference is saved, `HOST` selects the address and a non-loopback address requires `NOMAD_ALLOW_LAN=true`. Unauthenticated LAN requires confirmation in Settings. |
| `REDIS_HOST` / `REDIS_PORT` | `127.0.0.1` / `6379`. Set the worker and web server to the same endpoint. |
| `NOMAD_HOME` | `~/nomad` on Termux, `~/.nomad` on desktop. |
| `NOMAD_STORAGE_PATH` / `DB_FILENAME` | `$NOMAD_HOME/data` / `$NOMAD_STORAGE_PATH/nomad.db`. Maps, ZIMs and knowledge base uploads follow the data directory. |
| `NOMAD_CONFIG_PATH` / `NOMAD_LOG_PATH` | `$NOMAD_HOME/config` / `$NOMAD_STORAGE_PATH/logs`. |
| `APP_KEY` | Optional import of the existing production key. When absent, the application creates and persists a private random key. |
| `NOMAD_SECURE_COOKIE` | `false` for loopback HTTP. Set `true` for an HTTPS deployment and configure `URL` as the public HTTPS origin. The proxy must preserve the original Host header. |
| `NOMAD_SERVICE_BACKEND` | `native`. Legacy Docker deployments select `docker` explicitly. |

Keep the existing SQLite file, configuration, key, content and Redis directory when upgrading. On Termux the script reads an existing `~/.nomad_env` unless you specify `NOMAD_ENV_FILE`. Retain the previous home, database and storage values, and stop the old installation before rebuilding. The native script only stops processes it started. Keep a backup snapshot before migrating. Core migrations and seeds leave existing service rows intact.

For legacy Docker deployments, point `NOMAD_STORAGE_PATH` and `DB_FILENAME` to the mounted data volume, `NOMAD_CONTAINER_STORAGE_PATH` to the matching host location, and `NOMAD_UPDATE_SHARED_PATH` to the existing updater volume. Run `docker compose run --rm --no-deps --entrypoint node admin ace.js admin:setup` with those same mounts and environment before starting a wildcard listener inside the container. The host publication stays on loopback unless you change it. The old MySQL container and backup are needed only to export historical MySQL-backed installs. The core uses SQLite. The Docker runtime path has separate verification coverage pending.

Check `$NOMAD_LOG_PATH/admin.log` and the process logs before retrying a failed start. If health returns 503, verify Redis PING on the configured host and port and confirm the SQLite path is accessible. A key mismatch indicates that the supplied `APP_KEY` differs from the persisted one. Restore the matching configuration from the existing installation.

For a physical verification run, set `NOMAD_HOME="$HOME/nomad-m2b"` and `NOMAD_ENV_FILE="$HOME/nomad-m2b/verification.env"` in Termux before running the bootstrap. This uses a disposable profile, so enrollment and persistence can be tested independently of any existing installation. Keep these variables in the same terminal session across install, start and restart.

The Termux installer refreshes package indexes and performs a full package upgrade before installing prerequisites. This keeps Node, libc++ and OpenSSL on a consistent Termux package set. It then checks the Node headers, AdonisJS decorator metadata through the TypeScript loader, and better-sqlite3 loading before building. Run `npm --prefix admin run check:compiler` after a clean install to check the compiler separately.


## Lightweight Termux update

Stop the old core with its existing checkout and make a backup of the existing profile. Extract the updated source to a new directory. If `admin/package.json` and `admin/package-lock.json` match the installed revision, reuse its existing Android-built `admin/node_modules`. You can symlink it from the new checkout to keep the old checkout available for rollback. Keep the old directory while the link is in use.

From the new checkout, use the same `NOMAD_HOME`, `NOMAD_ENV_FILE` and any overrides as before:

```sh
bash install/termux_core.sh rebuild
bash install/termux_core.sh start
```

Rebuild runs the compiler and SQLite preflights, compiles the source and runs the database initialization steps. Package upgrades and dependency installation are skipped. Use the normal `install` action if the manifests differ or dependencies are missing. Administrator enrollment is optional.
