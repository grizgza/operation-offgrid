#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/existing"
printf preserve > "$tmp/existing/sentinel"
if bash "$root/scripts/package-production.sh" "$tmp/existing" >/dev/null 2>&1; then
  echo 'expected overwrite protection' >&2; exit 1
fi
[[ "$(cat "$tmp/existing/sentinel")" == preserve ]]
if bash "$root/scripts/package-production.sh" "$tmp/new-package" >/dev/null 2>&1; then
  echo 'expected Node 24 requirement to reject this host' >&2; exit 1
fi
[[ ! -e "$tmp/new-package" ]]
echo 'production package safeguards: PASS (overwrite refusal, preflight failure leaves no output)'
