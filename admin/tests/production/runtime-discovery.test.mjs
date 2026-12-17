import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

const core = new URL('../../../install/termux_core.sh', import.meta.url).pathname

async function fakeTermuxPath(root) {
  const bin = join(root, 'fake-bin')
  await mkdir(bin)
  for (const [name, body] of Object.entries({
    'termux-info': '#!/bin/sh\nexit 0\n',
    getprop: '#!/bin/sh\necho test\n',
    dpkg: '#!/bin/sh\necho aarch64\n',
    uname: '#!/bin/sh\necho aarch64\n',
  })) {
    const path = join(bin, name)
    await writeFile(path, body, { mode: 0o700 })
  }
  return `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`
}

test('managed start refuses absent runtime configuration without creating a default root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-runtime-missing-'))
  try {
    const path = await fakeTermuxPath(root)
    const runtime = join(root, 'must-not-be-created')
    const envFile = join(root, 'missing.env')
    const result = spawnSync('/bin/bash', [core, 'start'], {
      encoding: 'utf8',
      env: { ...process.env, PATH: path, PREFIX: '/termux', NOMAD_HOME: runtime, NOMAD_ENV_FILE: envFile },
    })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /environment file is unavailable|configuration is missing/i)
    assert.equal(spawnSync('/bin/test', ['-e', runtime]).status, 1)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('source installer refuses to initialize into a nonempty unconfigured home', async () => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-source-runtime-'))
  try {
    const path = await fakeTermuxPath(root)
    const home = join(root, 'termux-home')
    const unknown = join(home, 'nomad')
    await mkdir(join(unknown, 'data'), { recursive: true })
    await writeFile(join(unknown, 'data', 'marker'), 'preserve')
    const result = spawnSync('/bin/bash', [core, 'install'], {
      encoding: 'utf8',
      env: { ...process.env, PATH: path, PREFIX: '/termux', HOME: home, NOMAD_HOME: '', NOMAD_ENV_FILE: '' },
    })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /not empty.*refusing to reuse an unknown runtime/i)
    assert.equal(spawnSync('/bin/test', ['-f', join(unknown, 'data', 'marker')]).status, 0)
    assert.equal(spawnSync('/bin/test', ['-e', join(home, '.nomad_env')]).status, 1)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('managed start rejects an active release symlink escaping the runtime releases directory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-runtime-link-'))
  try {
    const path = await fakeTermuxPath(root)
    const runtime = join(root, 'runtime')
    const outside = join(root, 'outside-release')
    await mkdir(runtime)
    await mkdir(outside)
    await symlink(outside, join(runtime, 'current'))
    const envFile = join(root, 'runtime.env')
    await writeFile(envFile, `export NOMAD_HOME='${runtime}'\n`)
    const result = spawnSync('/bin/bash', [core, 'status'], {
      encoding: 'utf8',
      env: { ...process.env, PATH: path, PREFIX: '/termux', NOMAD_HOME: runtime, NOMAD_ENV_FILE: envFile },
    })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /escapes the configured release directory/i)
    assert.equal(spawnSync('/bin/test', ['-e', join(runtime, 'run')]).status, 1)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
