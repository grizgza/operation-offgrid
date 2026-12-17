#!/usr/bin/env bash
set -Eeuo pipefail

# Reproducible Android arm64 CPU candidate build. Run from a clean llama.cpp
# checkout pinned to v1.2.0 (7b923e60af99239b876f33c192b736623ab573cf).
# This deliberately builds a portable NDK binary with runtime CPU dispatch;
# do not set a global -march to the build host's or a single handset's ISA.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LLAMA_SRC="${LLAMA_CPP_SRC:-}"
BUILD_DIR="${LLAMA_BUILD_DIR:-$ROOT/.build/llama-v1.2.0-android-arm64}"
INSTALL_DIR="${LLAMA_INSTALL_DIR:-$ROOT/.artifacts/llama-v1.2.0-android-arm64}"
NDK="${ANDROID_NDK_HOME:-${ANDROID_NDK:-}}"
JOBS="${LLAMA_BUILD_JOBS:-6}"
PINNED_COMMIT=7b923e60af99239b876f33c192b736623ab573cf

if [[ -z "$LLAMA_SRC" || ! -d "$LLAMA_SRC/.git" ]]; then
  echo "Set LLAMA_CPP_SRC to the llama.cpp checkout at v1.2.0." >&2
  exit 2
fi
if [[ -z "$NDK" || ! -f "$NDK/build/cmake/android.toolchain.cmake" ]]; then
  echo "Set ANDROID_NDK_HOME to an installed Android NDK." >&2
  exit 2
fi
if [[ "$(git -C "$LLAMA_SRC" rev-parse HEAD)" != "$PINNED_COMMIT" ]]; then
  echo "llama.cpp checkout is not the pinned v1.2.0 commit ($PINNED_COMMIT)." >&2
  exit 2
fi

cmake -S "$LLAMA_SRC" -B "$BUILD_DIR" -G Ninja \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" \
  -DCMAKE_INSTALL_PREFIX="$INSTALL_DIR" \
  -DANDROID_ABI=arm64-v8a \
  -DANDROID_PLATFORM=android-28 \
  -DBUILD_SHARED_LIBS=OFF \
  -DGGML_CPU_KLEIDIAI=ON \
  -DGGML_NATIVE=OFF \
  -DGGML_OPENMP=OFF \
  -DGGML_LLAMAFILE=OFF \
  -DLLAMA_OPENSSL=OFF \
  -DLLAMA_CURL=OFF \
  -DLLAMA_BUILD_SERVER=ON \
  -DLLAMA_BUILD_TOOLS=ON \
  -DLLAMA_BUILD_EXAMPLES=ON \
  -DLLAMA_BUILD_TESTS=OFF \
  -DLLAMA_BUILD_UI=OFF \
  -DLLAMA_USE_PREBUILT_UI=OFF

cmake --build "$BUILD_DIR" --config Release --parallel "$JOBS" \
  --target llama-server llama-cli llama-bench

mkdir -p "$INSTALL_DIR/bin" "$INSTALL_DIR/share"
install -m 755 "$BUILD_DIR/bin/llama-server" "$INSTALL_DIR/bin/llama-server"
install -m 755 "$BUILD_DIR/bin/llama-cli" "$INSTALL_DIR/bin/llama-cli"
install -m 755 "$BUILD_DIR/bin/llama-bench" "$INSTALL_DIR/bin/llama-bench"
"$NDK/toolchains/llvm/prebuilt/darwin-x86_64/bin/llvm-strip" --strip-unneeded \
  "$INSTALL_DIR/bin/llama-server" "$INSTALL_DIR/bin/llama-cli" "$INSTALL_DIR/bin/llama-bench"
{
  printf 'llama_cpp_commit=%s\n' "$PINNED_COMMIT"
  printf 'android_abi=arm64-v8a\nandroid_api=28\n'
  printf 'KLEIDIAI=enabled\nopenmp=disabled\nshared_libs=disabled\n'
  printf 'cmake=%s\nninja=%s\n' "$(cmake --version | head -n1)" "$(ninja --version)"
  printf 'ndk_revision=%s\n' "$(sed -n 's/^Pkg.Revision = //p' "$NDK/source.properties")"
} > "$INSTALL_DIR/share/build-info.txt"
mkdir -p "$INSTALL_DIR/share/licenses/llama.cpp" "$INSTALL_DIR/share/licenses/kleidiai/LICENSES"
install -m 644 "$LLAMA_SRC/LICENSE" "$INSTALL_DIR/share/licenses/llama.cpp/LICENSE"
install -m 644 "$BUILD_DIR/_deps/kleidiai-src/LICENSES/Apache-2.0.txt" "$INSTALL_DIR/share/licenses/kleidiai/LICENSES/Apache-2.0.txt"
install -m 644 "$BUILD_DIR/_deps/kleidiai-src/LICENSES/BSD-3-Clause.txt" "$INSTALL_DIR/share/licenses/kleidiai/LICENSES/BSD-3-Clause.txt"
sha256sum "$INSTALL_DIR/bin/llama-server" "$INSTALL_DIR/bin/llama-cli" "$INSTALL_DIR/bin/llama-bench"
cat "$INSTALL_DIR/share/build-info.txt"
