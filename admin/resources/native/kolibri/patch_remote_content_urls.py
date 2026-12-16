#!/usr/bin/env python3
"""Apply the version-pinned OFFGRID remote-content URL compatibility patch."""

from __future__ import annotations

import hashlib
import os
import re
import shutil
import stat
import sys
import tempfile
from pathlib import Path


SUPPORTED_VERSIONS = {"0.19.5", "0.20.0b1"}
EXPECTED_METHOD_SHA256 = "920b38087920a3ac5553f39a391062cbfab5f913fff82d5bfe3a87d1c684e083"
PATCH_MARKER = "canonical_remote_content_url(\n"


def _method_digest(source: str) -> str:
    match = re.search(
        r"    def get_streaming_static_file\(self, url, remote_baseurl\):.*?(?=\n    def |\n\Z)",
        source,
        re.DOTALL,
    )
    if not match:
        raise ValueError("Kolibri remote streaming method was not found")
    return hashlib.sha256(match.group().encode()).hexdigest()


def patch_source(source: str) -> str:
    if PATCH_MARKER in source:
        return source
    anchor = "from kolibri.core.discovery.utils.network.client import NetworkClient\n"
    if source.count(anchor) != 1:
        raise ValueError("Kolibri import layout did not match the pinned source")
    source = source.replace(
        anchor,
        anchor
        + "from kolibri.core.content.utils.paths import get_content_storage_remote_url\n"
        + "from kolibri.utils import conf\n"
        + "from kolibri.utils.offgrid_remote_content_urls import canonical_remote_content_url\n",
        1,
    )
    old = "urljoin(remote_baseurl, url.lstrip(\"/\")),"
    if source.count(old) != 1:
        raise ValueError("Kolibri remote URL expression did not match the pinned source")
    return source.replace(
        old,
        "canonical_remote_content_url(\n"
        "                url,\n"
        "                remote_baseurl,\n"
        "                conf.OPTIONS[\"Deployment\"][\"URL_PATH_PREFIX\"],\n"
        "                get_content_storage_remote_url,\n"
        "            ),",
        1,
    )


def _atomic_write(path: Path, data: bytes) -> None:
    mode = stat.S_IMODE(path.stat().st_mode) if path.exists() else 0o644
    fd, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        os.chmod(temporary, mode)
        os.replace(temporary, path)
    finally:
        try:
            os.unlink(temporary)
        except FileNotFoundError:
            pass


def clone_environment(source: Path, target: Path, helper_source: Path) -> str:
    """Clone a reviewed same-version venv and patch only the clone."""
    source = source.resolve()
    target = target.absolute()
    metadata_files = list(source.glob("lib/python*/site-packages/kolibri-*.dist-info/METADATA"))
    if len(metadata_files) != 1:
        raise ValueError("Expected exactly one Kolibri distribution in the source environment")
    version_match = re.search(r"^Version:\s*(\S+)\s*$", metadata_files[0].read_text(), re.MULTILINE)
    version = version_match.group(1) if version_match else None
    if version not in SUPPORTED_VERSIONS:
        raise ValueError(f"Kolibri version {version!r} is not approved for cloning")
    if target.exists() or target.is_symlink():
        raise ValueError("Refusing to overwrite an existing target runtime")
    if not (source / "bin/python").exists() or not (source / "bin/kolibri").is_file():
        raise ValueError("Source runtime is missing its Python or Kolibri launcher")

    shutil.copytree(source, target, symlinks=True)
    rewritten = 0
    for script in (target / "bin").iterdir():
        if script.is_symlink() or not script.is_file():
            continue
        data = script.read_bytes()
        first, separator, rest = data.partition(b"\n")
        old_shebang = ("#!" + str(source / "bin/python")).encode()
        if first.startswith(b"#!") and str(source).encode() in first:
            if old_shebang not in first:
                raise ValueError(f"Unrecognized virtualenv launcher in {script.name}")
            _atomic_write(script, (first.replace(old_shebang, ("#!" + str(target / "bin/python")).encode(), 1)
                                   + separator + rest))
            rewritten += 1
    launcher = target / "bin/kolibri"
    if not launcher.read_bytes().splitlines()[0].startswith(("#!" + str(target / "bin/python")).encode()):
        raise ValueError("Kolibri launcher could not be relocated safely")

    result = apply(target, helper_source)
    return f"Cloned Kolibri {version} runtime; rewrote {rewritten} launchers; {result}"


def apply(environment: Path, helper_source: Path) -> str:
    metadata_files = list(environment.glob("lib/python*/site-packages/kolibri-*.dist-info/METADATA"))
    if len(metadata_files) != 1:
        raise ValueError("Expected exactly one installed Kolibri distribution")
    version_match = re.search(r"^Version:\s*(\S+)\s*$", metadata_files[0].read_text(), re.MULTILINE)
    version = version_match.group(1) if version_match else None
    if version not in SUPPORTED_VERSIONS:
        raise ValueError(f"Kolibri version {version!r} is not approved for this patch")

    package = metadata_files[0].parent.parent / "kolibri"
    module = package / "utils" / "kolibri_whitenoise.py"
    helper = package / "utils" / "offgrid_remote_content_urls.py"
    source = module.read_text()
    if PATCH_MARKER in source:
        if not helper.is_file() or helper.read_bytes() != helper_source.read_bytes():
            raise ValueError("Installed OFFGRID patch helper is missing or differs")
        return f"Kolibri {version}: remote URL patch already applied"
    if _method_digest(source) != EXPECTED_METHOD_SHA256:
        raise ValueError("Kolibri remote streaming source differs from the reviewed versions")
    if helper.exists() and helper.read_bytes() != helper_source.read_bytes():
        raise ValueError("Refusing to overwrite a different Kolibri patch helper")

    patched = patch_source(source)
    backup = module.with_name("kolibri_whitenoise.py.offgrid-original")
    if backup.exists() and backup.read_bytes() != module.read_bytes():
        raise ValueError("Refusing to overwrite a different original-source backup")
    if not backup.exists():
        shutil.copy2(module, backup)
    _atomic_write(helper, helper_source.read_bytes())
    _atomic_write(module, patched.encode())
    return f"Kolibri {version}: remote URL patch applied"


if __name__ == "__main__":
    if len(sys.argv) not in (2, 4) or (len(sys.argv) == 4 and sys.argv[2] != "--clone-from"):
        raise SystemExit("Usage: patch_remote_content_urls.py KOLIBRI_VENV [--clone-from SOURCE_VENV]")
    resource = Path(__file__).resolve().parent / "offgrid_remote_content_urls.py"
    try:
        if len(sys.argv) == 4:
            print(clone_environment(Path(sys.argv[3]), Path(sys.argv[1]), resource))
        else:
            print(apply(Path(sys.argv[1]).resolve(), resource))
    except Exception as error:
        raise SystemExit(f"Kolibri compatibility patch refused: {error}") from error
