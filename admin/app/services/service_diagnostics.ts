import { execFile } from 'node:child_process'
import { access, open, readFile, realpath, statfs } from 'node:fs/promises'
import { homedir } from 'node:os'
import { storageLocations } from '#services/storage_locations'
import { join } from 'node:path'
import { supportsNativeKiwix } from '#services/native_kiwix'
import { promisify } from 'node:util'
import { paths } from '#config/runtime'
import { parseProcessStat, sanitizeDiagnosticLine } from '#services/service_diagnostics_format'
import { nativeKolibri } from '#services/native_kolibri_service'
import { nativeCopyparty } from '#services/native_copyparty_service'
import { NativeInferenceService } from '#services/native_inference_service'
import type { ServiceDiagnostic, ServiceDiagnostics } from '../../types/service_diagnostics.js'

const execute = promisify(execFile)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))


async function tail(path: string): Promise<string[]> {
  let file: Awaited<ReturnType<typeof open>> | undefined
  try {
    file = await open(path, 'r')
    const { size } = await file.stat()
    const length = Math.min(size, 32 * 1024)
    const buffer = Buffer.alloc(length)
    await file.read(buffer, 0, length, size - length)
    const lines = buffer.toString('utf8').split(/\r?\n/)
    if (size > length) lines.shift()
    return lines.slice(-100).map(sanitizeDiagnosticLine).filter((line): line is string => Boolean(line)).slice(-60)
  } catch { return [] } finally { await file?.close().catch(() => {}) }
}

async function stat(pid: number) {
  try { return parseProcessStat(await readFile('/proc/' + pid + '/stat', 'utf8')) }
  catch { return null }
}

async function recordedPid(path: string, executable?: string): Promise<number | null> {
  try {
    const match = (await readFile(path, 'utf8')).trim().match(/^([1-9]\d*)\s+(\d+)$/)
    if (!match) return null
    const pid = Number(match[1])
    const info = await stat(pid)
    if (!info || info.state === 'Z' || info.start !== Number(match[2])) return null
    if (executable && await realpath('/proc/' + pid + '/exe') !== await realpath(executable)) return null
    return pid
  } catch { return null }
}

let constants: Promise<{ ticks: number; page: number } | null> | undefined
function systemConstants() {
  return constants ??= (async () => {
    try {
      const get = async (name: string) => Number((await execute('getconf', [name], { timeout: 1000 })).stdout.trim())
      const [ticks, page] = await Promise.all([get('CLK_TCK'), get('PAGESIZE')])
      return ticks > 0 && page > 0 ? { ticks, page } : null
    } catch { return null }
  })()
}

