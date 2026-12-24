import { test } from '@japa/runner'
import { CrashRecovery } from '../../app/services/crash_recovery.js'

test('crash recovery retries three times with backoff and then stops', async ({ assert }) => {
  const scheduled: { run: () => void; delay: number; timer: NodeJS.Timeout }[] = []
  let exhausted = 0
  let retries = 0
  const recovery = new CrashRecovery(async () => { retries++; throw new Error('failed') }, () => { exhausted++ },
    () => 0, (run, delay) => {
      const timer = setTimeout(() => {}, 60000)
      scheduled.push({ run, delay, timer })
      return timer
    })
  try {
    recovery.schedule()
    recovery.schedule()
    for (let i = 0; i < 3; i++) {
      clearTimeout(scheduled[i].timer)
      scheduled[i].run()
      await new Promise<void>((resolve) => setImmediate(resolve))
    }
    assert.deepEqual(scheduled.map(({ delay }) => delay), [2000, 5000, 15000])
    assert.equal(retries, 3)
    assert.equal(exhausted, 1)
  } finally { recovery.cancel(); for (const item of scheduled) clearTimeout(item.timer) }
})

test('cancellation invalidates a pending retry and stable service resets the budget', async ({ assert }) => {
  let time = 0
  let run!: () => void
  let timer!: NodeJS.Timeout
  let current: (() => boolean) | undefined
  const delays: number[] = []
  const recovery = new CrashRecovery(async (valid) => { current = valid }, () => {},
    () => time, (callback, delay) => {
      run = callback
      delays.push(delay)
      timer = setTimeout(() => {}, 60000)
      return timer
    })
  try {
    recovery.schedule()
    clearTimeout(timer); run()
    assert.isTrue(current!())
    recovery.cancel()
    assert.isFalse(current!())
    recovery.schedule()
    clearTimeout(timer); run()
    recovery.healthy()
    time = 61000
    recovery.schedule()
    assert.deepEqual(delays, [2000, 2000, 2000])
  } finally { recovery.cancel(); clearTimeout(timer) }
})
