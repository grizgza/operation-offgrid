#!/usr/bin/env bash
# Fixed-purpose Termux helper. The caller holds an exclusive flock for install.
set -euo pipefail
umask 077
action=${1:?}
prefix=${2:?}
work=${3-}
bin=$prefix/bin
apt=$bin/apt-get
cache=$bin/apt-cache
dpkg=$bin/dpkg
phase() { printf 'phase=%s\n' "$1"; }
fail() { printf 'error=%s\n' "$1" >&2; exit "${2:-1}"; }
# A tiny locally generated 7z archive containing only offgrid-probe.
probe_archive='N3q8ryccAAMFvdp+CwAAAAAAAAByAAAAAAAAABCAyOMAPEH7////4AAAAAEEBgABCQsABwsBAAEjAwEBBV0AAIAADAEACAoBgxbcjAAABQERHQBvAGYAZgBnAHIAaQBkAC0AcAByAG8AYgBlAAAAFAoBACDsmz9Tmt0BEgoBACDsmz9Tmt0BEwoBAHDomz9Tmt0BFQYBACCApIEAAA=='
functional() {
  [[ -x $bin/bsdtar ]] &&
    "$bin/bsdtar" --version 2>/dev/null | grep -q 'libarchive' &&
    printf '%s' "$probe_archive" | base64 -d | "$bin/bsdtar" -tf - 2>/dev/null | grep -Fxq offgrid-probe
}
case "$action" in
  probe)
    if functional; then echo ready; else echo missing; fi
    exit 0 ;;
  install) ;;
  *) fail unsupported 2 ;;
esac
functional && { phase verifying; exit 0; }
for tool in "$apt" "$cache" "$dpkg" "$bin/dpkg-query"; do
  [[ -x $tool ]] || fail unsupported 2
done
[[ -d $work ]] || fail unsupported 2
log=$(mktemp "$work/plan-XXXXXX")
trap 'rm -f -- "$log"' EXIT
"$dpkg" --audit >"$log" 2>&1 || fail package-state 3
[[ ! -s $log ]] || fail package-state 3
if "$bin/dpkg-query" -W -f='${Status}' bsdtar 2>/dev/null | grep -q '^install ok installed$'; then
  fail broken-extractor 4
fi
opts=(-o DPkg::Lock::Timeout=0 -o Acquire::Retries=1 -o Acquire::http::Timeout=30
  -o Acquire::https::Timeout=30 -o Acquire::AllowInsecureRepositories=false
  -o Acquire::AllowDowngradeToInsecureRepositories=false -o APT::Get::AllowUnauthenticated=false
  --no-install-recommends --no-remove --no-upgrade)
phase planning
candidate=$("$cache" policy bsdtar 2>/dev/null | awk '/Candidate:/ {print $2; exit}')
if [[ -z $candidate || $candidate == '(none)' ]]; then
  phase refreshing
  "$apt" "${opts[@]}" update </dev/null >"$log" 2>&1 || fail repository 5
  candidate=$("$cache" policy bsdtar 2>/dev/null | awk '/Candidate:/ {print $2; exit}')
fi
[[ -n $candidate && $candidate != '(none)' ]] || fail repository 5
"$cache" depends --recurse --important bsdtar >"$log" 2>&1 || fail repository 5
allowed=" bsdtar "
while IFS= read -r line; do
  if [[ $line =~ ^[a-z0-9][a-z0-9+.-]*$ ]]; then allowed+="$line "; fi
done <"$log"
validate_plan() {
  local line action pkg rest
  if grep -Eq '^(Remv|Purg) ' "$log"; then fail unsafe-plan 6; fi
  while IFS= read -r line; do
    read -r action pkg rest <<<"$line"
    pkg=${pkg%%:*}
    [[ $pkg =~ ^[a-z0-9][a-z0-9+.-]*$ && $allowed == *" $pkg "* ]] || fail unsafe-plan 6
    # Installed packages have an [old-version] field. Reject upgrades too.
    [[ ${rest:0:1} == '(' ]] || fail unsafe-plan 6
  done < <(grep '^Inst ' "$log" || true)
}
plan() {
  "$apt" "${opts[@]}" -s install bsdtar >"$log" 2>&1 || fail repository 5
  validate_plan
}
plan
grep -Eq '^Inst bsdtar(:[^ ]+)? ' "$log" || fail unsafe-plan 6
before=$(grep '^Inst ' "$log")
phase downloading
"$apt" "${opts[@]}" -y --download-only install bsdtar </dev/null >"$log" 2>&1 || fail download 7
plan
[[ $(grep '^Inst ' "$log") == "$before" ]] || fail changed-plan 8
phase installing
"$apt" "${opts[@]}" -y --no-download -o Dpkg::Use-Pty=0 -o Dpkg::Options::=--force-confold install bsdtar </dev/null >"$log" 2>&1 || fail install 9
phase verifying
"$dpkg" --audit >"$log" 2>&1 || fail package-state 3
[[ ! -s $log ]] || fail package-state 3
functional || fail broken-extractor 4
