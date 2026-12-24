#!/usr/bin/env bash
# Fresh disposable Termux only. Uses a local, signed repository and never upgrades packages.
set -Eeuo pipefail
umask 077
fail() { echo "Offline Termux setup: $*" >&2; exit 1; }
[[ $# == 2 && ($1 == --check || $1 == --install-fresh) ]] || fail 'Usage: --check|--install-fresh EXTRACTED_BUNDLE'
mode=$1
bundle=$(cd -- "$2" && pwd -P)
[[ $bundle =~ ^[a-zA-Z0-9_./-]+$ ]] || fail 'Use a private path without spaces or shell characters.'
[[ -n ${PREFIX:-} && $(uname -m) == aarch64 && $(dpkg --print-architecture) == aarch64 ]] || fail 'ARM64 Termux is required.'
[[ $(id -u) != 0 ]] || fail 'Run as the regular Termux user.'
[[ ! -e "$HOME/nomad-m2b" && ! -e "$HOME/.nomad_env" && ! -e "$HOME/nomad" ]] || fail 'Existing OFFGRID runtime detected. Use a separate disposable Android profile.'
[[ -f "$PREFIX/share/termux-keyring/termux-autobuilds.gpg" ]] || fail 'Official Termux signing key is unavailable.'
(cd "$bundle" && sha256sum -c bundle.sha256 >/dev/null) || fail 'Bundle checksum verification failed.'
work=$(mktemp -d "${TMPDIR:-$HOME}/offgrid-offline-check.XXXXXX")
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/sources" "$work/lists/partial" "$work/archives/partial"
printf 'deb [signed-by=%s] file:%s/repo stable main\n' "$PREFIX/share/termux-keyring/termux-autobuilds.gpg" "$bundle" > "$work/sources.list"
opts=(-o "Dir::Etc::sourcelist=$work/sources.list" -o "Dir::Etc::sourceparts=$work/sources"
      -o "Dir::State::lists=$work/lists" -o "Dir::Cache::archives=$work/archives" -o 'Dir::Cache::pkgcache=' -o 'Dir::Cache::srcpkgcache='
      -o 'Acquire::Languages=none' -o 'Acquire::Retries=0' -o 'APT::Get::List-Cleanup=0')
export LC_ALL=C
apt-get "${opts[@]}" update > "$work/update.log" 2>&1 || { cat "$work/update.log" >&2; fail 'Signed local index rejected.'; }
# Explicitly pin runtime versions. Existing base tools may remain at their installed version.
args=()
while IFS=$'\t' read -r name version; do
  case "$name" in
    nodejs-lts|python|redis|kiwix-tools|bsdtar)
      installed=$(dpkg-query -W -f='${Status} ${Version}' "$name" 2>/dev/null || true)
      [[ $installed != "install ok installed "* || $installed == "install ok installed $version" ]] || fail "Existing $name differs from the pinned version. No upgrades are permitted."
      args+=("$name=$version") ;;
    *) args+=("$name") ;;
  esac
done < "$bundle/roots.tsv"
apt-get "${opts[@]}" --no-install-recommends --no-upgrade -s install "${args[@]}" > "$work/plan" 2>&1 || { cat "$work/plan" >&2; fail 'Offline dependency resolution failed.'; }
# Reject removals, upgrades, and packages outside the authenticated closure.
awk -F '\t' 'NR==FNR {v[$1]=$2; next}
  /^Remv / {bad=1}
  /^Inst / {
    if ($0 ~ /^Inst [^ ]+ \[/) {bad=1; next}
    n=split($0,fields,/ +/); name=fields[2]; ver=fields[3]; sub(/^\(/,"",ver)
    if (!(name in v) || v[name]!=ver) bad=1
  }
  END {exit bad ? 1 : 0}' "$bundle/packages.tsv" "$work/plan" || fail 'Plan requires an upgrade, removal or unpinned package. No packages were installed.'
if [[ $mode == --check ]]; then
  echo 'Signed local repository and no-upgrade installation plan verified. No packages installed.'
  exit 0
fi
apt-get "${opts[@]}" --no-install-recommends --no-upgrade -y install "${args[@]}"
node -e 'if(process.platform!=="android" || process.arch!=="arm64" || process.versions.node.split(".")[0]!=="24" || process.versions.modules!=="137")process.exit(1)' || fail 'Node runtime ABI verification failed.'
echo 'Offline package installation completed. Verify Kiwix and Redis in an isolated runtime before use.'
