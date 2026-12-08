# Physical ARM64 Android verification

This is the Milestone 2 device checkpoint. Use official Termux packages in the app's private filesystem. The commands below install the core and small dependencies. The web app and Redis download worker are the supported verification targets.

## 1. Check the device and bootstrap

Run in Termux on the test phone or tablet, from the modernization checkout. Use the repository origin that contains the committed branch or transfer an archive to the device. To export the local branch without publishing it, run this on the development host:

```sh
git archive --format=tar.gz --output=/tmp/nomad-termux-m2.tar.gz modernize-termux
```

Transfer that archive to the device. If you put it in Android's Downloads folder, run `termux-setup-storage` and grant Termux access, then extract into private storage:

```sh
mkdir -p "$HOME/nomad-src"
tar -xzf "$HOME/storage/downloads/nomad-termux-m2.tar.gz" -C "$HOME/nomad-src"
cd "$HOME/nomad-src"
```

```sh
termux-info
getprop ro.build.version.release
getprop ro.build.version.sdk
uname -m
dpkg --print-architecture
printf '%s\n' "$PREFIX"
df -h "$HOME"
bash install/termux_core.sh install
```

Check for ARM64 userspace (`aarch64`), readable package metadata, Node 24.x, successful npm clean install and build, migration and seeding with exit 0. The bootstrap requests `nodejs-lts npm redis clang make python pkg-config util-linux curl`. The installer runs `apt update` and `apt full-upgrade` before installing prerequisites, requires the Termux Node headers, and checks TypeScript's decorator metadata and SQLite addon loading before the build. The manifest permits the locked SQLite and esbuild lifecycle scripts under npm 12. Other optional hooks can remain blocked during this core check. Keep the device online for package installation and dependency downloads. Preserve the earliest failing command and its output if an Android addon or build tool fails.

```sh
node -p 'process.platform + " " + process.arch + " " + process.versions.node'
cd admin
node --input-type=module -e 'const {default: DB}=await import("better-sqlite3"); const db=new DB(":memory:"); console.log(db.pragma("integrity_check", {simple:true})); db.close()'
node --input-type=module -e 'for (const name of ["sharp","@openzim/libzim"]) { try { await import(name); console.log(name, "loaded") } catch (e) { console.log(name, e.message) } }'
cd ..
```

The command should report `android arm64 24.x.y` and SQLite `ok`. Record optional Sharp and libzim results independently. An absent optional addon does not prevent HTTP or database startup. Run `npm --prefix admin run check:compiler` to verify the TypeScript loader independently.

## 2. Enrollment, health, and offline use

```sh
bash install/termux_core.sh admin-setup
bash install/termux_core.sh start
bash install/termux_core.sh status
curl -fsS http://127.0.0.1:8080/api/health
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/system/services
```

Look for the hidden enrollment prompts, managed web and download worker processes, health `{"status":"ok"}` and an unauthenticated API response of `401`. Open `http://127.0.0.1:8080/login` in a fresh browser tab and enter the password. Expect the Command Center and native-unavailable indicators under Apps. Disable Internet and reload the dashboard and Apps after clearing the page cache or using a fresh browser profile. CSS, JS, login and navigation should load from the local server. Catalog downloads and online checks require separate network access.

## 3. Restart and network defaults

```sh
bash install/termux_core.sh stop
curl --max-time 3 -fsS http://127.0.0.1:8080/api/health
bash install/termux_core.sh start
curl -fsS http://127.0.0.1:8080/api/health
bash install/termux_core.sh diagnostics
```

The first curl should fail to connect. The second should return healthy. Sign in again if the browser session expired. Try the phone's Wi-Fi IP from a second device, replacing the example below with the actual address. Default behavior is refusal or timeout.

```sh
curl --connect-timeout 3 -fsS http://192.0.2.10:8080/api/health
```

For an explicit LAN test on an isolated trusted network after enrollment, stop the core and start it with `HOST=0.0.0.0 NOMAD_ALLOW_LAN=true bash install/termux_core.sh start`. If an existing `~/.nomad_env` exports these values, adjust that file for the test. Repeat the remote curl and confirm health succeeds and admin API access still requires authentication. Stop the core and restart with default loopback settings after the test. Read [security limits](SECURITY.md) before sending a password over HTTP.

## 4. Collect diagnostics

Record node/npm/Redis versions, Android/API level, package source, exact failure and relevant logs. The default logs are under `~/nomad/data/logs`.

```sh
bash install/termux_core.sh diagnostics
apt-cache policy nodejs-lts npm redis clang libvips libzim
tail -n 80 "$HOME/nomad/data/logs/web.log"
tail -n 80 "$HOME/nomad/data/logs/worker.log"
```

If npm or SQLite compilation fails, include the npm debug log and the output of `clang --version`, `python --version`, and `ls "$PREFIX/include/node/node.h"`. Review logs for private data before sharing. Native ELF diagnostics should show Android-compatible libraries. Conventional Linux ARM64 results do not establish Bionic compatibility. Full service integration, reboot policy, complete installer update/rollback, and low-storage recovery belong to later milestones.

## Milestone 2B recording

Collect `apt-cache policy nodejs-lts nodejs redis` after the package index is refreshed. Record the SQLite version from `SELECT sqlite_version()` and whether loading each optional addon succeeds. Use an isolated profile for first-run and restart checks. Record elapsed time from `start` invocation to readiness, `du -sk` separately for the checkout and profile, and sample CPU and RSS for the managed PIDs during idle. For Redis, `redis-cli INFO memory` reports `used_memory` and `used_memory_rss`. Keep production results in the [Android verification report](ANDROID_VERIFICATION_REPORT.md). If USB is unavailable, arrange another recovery path before changing connectivity.

After startup, collect the baseline from the verification terminal. The process sample is taken while the dashboard is idle:

```bash
termux-info
apt-cache policy nodejs-lts nodejs redis
node -p 'process.platform + " " + process.arch + " " + process.versions.node'
npm --version
redis-server --version
df -h "$HOME"
awk '/MemTotal|MemAvailable/ {print}' /proc/meminfo
du -sk "$HOME/nomad-src-m2b" "$HOME/nomad-src-m2b/admin/node_modules" "$NOMAD_HOME"
redis-cli -h 127.0.0.1 INFO memory | awk -F: '/^used_memory:|^used_memory_rss:/'
for record in "$NOMAD_HOME"/run/core/*.pid; do
  [ -f "$record" ] || continue
  read -r pid started < "$record"
  printf '%s PID %s\n' "${record##*/}" "$pid"
  awk '/^VmRSS:|^Threads:/ {print}' "/proc/$pid/status"
done
pids=$(awk '{print $1}' "$NOMAD_HOME"/run/core/*.pid | paste -sd, -)
top -b -d 2 -n 2 -p "$pids"
```

Use the second top sample for idle CPU. For a measured restart in the same profile, run `bash install/termux_core.sh stop` and then `time bash install/termux_core.sh start`. Keep the terminal output, including the readiness message and elapsed time.
