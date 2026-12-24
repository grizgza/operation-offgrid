import { dirname, isAbsolute, join, resolve } from 'node:path'

/** Construct a read-only trust review from host configuration, never request input. */
export function productionReviewArgs(input: {
  platform: string; arch: string; prefix?: string; root: string; environmentFile?: string
  source: string; pid: number; signer?: string; adapter: string; packageReview?: boolean
}): string[] | null {
  const { platform, arch, prefix, root, environmentFile, source, pid, signer, adapter } = input
  if (platform !== 'android' || arch !== 'arm64' || !prefix || !isAbsolute(prefix) ||
      !signer || !/^offgrid-prod-[a-z0-9][a-z0-9-]{2,47}$/.test(signer) ||
      !environmentFile || !isAbsolute(adapter) || !isAbsolute(source) || !Number.isSafeInteger(pid) || pid <= 1) return null
  const home = join(dirname(prefix), 'home')
  if (prefix !== join(dirname(prefix), 'usr') || root !== join(home, 'nomad-m2b') ||
      environmentFile !== join(home, '.nomad_env') || resolve(source) !== source ||
      !source.startsWith(home + '/') || (source === root || source.startsWith(root + '/')) || !source.endsWith('/admin')) return null
  const args = [adapter, '--runtime-root', root, '--environment-file', environmentFile,
    '--termux-home', home, '--source-admin', source, '--supervisor-pid', String(pid), '--key-id', signer]
  if (input.packageReview) args.push('--package', join(root, 'update', 'incoming', 'production-review.tar.gz'))
  return args
}
