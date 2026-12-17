import { randomBytes, randomUUID } from 'node:crypto'
import { open, mkdir, rm, appendFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { join, resolve } from 'node:path'
import { applicationRoot, paths } from '#config/runtime'
import env from '#start/env'
import { boundToLan, currentListenerAddress } from '#services/access_network'

export type CoreRestartAvailability = { supported: boolean; reason?: string }

export function coreRestartAvailability(platform = process.platform, prefix = process.env.PREFIX): CoreRestartAvailability {
  if (platform !== 'android' || !prefix) return { supported: false, reason: 'Restart is available from the managed Termux installation.' }
  return { supported: true }
}

export const coreInstanceId = randomUUID()

export function listeningAddress(serverAddress: ReturnType<import('node:http').Server['address']>) {
  if (!serverAddress || typeof serverAddress === 'string') return 'Unavailable'
  const address = serverAddress.address.includes(':') ? `[${serverAddress.address}]` : serverAddress.address
  return `http://${address}:${serverAddress.port}`
}

export function restartNeedsApply(savedLan: boolean, activeLan: boolean) {
  return savedLan !== activeLan
}

export async function createRestartReservation(runDir: string, token: string) {
  await mkdir(runDir, { recursive: true, mode: 0o700 })
  const reservation = join(runDir, 'restart.request')
  const handle = await open(reservation, 'wx', 0o600).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'EEXIST') throw new Error('A restart is already in progress.')
    throw error
  })
  try {
    await handle.writeFile(token)
  } catch (error) {
    await handle.close()
    await rm(reservation, { force: true })
    throw error
  }
  await handle.close()
  return reservation
}

export async function requestCoreRestart() {
  const availability = coreRestartAvailability()
  if (!availability.supported) throw new Error(availability.reason)
  const home = paths.root
  const runDir = join(home, 'run', 'core')
  const token = randomBytes(24).toString('hex')
  const reservation = await createRestartReservation(runDir, token)

  const prefix = process.env.PREFIX!
  const shell = join(prefix, 'bin', 'bash')
  const configuredSupervisor = env.get('NOMAD_SUPERVISOR_PATH')
  const sourceSupervisor = resolve(applicationRoot, '../../install/termux_core.sh')
  const script = configuredSupervisor || sourceSupervisor
  const envFile = process.env.NOMAD_ENV_FILE || join(process.env.HOME || '', '.nomad_env')
  let child: ReturnType<typeof spawn>
  try {
    child = spawn(shell, [script, 'restart', token], {
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, NOMAD_HOME: home, NOMAD_ENV_FILE: envFile },
    })
  } catch (error) {
    await rm(reservation, { force: true })
    await appendFile(join(paths.logs, 'restart.log'), `[launch error] ${error instanceof Error ? error.message : String(error)}\n`, { mode: 0o600 })
    throw new Error('Could not launch the detached restart helper.')
  }
  child.once('error', async (error) => {
    await rm(reservation, { force: true })
    await appendFile(join(paths.logs, 'restart.log'), `[launch error] ${error.message}\n`, { mode: 0o600 }).catch(() => {})
  })
  child.unref()
  return { accepted: true }
}

export function activeAccessInfo() {
  const address = currentListenerAddress()
  const lan = boundToLan()
  return {
    listeningAddress: listeningAddress(address),
    activeLan: lan,
    lanStatus: lan ? 'LAN access enabled' : 'Localhost only',
    restartRequired: false,
    restartLogPath: join(paths.logs, 'restart.log'),
    localAccessAddress: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : env.get('PORT', 8080)}`,
  }
}
