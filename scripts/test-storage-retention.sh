#!/usr/bin/env bash
set -euo pipefail
script="$(cd "$(dirname "$0")" && pwd)/storage-retention.sh"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/home/nomad-m2b/data" "$tmp/home/nomad-src-fixture" "$tmp/home/.npm"
printf keep > "$tmp/home/nomad-m2b/data/user.db"
printf fixture > "$tmp/home/nomad-src-fixture/file"
ln -s "$tmp/home/nomad-src-fixture" "$tmp/home/nomad-src-link"
out=$(HOME="$tmp/home" NOMAD_HOME="$tmp/home/nomad-m2b" bash "$script" --dry-run)
grep -q 'CANDIDATE' <<<"$out"
grep -q 'PROTECTED symlink' <<<"$out"
[[ "$(cat "$tmp/home/nomad-m2b/data/user.db")" == keep ]]
if HOME="$tmp/home" NOMAD_HOME="$tmp/home/nomad-m2b" bash "$script" --delete >/dev/null 2>&1; then exit 1; else [[ $? == 3 ]]; fi
[[ -e "$tmp/home/nomad-src-fixture/file" ]]
echo 'storage retention fixtures: PASS (dry-run, symlink rejection, destructive refusal, content preserved)'
