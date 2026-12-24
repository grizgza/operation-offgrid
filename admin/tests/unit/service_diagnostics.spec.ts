import { test } from '@japa/runner'
import { parseProcessStat, sanitizeDiagnosticLine } from '../../app/services/service_diagnostics_format.js'
import { CrashRecovery } from '../../app/services/crash_recovery.js'

test('diagnostics omit sensitive lines and structured fields', ({ assert }) => {
  for (const line of [
    'Authorization: Bearer example', 'Cookie: sid=example', 'password=abc',
    'token=abc', 'APP_KEY=abc', 'GET https://example.test/?secret=abc',
  ]) assert.isNull(sanitizeDiagnosticLine(line))
  assert.equal(sanitizeDiagnosticLine('{"msg":"worker started","headers":{"cookie":"secret"}}'), 'worker started')
  assert.isNull(sanitizeDiagnosticLine('{"headers":{"cookie":"secret"}}'))
  assert.equal(sanitizeDiagnosticLine('worker started'), 'worker started')
  assert.equal(sanitizeDiagnosticLine('GET /resource?code=short'), 'GET /resource?[redacted]')
  assert.notInclude(sanitizeDiagnosticLine('value abcdefghijklmnopqrstuvwxyz')!, 'abcdefghijklmnopqrstuvwxyz')
})

test('process stat parsing handles spaces and parentheses in process names', ({ assert }) => {
  const fields = Array(22).fill('0')
  fields[0] = 'S'; fields[11] = '12'; fields[12] = '3'; fields[19] = '42'; fields[21] = '20'
  assert.deepEqual(parseProcessStat('123 (name ) with spaces) ' + fields.join(' ')),
    { state: 'S', ticks: 15, start: 42, rss: 20 })
  assert.isNull(parseProcessStat('bad'))
})

test('recovery diagnostics expose bounded operational events without errors', ({ assert }) => {
  const timers: NodeJS.Timeout[] = []
  const recovery = new CrashRecovery(async () => {}, () => {}, () => 1000, () => {
    const timer = setTimeout(() => {}, 60000); timers.push(timer); return timer
  })
  try {
    recovery.schedule()
    assert.isTrue(recovery.status().pending)
    assert.equal(recovery.status().attempts, 1)
    assert.include(recovery.status().events[0], 'Automatic restart scheduled')
    recovery.cancel()
    assert.isFalse(recovery.status().pending)
  } finally { recovery.cancel(); timers.forEach(clearTimeout) }
})
