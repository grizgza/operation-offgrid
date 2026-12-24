#!/usr/bin/env python3
"""Verify or explicitly stage the recovery-only llama server in a new isolated runtime."""
import argparse
import hashlib
from pathlib import Path
import re
import tarfile

ARCHIVE_SHA = 'f1657238ee553e07765a82bf1b9a7f70c7c90c825891faa249a4ef17f9cbbbf5'
BINARY_SHA = '8237d3f5a6f2a149b6f4202adcd16cc45c3503b8eed723111646d502c893330c'
MEMBERS = {'llama-server', 'build-info.txt', 'licenses/llama.cpp/LICENSE',
           'licenses/kleidiai/LICENSES/Apache-2.0.txt', 'licenses/kleidiai/LICENSES/BSD-3-Clause.txt'}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify(archive):
    if digest(archive.read_bytes()) != ARCHIVE_SHA:
        raise ValueError('Recovery archive checksum mismatch')
    with tarfile.open(archive, 'r:gz') as tar:
        entries = tar.getmembers()
        if len(entries) != len(MEMBERS) or {m.name for m in entries} != MEMBERS or any(not m.isfile() or m.size > 64 * 1024**2 for m in entries):
            raise ValueError('Unexpected archive members')
        files = {m.name: tar.extractfile(m).read() for m in entries}
    if digest(files['llama-server']) != BINARY_SHA:
        raise ValueError('Recovery binary checksum mismatch')
    return files


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive', type=Path)
    p.add_argument('--install-isolated', type=Path)
    args = p.parse_args()
    files = verify(args.archive)
    if args.install_isolated:
        root = args.install_isolated
        if not root.is_absolute() or root.resolve() != root or root.parent != Path.home().resolve() or not re.fullmatch(r'offgrid-recovery-[A-Za-z0-9-]+', root.name):
            raise ValueError('Use a new, direct, private offgrid-recovery-* runtime')
        marker = root / '.offgrid-recovery-isolated'
        if marker.is_symlink() or not marker.is_file() or marker.read_text().strip() != 'OFFGRID-RECOVERY-ISOLATED':
            raise ValueError('Isolated runtime marker is required')
        bindir = root / 'bin'
        licenses = root / 'recovery-ai-licenses'
        if bindir.is_symlink() or (bindir.exists() and not bindir.is_dir()) or (bindir / 'llama-server').exists() or licenses.exists() or licenses.is_symlink():
            raise ValueError('Refusing existing or linked output paths')
        bindir.mkdir(mode=0o700, exist_ok=True)
        licenses.mkdir(mode=0o700)
        for name, data in files.items():
            if name == 'llama-server':
                out = bindir / name
            else:
                out = licenses / name
                out.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with out.open('xb') as f:
                f.write(data)
            out.chmod(0o700 if name == 'llama-server' else 0o600)
        print('Recovery candidate staged in isolated runtime. No service was started.')
    else:
        print('Recovery archive and binary hashes verified. No files were installed.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, tarfile.TarError) as error:
        raise SystemExit('Recovery AI refused: ' + str(error))
