#!/usr/bin/env python3
"""Package an already verified Termux repository without duplicating its packages."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import runpy
import tarfile

ROOT = Path(__file__).resolve().parents[1]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('repository', type=Path)
    p.add_argument('output', type=Path)
    args = p.parse_args()
    repo = args.repository.resolve(strict=True)
    runpy.run_path(str(ROOT / 'scripts/verify-offgrid-termux-closure.py'))['verify'](repo)
    manifest = json.loads((repo / 'closure.json').read_text())
    files = {
        'repo/dists/stable/InRelease': (repo / 'InRelease').read_bytes(),
        'repo/dists/stable/main/binary-aarch64/Packages.gz': (repo / 'Packages.gz').read_bytes(),
        'closure.json': (repo / 'closure.json').read_bytes(),
        'install.sh': (ROOT / 'install/install_offgrid_termux_offline.sh').read_bytes(),
        'roots.tsv': ''.join(f"{name}\t{next(p['version'] for p in manifest['packages'] if p['name'] == name)}\n" for name in manifest['roots']).encode(),
        'packages.tsv': ''.join(f"{p['name']}\t{p['version']}\n" for p in manifest['packages']).encode(),
    }
    for p in manifest['packages']:
        files['repo/' + p['filename']] = repo / p['filename']
    def digest(value):
        h = hashlib.sha256()
        if isinstance(value, bytes):
            h.update(value)
        else:
            with value.open('rb') as f:
                for block in iter(lambda: f.read(1024 * 1024), b''):
                    h.update(block)
        return h.hexdigest()
    files['bundle.sha256'] = ''.join(f'{digest(value)}  {name}\n' for name, value in sorted(files.items())).encode()
    with args.output.open('xb') as out, tarfile.open(fileobj=out, mode='w') as tar:
        for name, value in sorted(files.items()):
            data = value if isinstance(value, bytes) else None
            info = tarfile.TarInfo(name)
            info.mode = 0o700 if name == 'install.sh' else 0o600
            info.size = len(data) if data is not None else value.stat().st_size
            with io.BytesIO(data) if data is not None else value.open('rb') as source:
                tar.addfile(info, source)
    print(digest(args.output), args.output)


if __name__ == '__main__':
    main()
