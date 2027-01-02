import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, chmodSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const helper = fileURLToPath(new URL('../../resources/native/emulatorjs/dependency.sh', import.meta.url))
function fixture(scenario = '') {
  const root = mkdtempSync(join(tmpdir(), 'offgrid-bsdtar-test-'))
  const prefix = join(root, 'prefix'), bin = join(prefix, 'bin'), work = join(root, 'work')
  mkdirSync(bin, { recursive: true }); mkdirSync(work)
  const executable = (name, body) => {
    const file = join(bin, name)
    writeFileSync(file, '#!/bin/bash\nset -eu\n' + body + '\n')
    chmodSync(file, 0o755)
  }
  executable('dpkg', '[[ "$TEST_CASE" != pending && ! -f "$TEST_ROOT/pending" ]]')
  executable('dpkg-query', 'exit 1')
  executable('apt-cache', `
    if [[ $1 == policy ]]; then
      if [[ $TEST_CASE == repository || ( $TEST_CASE == stale && ! -f $TEST_ROOT/refreshed ) ]]; then echo '  Candidate: (none)'; else echo '  Candidate: 1'; fi
    else
      printf 'bsdtar\\n  Depends: libarchive\\nlibarchive\\n  Depends: libxml2\\nlibxml2\\n'
    fi`)
  executable('apt-get', `
    echo "$*" >> "$TEST_ROOT/commands"
    args=" $* "
    if [[ $args == *' update '* ]]; then
      [[ $TEST_CASE != repository ]] || exit 1
      touch "$TEST_ROOT/refreshed"
    elif [[ $args == *' -s '* ]]; then
      echo 'Inst bsdtar (1 repo [aarch64])'
      echo 'Inst libarchive (1 repo [aarch64])'
      echo 'Inst libxml2 (1 repo [aarch64])'
      case "$TEST_CASE" in
        unrelated) echo 'Inst unrelated (1 repo [aarch64])';;
        upgrade) echo 'Inst libarchive [1] (2 repo [aarch64])';;
        removal) echo 'Remv other [1]';;
        changed) [[ ! -f $TEST_ROOT/downloaded ]] || echo 'Inst libarchive (2 repo [aarch64])';;
      esac
    elif [[ $args == *' --download-only '* ]]; then
      [[ $TEST_CASE != offline ]] || exit 1
      touch "$TEST_ROOT/downloaded"
    elif [[ $args == *' --no-download '* ]]; then
      if [[ $TEST_CASE == interrupted ]]; then touch "$TEST_ROOT/pending"; exit 1; fi
      cat > "$TEST_ROOT/prefix/bin/bsdtar" <<'SCRIPT'
#!/bin/bash
if [[ $1 == --version ]]; then echo 'bsdtar libarchive'; exit 0; fi
if [[ $1 == -tf && $2 == - ]]; then cat >/dev/null; echo offgrid-probe; exit 0; fi
exec "$TEST_REAL_BSDTAR" "$@"
SCRIPT
      chmod +x "$TEST_ROOT/prefix/bin/bsdtar"
    else exit 1; fi`)
  const run = (action, testCase = scenario) => spawnSync('/bin/bash', action === 'probe' ? [helper, action, prefix] : [helper, action, prefix, work], {
    encoding: 'utf8', env: { ...process.env, TEST_ROOT: root, TEST_CASE: testCase,
      TEST_REAL_BSDTAR: process.env.TEST_REAL_BSDTAR || '/usr/bin/bsdtar' },
  })
  return { root, bin, run, commands: () => existsSync(join(root, 'commands')) ? readFileSync(join(root, 'commands'), 'utf8') : '',
    installExisting: () => executable('bsdtar', `if [[ $1 == --version ]]; then echo 'bsdtar libarchive'; else cat >/dev/null; echo offgrid-probe; fi`),
    cleanup: () => rmSync(root, { recursive: true, force: true }) }
}
function withFixture(scenario, fn) {
  const f = fixture(scenario)
  try { fn(f) } finally { f.cleanup() }
}

test('already functional skips package management', () => withFixture('', f => {
  f.installExisting()
  assert.equal(f.run('probe').stdout.trim(), 'ready')
  assert.equal(f.run('install').status, 0)
  assert.equal(f.commands(), '')
}))

