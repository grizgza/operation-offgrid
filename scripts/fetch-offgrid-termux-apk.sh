#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $# == 1 && $1 == /* ]] || { echo 'Usage: fetch-offgrid-termux-apk.sh NEW_ABSOLUTE_DIRECTORY' >&2; exit 1; }
mkdir -- "$1"
base='https://github.com/termux/termux-app/releases/download/v0.118.3'
curl -fL --retry 2 "$base/termux-app_v0.118.3%2Bgithub-debug_arm64-v8a.apk" -o "$1/Termux.apk"
curl -fL --retry 2 "$base/termux-app_v0.118.3%2Bgithub-debug_sha256sums" -o "$1/official-sha256sums"
actual=$(shasum -a 256 "$1/Termux.apk" | awk '{print $1}')
[[ $actual == 72fdb596045116bf5ba1b5bdf5b26fddb9acc0bd074ad9f2da9eb0ae85e83a4e ]] || {
  echo 'APK checksum mismatch. Retained files require review.' >&2; exit 1;
}
echo 'Official release APK matches the pinned SHA-256.'
