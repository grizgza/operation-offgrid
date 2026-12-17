#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
umask 077

fail() { printf 'N.O.M.A.D. llama.cpp installer: %s\n' "$*" >&2; exit 1; }
[[ -n ${PREFIX:-} && $(uname -m) == aarch64 && $(dpkg --print-architecture) == aarch64 ]] || fail 'Run from ARM64 Termux.'
[[ $(id -u) != 0 ]] || fail 'Run as the regular Termux user.'
[[ -f ${NOMAD_ENV_FILE:-$HOME/.nomad_env} ]] && source "${NOMAD_ENV_FILE:-$HOME/.nomad_env}"
NOMAD_HOME="${NOMAD_HOME:-$HOME/nomad}"
ARCHIVE="${1:-${NOMAD_LLAMA_RUNTIME_ARCHIVE:-}}"
[[ -n "$ARCHIVE" && -f "$ARCHIVE" ]] || fail 'Supply the verified llama.cpp runtime archive path.'
EXPECTED_SHA=f7895ad85ae9c0f3454b726a7a7db00bb79afea0c49f417443199ccef4e4067d
PINNED_COMMIT=7b923e60af99239b876f33c192b736623ab573cf

python3 - "$ARCHIVE" <<'PY' || exit 1
import sys, tarfile
allowed = {
    'llama-server', 'build-info.txt', 'licenses/llama.cpp/LICENSE',
    'licenses/kleidiai/LICENSES/Apache-2.0.txt',
    'licenses/kleidiai/LICENSES/BSD-3-Clause.txt',
}
try:
    with tarfile.open(sys.argv[1], 'r:gz') as archive:
        members = archive.getmembers()
        names = {m.name for m in members}
        if len(members) != len(allowed) or names != allowed or any(not m.isfile() for m in members):
            raise ValueError('archive members do not match the approved runtime bundle')
        if next(m for m in members if m.name == 'llama-server').size > 64 * 1024 * 1024:
            raise ValueError('unexpected binary size')
except Exception as exc:
    print(f'unsafe or invalid runtime archive: {exc}', file=sys.stderr)
    raise SystemExit(1)
PY
ARCHIVE_SHA="$(sha256sum "$ARCHIVE" | cut -d' ' -f1)"
TMP="$(mktemp -d "${TMPDIR:-$HOME}/nomad-llama-install.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
tar -xzf "$ARCHIVE" -C "$TMP" --no-same-owner
[[ "$(sha256sum "$TMP/llama-server" | cut -d' ' -f1)" == "$EXPECTED_SHA" ]] || fail 'llama-server binary checksum does not match the approved build.'
grep -qx "llama_cpp_commit=$PINNED_COMMIT" "$TMP/build-info.txt" || fail 'build source revision does not match the approved build.'
grep -qx 'android_abi=arm64-v8a' "$TMP/build-info.txt" || fail 'build ABI is not Android ARM64.'
grep -qx 'KLEIDIAI=enabled' "$TMP/build-info.txt" || fail 'KleidiAI metadata is missing.'
VERSION="$("$TMP/llama-server" --version 2>&1 | head -n 3)" || fail 'candidate executable failed --version.'
[[ "$VERSION" == *'1.2.0'* ]] || fail 'candidate executable did not report llama.cpp 1.2.0.'
if pgrep -x llama-server >/dev/null 2>&1; then fail 'A llama-server is running; stop the managed inference service before installation.'; fi

DEST_DIR="$NOMAD_HOME/bin"
DEST="$DEST_DIR/llama-server"
BACKUP_DIR="$NOMAD_HOME/backups/native-ai"
LICENSE_DIR="$NOMAD_HOME/share/licenses"
[[ ! -L "$DEST_DIR" && ! -L "$DEST" ]] || fail 'Refusing symlinked managed binary paths.'
mkdir -p "$DEST_DIR" "$BACKUP_DIR" "$LICENSE_DIR/llama.cpp" "$LICENSE_DIR/kleidiai/LICENSES"
chmod 700 "$DEST_DIR" "$BACKUP_DIR"
PREVIOUS_BACKUP=none
if [[ -x "$DEST" ]]; then
  OLD_SHA="$(sha256sum "$DEST" | cut -d' ' -f1)"
  [[ "$OLD_SHA" == "$EXPECTED_SHA" ]] && { printf 'runtime_already_installed=true\nllama_sha256=%s\narchive_sha256=%s\n' "$EXPECTED_SHA" "$ARCHIVE_SHA"; exit 0; }
  PREVIOUS_BACKUP="$BACKUP_DIR/llama-server-managed-${OLD_SHA:0:12}.bin"
  cp -p "$DEST" "$PREVIOUS_BACKUP"
fi
if [[ ! -e "$DEST" && -x "$PREFIX/bin/llama-server" ]]; then
  OLD_SHA="$(sha256sum "$PREFIX/bin/llama-server" | cut -d' ' -f1)"
  PREVIOUS_BACKUP="$BACKUP_DIR/llama-server-termux-${OLD_SHA:0:12}.bin"
  cp -p "$PREFIX/bin/llama-server" "$PREVIOUS_BACKUP"
fi
cp "$TMP/llama-server" "$DEST_DIR/.llama-server.new"
chmod 700 "$DEST_DIR/.llama-server.new"
[[ "$(sha256sum "$DEST_DIR/.llama-server.new" | cut -d' ' -f1)" == "$EXPECTED_SHA" ]] || fail 'staged executable checksum changed during installation.'
mv -f "$DEST_DIR/.llama-server.new" "$DEST"
install -m 600 "$TMP/build-info.txt" "$DEST_DIR/llama-server.build-info"
install -m 644 "$TMP/licenses/llama.cpp/LICENSE" "$LICENSE_DIR/llama.cpp/LICENSE"
install -m 644 "$TMP/licenses/kleidiai/LICENSES/Apache-2.0.txt" "$LICENSE_DIR/kleidiai/LICENSES/Apache-2.0.txt"
install -m 644 "$TMP/licenses/kleidiai/LICENSES/BSD-3-Clause.txt" "$LICENSE_DIR/kleidiai/LICENSES/BSD-3-Clause.txt"
[[ "$(sha256sum "$DEST" | cut -d' ' -f1)" == "$EXPECTED_SHA" ]] || fail 'installed runtime checksum verification failed.'
POST_VERSION="$("$DEST" --version 2>&1 | head -n 3)" || fail 'installed runtime failed --version.'
printf 'runtime_installed=%s\nllama_sha256=%s\narchive_sha256=%s\n' "$DEST" "$EXPECTED_SHA" "$ARCHIVE_SHA"
printf 'build_source=%s\n' "$PINNED_COMMIT"
printf 'version=%s\n' "${POST_VERSION//$'\n'/; }"
printf 'previous_binary_backup=%s\n' "$PREVIOUS_BACKUP"
printf 'automatic_rollback=disabled\n'
