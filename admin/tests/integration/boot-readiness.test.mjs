import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

test('boot entry fails closed and invokes only the explicitly configured runtime', async () => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-boot-test-'))
  const script = resolve(import.meta.dirname, '../../../install/termux_boot.sh')
  try {
    const runtime = join(root, 'runtime'), envFile = join(root, 'runtime.env'), supervisor = join(root, 'supervisor.sh')
    await mkdir(join(runtime, 'logs'), { recursive: true })
    const run = () => spawnSync('bash', [script, envFile], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: root } })
    assert.notEqual(run().status, 0)
    await writeFile(supervisor, 'echo "$1" > "$NOMAD_HOME/invoked"\n')
    await writeFile(envFile, `export NOMAD_HOME='${runtime}'\nexport DB_FILENAME='${runtime}/db'\nexport NOMAD_SUPERVISOR_PATH='${supervisor}'\nexport NOMAD_LOG_PATH='${runtime}/logs'\n`)
    await writeFile(join(runtime, 'db'), 'synthetic')
    assert.equal(run().status, 0)
    assert.equal((await readFile(join(runtime, 'invoked'), 'utf8')).trim(), 'start')
    await writeFile(join(root, 'outside-db'), 'synthetic')
    await writeFile(envFile, `export NOMAD_HOME='${runtime}'\nexport DB_FILENAME='${root}/outside-db'\nexport NOMAD_SUPERVISOR_PATH='${supervisor}'\n`)
    assert.notEqual(run().status, 0)
  } finally { await rm(root, { recursive: true, force: true }) }
})
