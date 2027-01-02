import { execFile, spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { applicationRoot, paths } from '#config/runtime'

const execute = promisify(execFile)
const prefix = process.env.PREFIX
const supported =
  process.platform === 'android' && process.arch === 'arm64' && !!prefix && isAbsolute(prefix)
const helper = join(applicationRoot, 'resources/native/emulatorjs/dependency.sh')
const messages: Record<string, string> = {
  'unsupported': 'The Termux package tools are unavailable.',
  'package-state':
    'Termux has unfinished package configuration. Use the Companion’s component repair workflow before retrying.',
  'broken-extractor':
    'The installed bsdtar could not run. Check Termux component health before retrying.',
  'repository':
    'The configured Termux repository or package index is unavailable. Connect to the internet and check the repository, then retry.',
  'unsafe-plan':
    'The package plan would change unrelated or installed packages. No installation was started.',
  'download':
    'The required packages could not be downloaded. Check connectivity and free space, then retry.',
  'changed-plan':
    'The package plan changed during download. No installation was started. Please retry.',
  'install': 'Package installation did not finish. Check Termux component health before retrying.',
}

export async function emulatorDependencyStatus(): Promise<'ready' | 'missing' | 'unavailable'> {
  if (!supported || !prefix) return 'unavailable'
  try {
    const { stdout } = await execute(join(prefix, 'bin/bash'), [helper, 'probe', prefix], {
      timeout: 5000,
    })
    return stdout.trim() === 'ready'
      ? 'ready'
      : stdout.trim() === 'missing'
        ? 'missing'
        : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

export async function provisionEmulatorDependency(onPhase: (phase: string) => void) {
  if (!supported || !prefix) throw new Error(messages.unsupported)
  const state = join(paths.root, 'run', 'emulatorjs-dependency')
  await mkdir(state, { recursive: true, mode: 0o700 })
  const bin = join(prefix, 'bin')
  await new Promise<void>((resolve, reject) => {
    // No request input is passed to the package manager or shell.
    const child = spawn(
      join(bin, 'flock'),
      ['-n', '--close', join(state, 'lock'), join(bin, 'bash'), helper, 'install', prefix, state],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    )
    let output = ''
    let errors = ''
    child.stdout.on('data', (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-4096)
      const lines = output.split('\n')
      output = lines.pop() ?? ''
      for (const line of lines) {
        const phase = /^phase=(planning|refreshing|downloading|installing|verifying)$/.exec(line)?.[1]
        if (phase) onPhase(phase)
      }
    })
    child.stderr.on('data', (chunk: Buffer) => {
      errors = (errors + chunk.toString()).slice(-4096)
    })
    child.on('error', () => reject(new Error(messages.unsupported)))
    child.on('close', (code) => {
      if (code === 0) return resolve()
      const reason = /^error=([a-z-]+)$/m.exec(errors)?.[1]
      reject(
        new Error(
          (reason && messages[reason]) ||
            'Another package operation may be active, or Termux could not complete setup. Check component health and retry.'
        )
      )
    })
  })
}
