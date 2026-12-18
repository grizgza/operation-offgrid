#!/usr/bin/env bash

offgrid_runtime_home() {
  local mode=$1 termux_home=$2 runtime_root=$3
  case "$mode" in
    isolated) printf '%s/private-home\n' "$runtime_root" ;;
    shared) printf '%s\n' "$termux_home" ;;
    *) return 2 ;;
  esac
}

offgrid_safe_runtime_target() {
  local termux_home=$1 target=$2
  [[ $target == "$termux_home"/* ]] || return 1
  case "$target" in
    "$termux_home/nomad-m2b"|"$termux_home/nomad"|"$termux_home/nomad-src"|"$termux_home"/nomad-src-* ) return 1 ;;
  esac
  return 0
}

offgrid_valid_port() {
  [[ $1 =~ ^[0-9]{1,5}$ ]] && (( $1 >= 1024 && $1 <= 65535 ))
}

offgrid_storage_mode_authorized() {
  [[ $1 == isolated ]] || [[ $1 == shared && $2 == true ]]
}