test('missing extractor installs only the simulated dependency closure', () => withFixture('', f => {
  assert.equal(f.run('probe').stdout.trim(), 'missing')
  const result = f.run('install')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /phase=planning[\s\S]*phase=downloading[\s\S]*phase=installing[\s\S]*phase=verifying/)
  assert.equal(f.run('probe').stdout.trim(), 'ready')
  assert.match(f.commands(), /--no-remove/)
  assert.match(f.commands(), /--no-upgrade/)
  assert.match(f.commands(), /--no-download/)
}))

for (const [scenario, error] of [['repository', 'repository'], ['offline', 'download'],
  ['unrelated', 'unsafe-plan'], ['upgrade', 'unsafe-plan'], ['removal', 'unsafe-plan'], ['changed', 'changed-plan']]) {
  test('rejects ' + scenario + ' without installing', () => withFixture(scenario, f => {
    const result = f.run('install')
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, new RegExp('error=' + error))
    assert.doesNotMatch(f.commands(), /--no-download/)
    assert.equal(f.run('probe').stdout.trim(), 'missing')
  }))
}

test('interruption blocks unsafe retry until package state is repaired', () => withFixture('interrupted', f => {
  assert.match(f.run('install').stderr, /error=install/)
  assert.match(f.run('install', '').stderr, /error=package-state/)
  rmSync(join(f.root, 'pending'))
  assert.equal(f.run('install', '').status, 0)
}))

test('missing indexes can be refreshed without upgrading packages', () => withFixture('stale', f => {
  const result = f.run('install')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /phase=refreshing/)
  assert.match(f.commands(), / update/)
  assert.doesNotMatch(f.commands(), / upgrade/)
}))

test('download failure can be retried safely', () => withFixture('offline', f => {
  assert.match(f.run('install').stderr, /error=download/)
  assert.equal(f.run('install', '').status, 0)
}))

test('cancelled consent cannot reach provisioning', () => {
  const controller = readFileSync(new URL('../../app/controllers/native_emulatorjs_controller.ts', import.meta.url), 'utf8')
  const ui = readFileSync(new URL('../../inertia/pages/settings/emulatorjs.tsx', import.meta.url), 'utf8')
  assert.match(controller, /case 'dependency':\s*if \(request\.input\('confirmed'\) !== true\) return response\.badRequest/)
  assert.match(ui, /if \(window\.confirm\([\s\S]*?\)\) \{\s*void change\(\{ action: 'dependency', confirmed: true \}\)/)
})

test('provisioned extractor can inventory and extract a local 7z fixture', { skip: !existsSync('/usr/bin/bsdtar') }, () => withFixture('', f => {
  const source = join(f.root, 'source'), out = join(f.root, 'out'), archive = join(f.root, 'fixture.7z')
  mkdirSync(source); mkdirSync(out); writeFileSync(join(source, 'loader.js'), 'fixture')
  const packed = spawnSync('/usr/bin/bsdtar', ['--format=7zip', '-cf', archive, '-C', source, 'loader.js'])
  assert.equal(packed.status, 0)
  assert.equal(f.run('install').status, 0)
  const env = { ...process.env, TEST_REAL_BSDTAR: '/usr/bin/bsdtar' }
  const listing = spawnSync(join(f.bin, 'bsdtar'), ['-tf', archive], { encoding: 'utf8', env })
  assert.match(listing.stdout, /loader.js/)
  const extract = spawnSync(join(f.bin, 'bsdtar'), ['-xf', archive, '-C', out], { env })
  assert.equal(extract.status, 0)
  assert.equal(readFileSync(join(out, 'loader.js'), 'utf8'), 'fixture')
}))

test('real bsdtar must decode the embedded 7z probe', { skip: !existsSync('/usr/bin/bsdtar') }, () => withFixture('', f => {
  symlinkSync('/usr/bin/bsdtar', join(f.bin, 'bsdtar'))
  assert.equal(f.run('probe').stdout.trim(), 'ready')
  assert.equal(f.run('install').status, 0)
  assert.equal(f.commands(), '')
}))

test('a version-only extractor without 7z support is not ready', () => withFixture('', f => {
  const path = join(f.bin, 'bsdtar')
  writeFileSync(path, '#!/bin/bash\nif [[ $1 == --version ]]; then echo libarchive; else exit 1; fi\n')
  chmodSync(path, 0o755)
  assert.equal(f.run('probe').stdout.trim(), 'missing')
}))
