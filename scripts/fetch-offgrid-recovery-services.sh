#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ $# == 1 && $1 == /* ]] || { echo 'Usage: fetch-offgrid-recovery-services.sh NEW_ABSOLUTE_DIRECTORY' >&2; exit 2; }
mkdir -- "$1"
download() {
  local url=$1 name=$2 expected=$3 actual
  curl -fsSL --retry 2 "$url" -o "$DEST/$name"
  actual=$(shasum -a 256 "$DEST/$name" | awk '{print $1}')
  [[ $actual == "$expected" ]] || { echo "Checksum mismatch: $name; partial output retained" >&2; exit 1; }
}
DEST=$1
download 'https://github.com/gchq/CyberChef/releases/download/v11.7.0/CyberChef_2380912b8dc8bff57db7bee5826f03ce1ea9cbba.zip' CyberChef-11.7.0.zip 8860c4eea8b35e6a1d2ab1ad34a207494787fdce4141f7b60b8b3837fb3a7acd
download 'https://cdn.emulatorjs.org/releases/4.2.3.7z' EmulatorJS-4.2.3.7z 07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b
download 'https://github.com/learningequality/kolibri/releases/download/v0.20.0-beta1/kolibri-0.20.0b1-py3-none-any.whl' kolibri-0.20.0b1-py3-none-any.whl d11b0839a882be02c69529d774493d190d1f406e821c3357ca6ca9bb2792bb9c
echo 'Public service archives verified.'