export async function collectServiceDiagnostics(): Promise<ServiceDiagnostics> {
  const kolibri = nativeKolibri.diagnostics
  const ai = NativeInferenceService.instance().diagnostics
  const roles = ['web', 'worker', 'redis'] as const
  const pids = await Promise.all(roles.map((role) => recordedPid(join(paths.root, 'run/core', role + '.pid'))))
  const kiwixPid = supportsNativeKiwix && process.env.PREFIX
    ? await recordedPid(join(paths.root, 'run/kiwix/process'), join(process.env.PREFIX, 'bin/kiwix-serve')) : null
  // The current web process is authoritative even when running in development.
  pids[0] = process.pid
  const entries: { id: string; name: string; pid: number | null; error?: boolean | string | null; recovery: string; events?: string[]; log: string }[] = [
    ...roles.map((id, index) => ({ id, name: { web: 'Web server', worker: 'Download worker', redis: 'Redis' }[id],
      pid: pids[index], recovery: 'Managed by the Termux supervisor; no automatic restart reported.', log: join(paths.logs, id + '.log') })),
    { id: 'kolibri', name: 'Kolibri', pid: kolibri.pid, error: kolibri.error,
      recovery: kolibri.recovery.pending ? 'Automatic restart scheduled.' : 'Bounded crash recovery enabled (' + kolibri.recovery.attempts + '/' + kolibri.recovery.limit + ' attempts).',
      events: kolibri.recovery.events, log: join(paths.root, 'kolibri/service.log') },
    ...(supportsNativeKiwix ? [{ id: 'kiwix', name: 'Kiwix', pid: kiwixPid,
      recovery: 'Managed by OFFGRID.', log: join(paths.root, 'run/kiwix/kiwix.log') }] : []),
    { id: 'ai', name: 'Native AI inference', pid: ai.pid, error: ai.error,
      recovery: 'Managed on demand with idle unloading.', log: join(paths.logs, 'admin.log') },
    { id: 'copyparty', name: 'Copyparty', pid: nativeCopyparty.managedProcessId, error: nativeCopyparty.diagnosticError,
      recovery: 'Managed by OFFGRID.', log: join(paths.logs, 'admin.log') },
  ]
  const clock = await systemConstants()
  const first = await Promise.all(entries.map((entry) => entry.pid ? stat(entry.pid) : null))
  const sampledAt = Date.now()
  if (clock) await wait(150)
  const uptime = await readFile('/proc/uptime', 'utf8').then((v) => Number(v.split(' ')[0])).catch(() => NaN)
  const elapsed = (Date.now() - sampledAt) / 1000
  const restart = (await tail(join(paths.logs, 'restart.log'))).filter((line) => /restart (requested|completed|failed)/i.test(line)).slice(-12)
  const services: ServiceDiagnostic[] = await Promise.all(entries.map(async (entry, index) => {
    const current = entry.pid ? await stat(entry.pid) : null
    const same = current && first[index] && current.start === first[index]!.start && current.state !== 'Z'
    let logs = await tail(entry.log)
    if (entry.id === 'web') logs = [...logs, ...await tail(join(paths.logs, 'admin.log'))].slice(-60)
    if (entry.id === 'ai') logs = logs.filter((line) => /NativeInference|llama-server/i.test(line))
    if (entry.id === 'copyparty') logs = logs.filter((line) => /copyparty/i.test(line))
    if (typeof entry.error === 'string') {
      const messages = entry.error.split(/\r?\n/).map(sanitizeDiagnosticLine).filter((line): line is string => Boolean(line))
      logs = [...logs, ...messages].slice(-60)
    }
    return {
      id: entry.id, name: entry.name,
      status: entry.error ? 'error' : entry.pid ? (current?.state === 'Z' ? 'error' : 'running') : 'stopped',
      uptimeSeconds: same && clock && Number.isFinite(uptime) ? Math.max(0, Math.floor(uptime - current.start / clock.ticks))
        : entry.id === 'web' ? Math.floor(process.uptime()) : null,
      cpuPercent: same && clock && elapsed > 0 ? Math.max(0, Math.round((current.ticks - first[index]!.ticks) / clock.ticks / elapsed * 1000) / 10) : null,
      memoryBytes: same && clock ? current.rss * clock.page : entry.id === 'web' ? process.memoryUsage().rss : null,
      recovery: entry.recovery, logs,
      history: [...(entry.id === 'web' || entry.id === 'worker' || entry.id === 'redis' ? restart : []), ...(entry.events ?? [])],
    }
  }))
  const [bootEntry, watchdog, capacity, storage] = await Promise.all([
    access(join(homedir(), '.termux', 'boot', 'offgrid')).then(() => true, () => false),
    recordedPid(join(paths.root, 'run/core/watchdog.pid')).then(Boolean),
    statfs(paths.root).then(info => info.bavail * info.bsize, () => null),
    storageLocations.snapshot({ readOnly: true }).catch(() => null),
  ])
  return { capturedAt: new Date().toISOString(), services, readiness: {
    bootEntry, watchdog, availableBytes: capacity, batteryOptimization: 'unverified',
    removable: (storage?.locations ?? []).filter(item => item.kind === 'removable')
      .map(({ id, label, state }) => ({ id, label, state })),
  } }
}
