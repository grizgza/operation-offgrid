#!/data/data/com.termux/files/usr/bin/bash
# Read-only physical preflight for the isolated 6B.5B.2 migration rehearsal.
set -euo pipefail
umask 077
OUT="$HOME/storage/downloads/offgrid-6b5b2-preflight.txt"
exec >"$OUT" 2>&1

echo '6B.5B.2 READ-ONLY PHYSICAL PREFLIGHT'
echo "TIMESTAMP=$(date -Iseconds)"
echo "ARCH=$(uname -m) PREFIX=${PREFIX:-unset} NODE=$(node --version 2>/dev/null || true) ABI=$(node -p 'process.versions.modules' 2>/dev/null || true)"
echo 'AVAILABLE_STORAGE_KIB:'
df -Pk "$HOME" "$HOME/storage/shared" /storage/FF72-BBDE 2>&1 | awk 'NR==1 || !seen[$NF]++'

python3 - "$HOME" <<'PY'
import glob, hashlib, json, pathlib, re, shlex, sqlite3, subprocess, sys, urllib.request
home = pathlib.Path(sys.argv[1]).resolve(strict=True)
env = home / ".nomad_env"
def literal_setting(path, name):
    if not path.is_file(): return None
    for line in path.read_text(errors="replace").splitlines():
        line = line.strip()
        if line.startswith("export "): line = line[7:].strip()
        if "=" not in line: continue
        key, raw = line.split("=", 1)
        if key.strip() != name: continue
        try: parts = shlex.split(raw, posix=True)
        except ValueError: continue
        if len(parts) != 1: continue
        value = parts[0].replace("${HOME}", str(home)).replace("$HOME", str(home))
        if re.search(r"\$(?!HOME\b|\{HOME\})", value): continue
        return value
    return None
selected_env = literal_setting(env, "NOMAD_ENV_FILE")
effective_env = pathlib.Path(selected_env) if selected_env else env
nomad_home_value = literal_setting(effective_env, "NOMAD_HOME")
nomad_home = pathlib.Path(nomad_home_value).resolve(strict=False) if nomad_home_value else None
print(f"PRODUCTION_ENV_PRESENT={env.is_file()}; configured_NOMAD_HOME={nomad_home if nomad_home else 'unresolved'}")
prod = home / "nomad-m2b"
print(f"PRODUCTION_ROOT_PRESENT={prod.is_dir()}; production_root_symlink={prod.is_symlink()}; env_root_matches={nomad_home == prod.resolve(strict=False) if nomad_home else False}")

roots = [pathlib.Path(value) for value in sorted(glob.glob(str(home / "offgrid-update-6b3a-*")))]
if not roots:
    print("ISOLATED_6B3A_RUNTIME=not found")
for root in roots:
    print(f"ISOLATED_ROOT={root}; symlink={root.is_symlink()}; directory={root.is_dir()}")
    if root.is_symlink() or not root.is_dir():
        continue
    descriptor_path = root / "offgrid-runtime.json"
    marker_path = root / ".offgrid-isolated-test.json"
    try:
        descriptor = json.loads(descriptor_path.read_text())
        marker = json.loads(marker_path.read_text())
        canonical = str(root.resolve(strict=True))
        identity_ok = (descriptor.get("runtimeId") == marker.get("runtimeId") and
                       descriptor.get("canonicalRoot") == canonical and marker.get("canonicalRoot") == canonical and
                       marker.get("productionTargetingDisabled") is True and
                       descriptor.get("productionTargetingDisabled") is True)
        pointer = root / descriptor["activePointer"]
        active = pointer.resolve(strict=True) if pointer.is_symlink() else None
        print(f"ISOLATED_IDENTITY={identity_ok}; runtime_id={descriptor.get('runtimeId')}; revision={descriptor.get('revision')}; install_type={descriptor.get('installType')}; active_pointer={descriptor.get('activePointer')}; active_target={active}; target_under_root={bool(active and active.is_relative_to(root.resolve()))}")
        print(f"ISOLATED_MARKER_MODE={marker.get('mode')}; test_only={descriptor.get('isolatedAndroidTestOnly')}; protected_path_count={len(marker.get('protectedPaths', [])) if isinstance(marker.get('protectedPaths'), list) else 0}")
        db_value = descriptor.get("databasePath")
        db = pathlib.Path(db_value) if db_value else None
        if db and not db.is_absolute():
            db = root / db
        if db and db.is_file() and db.resolve().is_relative_to(root.resolve()):
            connection = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=2)
            integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
            tables = {r[0] for r in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            ledger = connection.execute('SELECT count(*) FROM adonis_schema').fetchone()[0] if 'adonis_schema' in tables else None
            connection.close()
            print(f"ISOLATED_SQLITE=integrity:{integrity}; migration_rows:{ledger}")
        else:
            print("ISOLATED_SQLITE=missing-or-outside-root")
        port = descriptor.get("port")
        if isinstance(port, int) and 1 <= port <= 65535:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=2) as response:
                    print(f"ISOLATED_HEALTH_HTTP={response.status}")
            except Exception as exc:
                print(f"ISOLATED_HEALTH=not-responding ({type(exc).__name__})")
        release = root / "releases" / "a35452f499538117374483e21d0d40764a9324a6"
        print(f"LEGACY_RELEASE_RETAINED={release.is_dir()}; bytes={sum(p.stat().st_size for p in release.rglob('*') if p.is_file()) if release.is_dir() else 0}")
        for name in ("update/offgrid_update_prototype.py", "update/package_android_update_test.py", "update/test-signing/public.pem"):
            path = root / name
            print(f"REHEARSAL_ASSET {name} present={path.is_file()} executable={path.stat().st_mode & 0o111 != 0 if path.is_file() else False}")
    except Exception as exc:
        print(f"ISOLATED_INVENTORY_ERROR={type(exc).__name__}; root={root}")

candidate = home / "storage/downloads/offgrid-android-arm64-39032f8.tar.gz"
if candidate.is_file():
    digest = hashlib.sha256(candidate.read_bytes()).hexdigest()
    print(f"CANDIDATE_ARCHIVE_PRESENT=true; bytes={candidate.stat().st_size}; sha256={digest}")
else:
    print("CANDIDATE_ARCHIVE_PRESENT=false")

try:
    result = subprocess.run(["ps", "-A", "-o", "PID,ARGS"], text=True, capture_output=True, timeout=3)
    needles = ("offgrid-update-6b3a-", "nomad-m2b")
    rows = [line.strip() for line in result.stdout.splitlines() if any(n in line for n in needles)]
    print("PROCESS_MATCHES_BEGIN")
    print("\n".join(rows) if rows else "none")
    print("PROCESS_MATCHES_END")
except Exception as exc:
    print(f"PROCESS_INVENTORY_UNAVAILABLE={type(exc).__name__}")
PY

echo 'READ_ONLY_PREFLIGHT_COMPLETE'
ls -l "$OUT"
wc -l "$OUT"
