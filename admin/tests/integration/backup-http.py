"""Synthetic local HTTP security check. Requires Node 24 and redis-server; never uses production paths."""
import http.cookiejar
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
NODE = os.environ.get('NODE24', 'node')
REDIS = shutil.which('redis-server')
if not REDIS:
    raise SystemExit('redis-server is required')

def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]

def stop(process):
    if process and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()

with tempfile.TemporaryDirectory(prefix='offgrid-backup-http-') as tmp:
    root = Path(tmp).resolve()
    runtime, home = root / 'runtime', root / 'home'
    runtime.mkdir()
    home.mkdir()
    app_port, redis_port = port(), port()
    while redis_port == app_port:
        redis_port = port()
    env = dict({'PATH': os.environ['PATH'], 'TMPDIR': str(root)}, NODE_ENV='test', HOME=str(home), NOMAD_HOME=str(runtime),
               NOMAD_STORAGE_PATH=str(runtime / 'data'), NOMAD_CONFIG_PATH=str(runtime / 'config'),
               NOMAD_SHARED_FILES_PATH=str(root / 'shared'), NOMAD_SERVICE_BACKEND='native',
               NOMAD_LOG_PATH=str(runtime / 'logs'), NOMAD_UPDATE_SHARED_PATH=str(runtime / 'update-shared'),
               NOMAD_CONTAINER_STORAGE_PATH=str(runtime / 'data'),
               DB_FILENAME=str(runtime / 'data' / 'nomad.db'), PORT=str(app_port),
               HOST='127.0.0.1', REDIS_HOST='127.0.0.1', REDIS_PORT=str(redis_port),
               APP_KEY='synthetic-http-fixture-key-12345678901234567890',
               NOMAD_ALLOW_LAN='false', NOMAD_KIWIX_LAN_PORT='')
    env.pop('NOMAD_ENV_FILE', None)
    env.pop('URL', None)
    redis = app = None
    with (root / 'process.log').open('w+') as log:
        try:
            redis = subprocess.Popen([REDIS, '--bind', '127.0.0.1', '--port', str(redis_port),
                                      '--save', '', '--appendonly', 'no', '--dir', str(root)],
                                     stdout=log, stderr=log, env=env)
            (runtime / 'data').mkdir()
            subprocess.run([NODE, 'ace', 'migration:run', '--force'], cwd=ROOT, env=env,
                           stdout=log, stderr=log, check=True, timeout=90)
            app = subprocess.Popen([NODE, '--import=ts-node-maintained/register/esm', 'bin/server.ts'],
                                   cwd=ROOT, env=env, stdout=log, stderr=log)
            jar = http.cookiejar.CookieJar()
            client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
            base = 'http://127.0.0.1:' + str(app_port)
            def request(path, body=None, headers=None):
                req = urllib.request.Request(base + path, data=body, headers=headers or {})
                try:
                    with client.open(req, timeout=5) as response:
                        return response.status, response.read()
                except urllib.error.HTTPError as error:
                    return error.code, error.read()
            for _ in range(120):
                if app.poll() is not None:
                    raise RuntimeError('Isolated app exited during startup')
                try:
                    code, _ = request('/api/backup-management')
                    if code == 200:
                        break
                except (OSError, urllib.error.URLError):
                    pass
                time.sleep(.5)
            else:
                raise RuntimeError('Isolated app did not become ready')
            # Create an encrypted synthetic archive outside the running app's state.
            destination = root / 'destination'
            source = root / 'fixture'
            destination.mkdir()
            (source / 'config').mkdir(parents=True)
            fixture_code = """
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { createBackup } from './scripts/backup-engine.mjs';
const root=process.env.FIXTURE_ROOT, source=join(root,'fixture'), dest=join(root,'destination');
const dbPath=join(source,'test.sqlite'), db=new Database(dbPath);
db.exec("CREATE TABLE adonis_schema (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO adonis_schema VALUES (1,'001')"); db.close();
const key=process.env.APP_KEY, files=[];
for (const [category, content] of [['app-key',key],['runtime-env','APP_KEY='+key],['storage-registry','{}']]) {
 const path=join(source,'config',category); await writeFile(path,content,{mode:0o600}); files.push({category,path});
}
const result=await createBackup({runtimeRoot:source,databasePath:dbPath,stateFiles:files,authConfigAbsent:true,
 destination:dest,authorizedRoot:dest,applicationRoot:source,termuxHome:process.env.HOME,tempRoot:root,
 passphrase:'synthetic-http-passphrase',sourceRevision:'abcdef1234567'});
console.log(result.fileName);
"""
            fixture_env = dict(env, FIXTURE_ROOT=str(root))
            name = subprocess.check_output([NODE, '--input-type=module', '-e', fixture_code],
                                           cwd=ROOT, env=fixture_env, text=True).strip()
            config = runtime / 'config'
            config.mkdir(exist_ok=True)
            destinations = config / 'backup-destinations.json'
            destinations.write_text(json.dumps([{'id': 'fixture', 'label': 'Fixture', 'path': str(destination)}]))
            destinations.chmod(0o600)
            request('/api/backup-management')
            token = next((urllib.parse.unquote(c.value) for c in jar if c.name == 'XSRF-TOKEN'), None)
            assert token, 'Missing CSRF cookie'
            headers = {'Content-Type': 'application/json', 'X-XSRF-TOKEN': token}
            code, body = request('/api/backup-management/operations', json.dumps({
                'action': 'verify', 'destinationId': 'fixture', 'name': name,
                'passphrase': 'synthetic-http-passphrase'
            }).encode(), headers)
            assert code == 200, 'Synthetic verification did not start: ' + str(code)
            for _ in range(100):
                _, body = request('/api/backup-management')
                jobs = json.loads(body)['operations']
                if jobs and jobs[0]['status'] not in ('running', 'cancelling'):
                    break
                time.sleep(.1)
            assert jobs[0]['status'] == 'complete', 'Synthetic verification failed'
            assert jobs[0]['result']['databaseIntegrity'] == 'ok'
            assert request('/api/backup-management/archives/fixture/' + name)[0] == 200
            assert request('/api/backup-management/operations', b'{}', {'Content-Type': 'application/json'})[0] == 403
            assert request('/api/backup-management', headers={'Origin': 'http://evil.invalid'})[0] == 403
            config = runtime / 'config'
            config.mkdir(exist_ok=True)
            (config / 'administrator').write_text(json.dumps({
                'authEnabled': True, 'passwordHash': 'a' * 64 + ':' + 'b' * 128,
                'lanEnabled': False, 'unauthenticatedLanConfirmed': False, 'revision': 'c' * 32
            }))
            (config / 'administrator').chmod(0o600)
            assert request('/api/backup-management')[0] == 401
            assert request('/api/backup-management/operations', b'{}', {'Content-Type': 'application/json'})[0] == 401
            print('Isolated HTTP: CSRF, cross-origin and unauthenticated access PASS')
        except Exception:
            log.flush()
            print((root / 'process.log').read_text()[-3500:])
            raise
        finally:
            stop(app)
            stop(redis)
