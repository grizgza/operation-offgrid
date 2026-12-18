#!/usr/bin/env bash
set -euo pipefail
repo=$(cd -- "$(dirname -- "$0")/.." && pwd)
source "$repo/install/prebuilt_install_lib.sh"
passed=0
check() { if "$@"; then ((passed+=1)); else printf 'FAIL: %s\n' "$*" >&2; exit 1; fi; }
equal() { [[ $1 == "$2" ]]; }
printf 'PASS private install has a distinct runtime HOME\n'
check equal "$(offgrid_runtime_home isolated /termux/home /termux/home/offgrid-test)" /termux/home/offgrid-test/private-home
printf 'PASS shared install uses Termux HOME only when chosen\n'
check equal "$(offgrid_runtime_home shared /termux/home /termux/home/offgrid-test)" /termux/home
printf 'PASS invalid storage mode fails closed\n'
if offgrid_runtime_home automatic /termux/home /termux/home/offgrid-test >/dev/null; then exit 1; fi
printf 'PASS runtime target must remain inside Termux HOME\n'
check offgrid_safe_runtime_target /termux/home /termux/home/offgrid-test
if offgrid_safe_runtime_target /termux/home /tmp/offgrid-test; then exit 1; fi
printf 'PASS production and source checkout paths are protected\n'
for target in /termux/home/nomad-m2b /termux/home/nomad /termux/home/nomad-src /termux/home/nomad-src-feature; do
  if offgrid_safe_runtime_target /termux/home "$target"; then printf 'FAIL: accepted protected target %s\n' "$target" >&2; exit 1; fi
done
printf 'PASS shared storage requires explicit consent\n'
check offgrid_storage_mode_authorized isolated false
check offgrid_storage_mode_authorized shared true
if offgrid_storage_mode_authorized shared false; then exit 1; fi
printf 'PASS accepted port boundaries and rejected invalid values\n'
check offgrid_valid_port 1024
check offgrid_valid_port 65535
if offgrid_valid_port 1023 || offgrid_valid_port 65536 || offgrid_valid_port abc; then exit 1; fi
printf 'PASS setup flow never invokes a full Termux upgrade\n'
if rg -n 'full-upgrade|apt upgrade|npm (install|ci)' "$repo/install/install_offgrid_termux.sh"; then exit 1; fi
printf 'Focused installer checks passed.\n'
