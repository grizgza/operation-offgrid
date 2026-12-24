#!/usr/bin/env python3
"""Check the pinned offline Termux repository and each Debian package."""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import tarfile


def digest(data):
    return hashlib.sha256(data).hexdigest()


def safe(root, name):
    p = PurePosixPath(name)
    if p.is_absolute() or not name or any(x in ('', '.', '..') for x in name.split('/')):
        raise ValueError('Unsafe package path')
    path = root
    for part in p.parts:
        path = path / part
        if path.is_symlink():
            raise ValueError('Symlink in package path')
    return path


def members(data):
    if not data.startswith(b'!<arch>\n'):
        raise ValueError('Invalid Debian ar header')
    pos = 8
    result = {}
    while pos < len(data):
        header = data[pos:pos + 60]
        if len(header) != 60 or header[58:] != b'`\n':
            raise ValueError('Invalid Debian ar member')
        name = header[:16].decode().strip().rstrip('/')
        size = int(header[48:58])
        start = pos + 60
        if size < 0 or start + size > len(data) or name in result:
            raise ValueError('Invalid Debian ar size')
        result[name] = data[start:start + size]
        pos = start + size + size % 2
    return result


def verify(root):
    manifest = json.loads((root / 'closure.json').read_text())
    if manifest.get('format') != 'offgrid-termux-closure-v1':
        raise ValueError('Unknown closure format')
    if digest((root / 'InRelease').read_bytes()) != manifest['releaseSha256'] or digest((root / 'Packages.gz').read_bytes()) != manifest['indexSha256']:
        raise ValueError('Signed metadata checksum mismatch')
    seen = set()
    elf_count = 0
    for p in manifest['packages']:
        if p['name'] in seen or p['architecture'] not in ('aarch64', 'all'):
            raise ValueError('Duplicate or wrong architecture package')
        seen.add(p['name'])
        data = safe(root, p['filename']).read_bytes()
        if len(data) != p['bytes'] or digest(data) != p['sha256']:
            raise ValueError('Package checksum mismatch: ' + p['name'])
        ar = members(data)
        control = next((v for k, v in ar.items() if k.startswith('control.tar.')), None)
        payload = next((v for k, v in ar.items() if k.startswith('data.tar.')), None)
        if control is None or payload is None or ar.get('debian-binary') != b'2.0\n':
            raise ValueError('Invalid Debian package structure')
        with tarfile.open(fileobj=io.BytesIO(control)) as tar:
            entry = next(x for x in tar if x.name.lstrip('./') == 'control')
            fields = dict(line.split(': ', 1) for line in tar.extractfile(entry).read().decode().splitlines() if ': ' in line and not line.startswith(' '))
        if (fields['Package'], fields['Version'], fields['Architecture']) != (p['name'], p['version'], p['architecture']):
            raise ValueError('Package control metadata mismatch: ' + p['name'])
        with tarfile.open(fileobj=io.BytesIO(payload), mode='r|*') as tar:
            for entry in tar:
                if not entry.isfile():
                    continue
                prefix = tar.extractfile(entry).read(20)
                if prefix.startswith(b'\x7fELF'):
                    if len(prefix) < 20 or prefix[4] != 2 or int.from_bytes(prefix[18:20], 'little') != 183:
                        raise ValueError('Non-ARM64 ELF in ' + p['name'])
                    elf_count += 1
    if not set(manifest['roots']).issubset(seen):
        raise ValueError('Missing root package')
    return dict(packages=len(seen), arm64ElfFiles=elf_count, totalBytes=manifest['totalBytes'],
                runtimeExecutionVerified=False)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repository', type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(verify(args.repository.resolve(strict=True)), indent=2))
    except (OSError, ValueError, KeyError, StopIteration, tarfile.TarError) as error:
        raise SystemExit('Verification refused: ' + str(error))
