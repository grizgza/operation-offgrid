#!/usr/bin/env bash
# Install the pinned beta into a new, explicitly marked disposable OFFGRID runtime.
# This never starts Kolibri, restores a database, or changes content assignments.
set -Eeuo pipefail
umask 077
fail() { echo "Recovery Kolibri: $*" >&2; exit 1; }
[[ $# == 3 && ($1 == --check || $1 == --install-isolated) ]] || fail 'Usage: --check|--install-isolated WHEEL NEW_RUNTIME'
mode=$1; wheel=$2; root=$3
[[ $(uname -m) == aarch64 && -n ${PREFIX:-} ]] || fail 'ARM64 Termux is required.'
[[ $root =~ ^$HOME/offgrid-recovery-[A-Za-z0-9-]+$ && -d $root && ! -L $root ]] || fail 'Use a new direct offgrid-recovery-* runtime.'
[[ -f $root/.offgrid-recovery-isolated && ! -L $root/.offgrid-recovery-isolated && $(cat "$root/.offgrid-recovery-isolated") == OFFGRID-RECOVERY-ISOLATED ]] || fail 'Isolated marker required.'
[[ -f $root/current/release.json ]] || fail 'Missing isolated release metadata.'
python - "$root/current/release.json" <<'PY' || fail 'Unexpected application revision.'
import json,sys
assert json.load(open(sys.argv[1]))['gitRevision']=='a35452f499538117374483e21d0d40764a9324a6'
PY
assets="$root/current/build/resources/native/kolibri"
[[ $(sha256sum "$wheel" | cut -d' ' -f1) == d11b0839a882be02c69529d774493d190d1f406e821c3357ca6ca9bb2792bb9c ]] || fail 'Wheel checksum mismatch.'
[[ $(sha256sum "$assets/offgrid_theme-0.1.0-py3-none-any.whl" | cut -d' ' -f1) == d49cfd5ee05b7617c484e39a95763f769b5b6edfb1b0f8cf808b2de014df0b71 ]] || fail 'Theme checksum mismatch.'
[[ $(sha256sum "$assets/patch_remote_content_urls.py" | cut -d' ' -f1) == 9f3f1f9a4fc0f7216e259e5c09a033f5e3c4cf3093997f25ad81053910ce7bd1 ]] || fail 'Patch checksum mismatch.'
[[ $(sha256sum "$assets/offgrid_remote_content_urls.py" | cut -d' ' -f1) == 5e99788aafc19c142f9a6b8606320082719e43bfde405ac809893acee56959e5 ]] || fail 'Patch helper checksum mismatch.'
if [[ $mode == --check ]]; then echo 'Kolibri artifacts verified. No installation performed.'; exit 0; fi
base="$root/kolibri"
[[ ! -e $base && ! -L $base ]] || fail 'Existing Kolibri state is protected.'
mkdir -m 700 "$base"
name="venv-$(python -c 'import uuid; print(uuid.uuid4())')"
venv="$base/$name"
python -m venv --system-site-packages "$venv"
"$venv/bin/python" -m pip --isolated install --disable-pip-version-check --no-index --no-deps --no-compile "$wheel"
"$venv/bin/python" "$assets/patch_remote_content_urls.py" "$venv"
"$venv/bin/python" -m pip --isolated install --disable-pip-version-check --no-index --no-deps --no-compile "$assets/offgrid_theme-0.1.0-py3-none-any.whl"
"$venv/bin/python" -c 'import importlib.metadata as m; assert m.version("kolibri")=="0.20.0b1"; import kolibri'
python - "$base/service.json" "$name" <<'PY'
import json,os,sys
fd=os.open(sys.argv[1],os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'w') as f:
 json.dump(dict(environment=sys.argv[2],enabled=False,locationId=None,contentInitialized=False),f)
PY
echo 'Isolated Kolibri installed inactive. No content or database was restored.'
