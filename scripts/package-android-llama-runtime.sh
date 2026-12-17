#!/usr/bin/env bash
set -Eeuo pipefail

INSTALL_DIR="${1:-${LLAMA_INSTALL_DIR:-}}"
OUT="${2:-}"
EXPECTED_SHA=f7895ad85ae9c0f3454b726a7a7db00bb79afea0c49f417443199ccef4e4067d
PINNED_COMMIT=7b923e60af99239b876f33c192b736623ab573cf
[[ -n "$INSTALL_DIR" && -s "$INSTALL_DIR/bin/llama-server" ]] || { echo 'Usage: package-android-llama-runtime.sh INSTALL_DIR [OUTPUT_ARCHIVE]' >&2; exit 2; }
[[ -n "$OUT" ]] || OUT="$INSTALL_DIR/llama-server-v1.2.0-android-arm64.tar.gz"
[[ "$(sha256sum "$INSTALL_DIR/bin/llama-server" | cut -d' ' -f1)" == "$EXPECTED_SHA" ]] || { echo 'candidate llama-server checksum mismatch' >&2; exit 1; }
grep -qx "llama_cpp_commit=$PINNED_COMMIT" "$INSTALL_DIR/share/build-info.txt" || { echo 'candidate source revision metadata mismatch' >&2; exit 1; }
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
install -m 700 "$INSTALL_DIR/bin/llama-server" "$STAGE/llama-server"
install -m 644 "$INSTALL_DIR/share/build-info.txt" "$STAGE/build-info.txt"
mkdir -p "$STAGE/licenses/llama.cpp" "$STAGE/licenses/kleidiai/LICENSES"
install -m 644 "$INSTALL_DIR/share/licenses/llama.cpp/LICENSE" "$STAGE/licenses/llama.cpp/LICENSE"
install -m 644 "$INSTALL_DIR/share/licenses/kleidiai/LICENSES/Apache-2.0.txt" "$STAGE/licenses/kleidiai/LICENSES/Apache-2.0.txt"
install -m 644 "$INSTALL_DIR/share/licenses/kleidiai/LICENSES/BSD-3-Clause.txt" "$STAGE/licenses/kleidiai/LICENSES/BSD-3-Clause.txt"
mkdir -p "$(dirname "$OUT")"
COPYFILE_DISABLE=1 tar -czf "$OUT" -C "$STAGE" llama-server build-info.txt licenses/llama.cpp/LICENSE licenses/kleidiai/LICENSES/Apache-2.0.txt licenses/kleidiai/LICENSES/BSD-3-Clause.txt
sha256sum "$OUT"
