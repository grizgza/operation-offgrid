#!/data/data/com.termux/files/usr/bin/bash
# Convert the portable application payload into a Termux ARM64 runtime archive.
set -euo pipefail
[[ $# == 2 ]] || { echo "usage: $0 PORTABLE_ARCHIVE OUTPUT_ARCHIVE" >&2; exit 2; }
input=$(realpath "$1")
output=$(realpath -m "$2")
[[ -f "$input" && ! -e "$output" ]] || { echo 'Input missing or output already exists.' >&2; exit 2; }
[[ -n ${PREFIX:-} && $(uname -m) == aarch64 && $(dpkg --print-architecture) == aarch64 ]] || { echo 'Requires native ARM64 Termux.' >&2; exit 2; }
node -e "if(process.versions.node.split('.')[0]!=='24')throw Error('Requires Node 24')"
command -v npm >/dev/null && command -v python >/dev/null && [[ -r "$PREFIX/include/node/node.h" ]] || { echo 'Install Termux Node 24, Node headers and Python first.' >&2; exit 2; }
mkdir -p "$(dirname "$output")"
stage=$(mktemp -d "$(dirname "$output")/.offgrid-android.XXXXXX")
trap 'rm -rf "$stage"' EXIT
portable_root=$(python - "$input" <<'PY'
import posixpath, sys, tarfile
roots = set()
has_server = False
with tarfile.open(sys.argv[1], 'r|gz') as archive:
    for item in archive:
        name = item.name.rstrip('/')
        parts = name.split('/')
        if not name or name.startswith('/') or any(part in ('', '.', '..') for part in parts):
            raise SystemExit(f'Unsafe portable archive path: {item.name}')
        root = parts[0]
        roots.add(root)
        if len(roots) > 1:
            raise SystemExit('Portable archive must have one top-level directory.')
        if item.issym() or item.islnk():
            if item.linkname.startswith('/'):
                raise SystemExit(f'Absolute portable archive link: {item.name}')
            base = posixpath.dirname(name) if item.issym() else ''
            resolved = posixpath.normpath(posixpath.join(base, item.linkname))
            if resolved != root and not resolved.startswith(root + '/'):
                raise SystemExit(f'Portable archive link escapes package root: {item.name}')
        elif not (item.isfile() or item.isdir()):
            raise SystemExit(f'Unsupported portable archive member type: {item.name}')
        if item.isfile() and name == f'{root}/build/bin/server.js':
            has_server = True
if len(roots) != 1 or not has_server:
    raise SystemExit('Portable archive layout is invalid.')
print(roots.pop())
PY
)
tar -xzf "$input" --strip-components=1 -C "$stage"
export npm_config_nodedir="$PREFIX"
cd "$stage"
npm ci --omit=dev --no-audit --no-fund
node --input-type=module -e "import Database from 'better-sqlite3';const d=new Database(':memory:');if(d.pragma('integrity_check',{simple:true})!=='ok')process.exit(1);d.close()"
# Runtime packages can include their own development environment files and
# test-only TLS keys. They are not application configuration or runtime data.
find node_modules -type f \( -name '.env' -o -name '.env.local' -o -name '.env.test' -o -name '.env.production' \) -delete
find node_modules -type f \( -name '*.pem' -o -name '*.key' -o -name '*.p12' -o -name '*.pfx' \) \
  \( -path '*/test/fixtures/*' -o -path '*/tests/fixtures/*' -o -path '*/test/*/fixtures/*' \) -delete
# better-sqlite3 ships foreign-platform prebuilds in its npm tarball. The
# verified Termux build/Release addon is preferred by its loader, so remove
# the unused macOS/Linux/Windows prebuild bundle from this Android package.
rm -rf node_modules/better-sqlite3/prebuilds
rm -f node_modules/better-sqlite3/build/Release/test_extension.node
rm -rf node_modules/better-sqlite3/build/Release/obj.target node_modules/better-sqlite3/build/Release/.deps
find node_modules/better-sqlite3/build/Release -type f \( -name '*.o' -o -name '*.a' \) -delete
python - <<'PY' > native-modules.txt
import os, struct, sys
found = 0
for root, _, files in os.walk('node_modules'):
    for name in files:
        path = os.path.join(root, name)
        with open(path, 'rb') as f:
            header = f.read(20)
        if header[:4] != b'\x7fELF':
            continue
        if len(header) < 20:
            raise SystemExit(f'Truncated ELF dependency: {path}')
        bits = 64 if header[4] == 2 else 32 if header[4] == 1 else 0
        machine = struct.unpack('<H', header[18:20])[0]
        if bits != 64 or header[5] != 1 or machine != 183:
            raise SystemExit(f'Native dependency is not Android ARM64: {path} (ELF{bits}, e_machine={machine})')
        kind = 'Node addon' if name.endswith('.node') else 'native executable/library'
        print(f'{path}\t{kind}\tELF{bits}\tAArch64 (Termux/Android)')
        found += 1
if found == 0:
    raise SystemExit('No native Android ELF dependencies were found in the production dependency tree.')
PY
node - "$stage/runtime-platform.json" "$(npm --version)" <<'NODE'
const fs=require('node:fs');
const release=JSON.parse(fs.readFileSync('release.json','utf8'));
fs.writeFileSync(process.argv[2],JSON.stringify({platform:'android',architecture:process.arch,node:process.version,nodeModuleAbi:process.versions.modules,npm:process.argv[3],termuxPrefix:process.env.PREFIX,nativeBuild:'Termux Node headers, Android ARM64/Bionic',applicationVersion:release.applicationVersion,gitRevision:release.gitRevision,sourceTreeDirty:release.sourceTreeDirty,contents:'production dependencies',},null,2)+'\n')
NODE
cat > INSTALL.txt <<'EOF'
OFFGRID Android ARM64 Termux production package
Requires official Termux on Android ARM64, Node 24, Redis, curl, Python,
tar, sha256sum and standard Termux core utilities. The installer requires
flock; installation does not compile native modules. Built with Termux Node
headers and Bionic native modules. Optional service engines and their content
are provisioned separately. Verify the adjacent .sha256 sidecar and install
with the matching install/install_prebuilt_termux.sh script. The installer
uses an immutable release path and a separate persistent runtime/config/data
tree. It refuses to overwrite an existing runtime. Manage services with the
installed supervisor/nomad_termux.sh {start|stop|restart|status} command.
EOF
npm ls --omit=dev --depth=0 | sed '1s| .*| <Termux package root>|' > DEPENDENCIES.txt
find build node_modules supervisor install -type f -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
sha256sum package.json package-lock.json runtime-platform.json release.json native-modules.txt INSTALL.txt DEPENDENCIES.txt >> SHA256SUMS
mv "$stage" "$output.dir"
trap - EXIT
tar -czf "$output" -C "$(dirname "$output.dir")" "$(basename "$output.dir")"
sha256sum "$output" | awk '{print $1}' > "$output.sha256"
du -sk "$output.dir" "$output"
