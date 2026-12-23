#!/usr/bin/env python3
"""Focused package-builder regression test for build-only Android overlays."""
import hashlib
import json
import pathlib
import sqlite3
import subprocess
import sys
import tarfile
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
BUILDER = ROOT / 'scripts/package_android_update_test.py'

with tempfile.TemporaryDirectory(prefix='offgrid-6b4c-overlay-test-') as temporary:
    tmp = pathlib.Path(temporary)
    release = tmp / 'release'
    runtime = tmp / 'runtime'
    (release / 'build/bin').mkdir(parents=True)
    (release / 'build/resources/update').mkdir(parents=True)
    (release / 'node_modules/better-sqlite3').mkdir(parents=True)
    (runtime / 'data').mkdir(parents=True)
    (release / 'build/bin/server.js').write_text('old server')
    (release / 'build/resources/update/browser_update_runner.py').write_text('old runner')
    (release / 'build/stale-asset.js').write_text('must disappear')
    (release / 'package.json').write_text('{"name":"fixture"}\n')
    (release / 'release.json').write_text(json.dumps({'applicationVersion': '1.0.0', 'gitRevision': 'oldrev'}) + '\n')
    (release / 'offgrid-build.json').write_text('{"releaseRevision":"oldrev"}\n')
    (release / 'update-manifest.json').write_text('{"revision":"oldrev"}\n')
    db = sqlite3.connect(runtime / 'data/nomad.db')
    db.execute('PRAGMA user_version=0')
    db.close()
    descriptor = {'format': 1, 'installType': 'prebuilt', 'runtimeId': 'fixture-overlay-runtime', 'canonicalRoot': str(runtime.resolve()),
                  'productionTargetingDisabled': True, 'revision': 'oldrev', 'schemaVersion': 0,
                  'databasePath': 'data/nomad.db'}
    (runtime / 'offgrid-runtime.json').write_text(json.dumps(descriptor) + '\n')

    overlay = tmp / 'overlay.tar.gz'
    overlay_source = tmp / 'overlay'
    (overlay_source / 'build/bin').mkdir(parents=True)
    (overlay_source / 'build/resources/update').mkdir(parents=True)
    (overlay_source / 'build/bin/server.js').write_text('new server')
    (overlay_source / 'build/resources/update/browser_update_runner.py').write_text('new runner')
    with tarfile.open(overlay, 'w:gz') as archive:
        archive.add(overlay_source / 'build', arcname='build')

    private_key, public_key = tmp / 'private.pem', tmp / 'public.pem'
    keygen = "const c=require('node:crypto'),f=require('node:fs');const k=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}));f.writeFileSync(process.argv[2],k.publicKey.export({type:'spki',format:'pem'}));"
    subprocess.run(['node', '-e', keygen, str(private_key), str(public_key)], check=True)
    package = tmp / 'candidate.tar.gz'
    revision = 'a21989d01234567890abcdef0123456789abcdef'
    subprocess.run([
        sys.executable, str(BUILDER), '--release', str(release), '--overlay-build', str(overlay),
        '--runtime', str(runtime), '--revision', revision, '--build-id', 'overlay-test-1',
        '--out', str(package), '--private-key', str(private_key), '--public-key', str(public_key),
    ], check=True, capture_output=True, text=True)
    with tarfile.open(package, 'r:gz') as outer:
        manifest = json.load(outer.extractfile('manifest.json'))
        signature = outer.extractfile('manifest.sig').read()
        payload_bytes = outer.extractfile('payload.tar.gz').read()
    assert manifest['revision'] == revision
    assert manifest['sourceRevision'] == revision
    assert manifest['supportedFrom'] == [{'installType': 'prebuilt', 'revision': 'oldrev'}]
    assert hashlib.sha256(payload_bytes).hexdigest() == manifest['package']['sha256']
    verify = "const c=require('node:crypto'),f=require('node:fs');process.exit(c.verify(null,f.readFileSync(process.argv[2]),f.readFileSync(process.argv[3]),f.readFileSync(process.argv[1]))?0:1)"
    sig_path = tmp / 'signature.bin'
    sig_path.write_bytes(signature)
    manifest_path = tmp / 'manifest.json'
    with tarfile.open(package, 'r:gz') as outer:
        manifest_path.write_bytes(outer.extractfile('manifest.json').read())
    subprocess.run(['node', '-e', verify, str(sig_path), str(manifest_path), str(public_key)], check=True)
    payload_path = tmp / 'payload.tar.gz'
    payload_path.write_bytes(payload_bytes)
    with tarfile.open(payload_path, 'r:gz') as payload:
        assert payload.extractfile('build/bin/server.js').read() == b'new server'
        assert payload.extractfile('build/resources/update/browser_update_runner.py').read() == b'new runner'
        assert payload.extractfile('package.json').read() == b'{"name":"fixture"}\n'
        release_metadata = json.load(payload.extractfile('release.json'))
        assert release_metadata['gitRevision'] == revision
        build_metadata = json.load(payload.extractfile('offgrid-build.json'))
        assert build_metadata['releaseRevision'] == revision
        assert 'build/stale-asset.js' not in payload.getnames()
        assert 'update-manifest.json' not in payload.getnames()

    # The same signed test packager must bind a legacy source runtime to its
    # actual install type; labeling it prebuilt makes the updater reject it.
    descriptor['installType'] = 'source'
    (runtime / 'offgrid-runtime.json').write_text(json.dumps(descriptor) + '\n')
    source_package = tmp / 'source-candidate.tar.gz'
    subprocess.run([
        sys.executable, str(BUILDER), '--release', str(release), '--overlay-build', str(overlay),
        '--runtime', str(runtime), '--revision', revision, '--build-id', 'source-test-1',
        '--out', str(source_package), '--private-key', str(private_key), '--public-key', str(public_key),
    ], check=True, capture_output=True, text=True)
    with tarfile.open(source_package, 'r:gz') as outer:
        source_manifest = json.load(outer.extractfile('manifest.json'))
    assert source_manifest['supportedFrom'] == [{'installType': 'source', 'revision': 'oldrev'}]

print('Android package overlay regression: PASS (build replacement, source/prebuilt compatibility binding, dependencies retained, manifest and signature valid)')
