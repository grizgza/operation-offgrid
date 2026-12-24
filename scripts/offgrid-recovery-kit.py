#!/usr/bin/env python3
"""Verify or stage a pinned offline recovery kit. Never overwrites or deletes files."""
import argparse
import hashlib
import json
import os
import plistlib
import subprocess
from pathlib import Path, PurePosixPath
import shutil
import sys


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def safe_file(root, name):
    p = PurePosixPath(name)
    if not name or p.is_absolute() or '\\' in name or any(x in ('', '.', '..') for x in name.split('/')):
        raise ValueError('unsafe artifact path')
    current = root
    for part in p.parts:
        current = current / part
        if current.is_symlink():
            raise ValueError('symbolic links are not accepted')
    return current


def check(root, manifest, profile):
    if manifest.get('format') != 'offgrid-recovery-kit-v1' or profile not in ('core', 'full', 'exercise'):
        raise ValueError('invalid manifest or profile')
    results, seen = [], set()
    for entry in manifest['artifacts']:
        name = entry['path']
        if name in seen:
            raise ValueError('duplicate artifact path')
        seen.add(name)
        path = safe_file(root, name)
        required = profile in entry['requiredFor']
        expected = entry.get('sha256')
        if not path.is_file():
            status = 'missing'
        elif not expected or len(expected) != 64 or any(c not in '0123456789abcdef' for c in expected):
            status = 'unpinned'
        elif entry.get('bytes') is not None and path.stat().st_size != entry['bytes']:
            status = 'size-mismatch'
        elif digest(path) != expected:
            status = 'checksum-mismatch'
        else:
            status = 'verified'
        results.append({'path': name, 'required': required, 'status': status})
    return results



def require_encrypted_vault(destination):
    """Sensitive archives may only be staged into the owner's verified mounted vault."""
    vault = Path('/Volumes/OFFGRID Archive')
    disk = Path('/Volumes/5TB HDD')
    image = disk / 'Operation OFFGRID/Offgrid-Archive-Vault.sparsebundle'
    if not image.exists() or not destination.resolve().is_relative_to(vault) or destination.resolve() == vault:
        raise ValueError('sensitive staging requires the mounted encrypted OFFGRID vault')
    def plist(*args):
        return plistlib.loads(subprocess.check_output(args))
    for path, filesystem in [(disk, 'hfs'), (vault, 'apfs')]:
        info = plist('diskutil', 'info', '-plist', str(path))
        if info.get('MountPoint') != str(path) or info.get('FilesystemType', '').lower() != filesystem or not info.get('Writable'):
            raise ValueError('expected writable filesystem is not mounted')
    if not plist('hdiutil', 'isencrypted', '-plist', str(image)).get('encrypted'):
        raise ValueError('vault image encryption could not be verified')
    images = plist('hdiutil', 'info', '-plist').get('images', [])
    if not any(Path(i.get('image-path', '')).resolve() == image.resolve() and
               any(e.get('mount-point') == str(vault) for e in i.get('system-entities', [])) for i in images):
        raise ValueError('mounted vault does not match the approved sparsebundle')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['verify', 'stage'])
    parser.add_argument('--root', required=True, type=Path)
    parser.add_argument('--manifest', required=True, type=Path)
    parser.add_argument('--profile', choices=['core', 'full', 'exercise'], default='full')
    parser.add_argument('--destination', type=Path)
    args = parser.parse_args()
    root = args.root.resolve(strict=True)
    manifest = json.loads(args.manifest.read_text())
    results = check(root, manifest, args.profile)
    print(json.dumps({'profile': args.profile, 'artifacts': results}, indent=2))
    if any(r['required'] and r['status'] != 'verified' for r in results):
        print('Required artifacts are not verified. No kit was staged.', file=sys.stderr)
        return 1
    if args.action == 'stage':
        if not args.destination or not args.destination.is_absolute():
            raise ValueError('stage requires a new absolute destination directory')
        destination = args.destination
        if any(e.get('sensitive') and args.profile in e['requiredFor'] for e in manifest['artifacts']):
            require_encrypted_vault(destination)
        destination.mkdir(mode=0o700)  # Exclusive, including on failed retries.
        for result in results:
            if result['required'] and result['status'] == 'verified':
                source = safe_file(root, result['path'])
                dest = destination / result['path']
                dest.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                with source.open('rb') as src, dest.open('xb') as dst:
                    shutil.copyfileobj(src, dst)
                os.chmod(dest, 0o600)
        with (destination / 'offgrid-6d-manifest.json').open('x') as output:
            json.dump(manifest, output, indent=2)
        if any(r['required'] and r['status'] != 'verified' for r in check(destination, manifest, args.profile) if r['required']):
            raise ValueError('staged verification failed; partial directory retained')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f'Recovery kit: {exc}. Any partial destination is retained.', file=sys.stderr)
        sys.exit(1)
