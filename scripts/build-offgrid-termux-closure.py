#!/usr/bin/env python3
"""Build a pinned ARM64 Termux offline repository from signed metadata.
Build-time requirements are PGPy 0.6.0 and python-debian 1.0.1.
No device or system package installation is performed.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys
import urllib.parse
import urllib.request
import warnings
import zipfile

import pgpy
from debian.deb822 import Packages, PkgRelation
from debian.debian_support import Version

BASE = 'https://packages.termux.dev/apt/termux-main/'
APK_SHA = '72fdb596045116bf5ba1b5bdf5b26fddb9acc0bd074ad9f2da9eb0ae85e83a4e'
FINGERPRINT = 'CC72CF8BA7DBFA0182877D045A897D96E57CF20C'
ROOTS = ['termux-tools', 'termux-keyring', 'nodejs-lts', 'python', 'redis', 'curl',
         'bash', 'coreutils', 'tar', 'findutils', 'gawk', 'util-linux', 'ca-certificates', 'kiwix-tools', 'bsdtar', 'python-pip', 'python-cryptography', 'python-pillow']


def sha(data):
    return hashlib.sha256(data).hexdigest()


def satisfies(version, constraint):
    if not constraint:
        return True
    op, wanted = constraint
    a, b = Version(version), Version(wanted)
    return {'>=': a >= b, '<=': a <= b, '=': a == b, '>>': a > b, '<<': a < b,
            '>': a > b, '<': a < b}.get(op, False)


def authenticated_index(apk, release, index):
    if sha(apk.read_bytes()) != APK_SHA:
        raise ValueError('Official Termux APK checksum mismatch')
    with zipfile.ZipFile(apk) as outer:
        bootstrap = outer.read('lib/arm64-v8a/libtermux-bootstrap.so')
    import io
    with zipfile.ZipFile(io.BytesIO(bootstrap)) as inner:
        key, _ = pgpy.PGPKey.from_blob(inner.read('share/termux-keyring/termux-autobuilds.gpg'))
    message = pgpy.PGPMessage.from_file(str(release))
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')
        if str(key.fingerprint) != FINGERPRINT or not key.verify(message):
            raise ValueError('Termux repository signature invalid')
    section = message.message.split('SHA256:\n', 1)[1].split('SHA512:')[0]
    raw = index.read_bytes()
    if [sha(raw), str(len(raw)), 'main/binary-aarch64/Packages.gz'] not in [l.split() for l in section.splitlines()]:
        raise ValueError('ARM64 package index does not match signed release')
    packages = {}
    for p in Packages.iter_paragraphs(gzip.decompress(raw).decode().splitlines(keepends=True)):
        if p['Architecture'] not in ('aarch64', 'all'):
            continue
        name = p['Package']
        if name in packages and Version(packages[name]['Version']) >= Version(p['Version']):
            continue
        packages[name] = p
    return packages


def closure(packages):
    selected = {}
    pending = ROOTS + [n for n, p in packages.items() if p.get('Essential') == 'yes']
    while pending:
        name = pending.pop()
        if name in selected:
            continue
        if name not in packages:
            raise ValueError('Missing required package ' + name)
        p = packages[name]
        selected[name] = p
        for field in ('Pre-Depends', 'Depends'):
            if not p.get(field, '').strip():
                continue
            for alternatives in PkgRelation.parse_relations(p.get(field, '')):
                if not alternatives:
                    continue
                valid = []
                for dep in alternatives:
                    if dep.get('arch') or dep.get('restrictions') or dep.get('archqual') not in (None, 'any', 'native'):
                        raise ValueError('Unsupported dependency restriction in ' + name)
                    candidate = packages.get(dep['name'])
                    if candidate and satisfies(candidate['Version'], dep.get('version')):
                        valid.append(dep['name'])
                if not valid:
                    raise ValueError('Unresolved dependency in ' + name + ': ' + str(alternatives))
                chosen = next((n for n in valid if n in selected), valid[0])
                pending.append(chosen)
    return selected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apk', type=Path, required=True)
    parser.add_argument('--release', type=Path, required=True)
    parser.add_argument('--index', type=Path, required=True)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--reuse', action='store_true', help='reuse an existing task-owned repository with the same signed index')
    args = parser.parse_args()
    packages = closure(authenticated_index(args.apk, args.release, args.index))
    inventory = []
    for name, p in sorted(packages.items()):
        filename = p['Filename']
        if not re.fullmatch(r'pool/[a-zA-Z0-9_+./:~-]+\.deb', filename) or '..' in filename.split('/'):
            raise ValueError('Unsafe package filename')
        if not re.fullmatch('[0-9a-f]{64}', p['SHA256']):
            raise ValueError('Invalid package checksum')
        inventory.append(dict(name=name, version=p['Version'], architecture=p['Architecture'],
                              filename=filename, bytes=int(p['Size']), sha256=p['SHA256']))
    node = packages['nodejs-lts']['Version'].split(':')[-1]
    if not node.startswith('24.'):
        raise ValueError('Node 24 is required')
    result = dict(format='offgrid-termux-closure-v1', signingFingerprint=FINGERPRINT,
                  releaseSha256=sha(args.release.read_bytes()), indexSha256=sha(args.index.read_bytes()),
                  roots=ROOTS, packages=inventory, totalBytes=sum(p['bytes'] for p in inventory),
                  physicalAbiVerification=False)
    if args.download:
        if not args.output or not args.output.is_absolute():
            raise ValueError('A new absolute output directory is required')
        if args.reuse:
            old = json.loads((args.output / 'closure.json').read_text())
            if old.get('releaseSha256') != result['releaseSha256'] or old.get('indexSha256') != result['indexSha256']:
                raise ValueError('Existing repository metadata differs')
        else:
            args.output.mkdir(mode=0o700)
        (args.output / 'InRelease').write_bytes(args.release.read_bytes())
        (args.output / 'Packages.gz').write_bytes(args.index.read_bytes())
        def fetch(p):
            dest = args.output / p['filename']
            dest.parent.mkdir(parents=True, exist_ok=True)
            if dest.exists():
                data = dest.read_bytes()
                if len(data) != p['bytes'] or sha(data) != p['sha256']:
                    raise ValueError('Existing package mismatch ' + p['name'])
                return
            url = BASE + urllib.parse.quote(p['filename'], safe='/+:~')
            with urllib.request.urlopen(url, timeout=90) as response:
                data = response.read(p['bytes'] + 1)
            if len(data) != p['bytes'] or sha(data) != p['sha256']:
                raise ValueError('Downloaded package mismatch ' + p['name'])
            with dest.open('xb') as f:
                f.write(data)
        with ThreadPoolExecutor(max_workers=6) as executor:
            list(executor.map(fetch, inventory))
        (args.output / 'closure.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps({k: v for k, v in result.items() if k != 'packages'} | {'packageCount': len(inventory)}, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError) as error:
        sys.exit('Closure build refused: ' + str(error))
