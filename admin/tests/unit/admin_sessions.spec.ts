import { test } from '@japa/runner'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AdminSessionRegistry, validSessionPolicy } from '../../app/services/admin_sessions.js'

test('sessions persist across connections, expire independently of reads, and revoke server-side', ({ assert }) => {
  const dir = mkdtempSync(join(tmpdir(), 'offgrid-session-test-'))
  let now = 1_000_000
  const file = join(dir, 'sessions.sqlite')
  const first = new AdminSessionRegistry(file, () => now)
  const second = new AdminSessionRegistry(file, () => now)
  try {
    first.setPolicy({ idleMinutes: 2, maximumHours: 1 })
    const a = first.create('revision'), b = first.create('revision')
    assert.isTrue(second.valid(a, 'revision'))
    assert.isFalse(second.valid(a, 'other'))
    now += 90_000
    assert.isTrue(second.valid(a, 'revision')) // background reads do not extend activity
    assert.isTrue(second.touch(b, 'revision'))
    now += 30_000
    assert.isFalse(first.valid(a, 'revision'))
    first.setPolicy({ idleMinutes: 10, maximumHours: 1 })
    assert.isFalse(first.valid(a, 'revision')) // policy changes cannot resurrect expired sessions
    assert.isTrue(first.valid(b, 'revision'))
    const current = first.list(b, 'revision').find(row => row.current)!
    assert.isTrue(second.revokeId(current.id, 'revision'))
    assert.isFalse(first.valid(b, 'revision'))
    const c = first.create('revision')
    second.revoke(c)
    assert.isFalse(first.valid(c, 'revision'))
  } finally { first.close(); second.close(); rmSync(dir, { recursive: true, force: true }) }
})

test('activity never extends the absolute deadline and policy bounds are enforced', ({ assert }) => {
  const dir = mkdtempSync(join(tmpdir(), 'offgrid-session-test-'))
  let now = 1000
  const store = new AdminSessionRegistry(join(dir, 'sessions.sqlite'), () => now)
  try {
    assert.isFalse(validSessionPolicy({ idleMinutes: 61, maximumHours: 1 }))
    assert.isFalse(validSessionPolicy({ idleMinutes: 0, maximumHours: 1 }))
    assert.isFalse(validSessionPolicy({ idleMinutes: 1, maximumHours: 25 }))
    store.setPolicy({ idleMinutes: 60, maximumHours: 1 })
    const token = store.create('revision')
    now += 3_000_000
    assert.isTrue(store.touch(token, 'revision'))
    now += 600_000
    assert.isFalse(store.touch(token, 'revision'))
    assert.isNull(store.deadline(token, 'revision'))
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }) }
})
