/** Kolibri's wheel metadata uses PEP 440 spelling for beta releases. */
export const KOLIBRI_PACKAGE_VERSION = '0.20.0b1'
export const KOLIBRI_VERSION = '0.20.0-beta1'
export const KOLIBRI_PIP_PRERELEASE_OPTIONS = ['--pre'] as const
export const KOLIBRI_PIP_VERIFIED_WHEEL_OPTIONS = ['--pre', '--no-index', '--no-deps', '--require-hashes', '--only-binary=:all:'] as const
export const KOLIBRI_WHEEL_FILENAME = 'kolibri-0.20.0b1-py3-none-any.whl'
export const KOLIBRI_WHEEL_SHA256 = 'd11b0839a882be02c69529d774493d190d1f406e821c3357ca6ca9bb2792bb9c'

export function extractKolibriPackageVersion(metadata: string): string | null {
  const match = metadata.match(/^Version:\s*(\S+)\s*$/im)
  return match?.[1] ?? null
}

export function formatKolibriVersion(version: string): string {
  return version.replace(/^(\d+\.\d+\.\d+)b(\d+)$/i, '$1-beta$2')
}

export function retainKolibriRollbackEnvironment<T extends { environment: string | null; rollbackEnvironment?: string | null }>(
  config: T,
  nextEnvironment: string,
): T {
  return {
    ...config,
    rollbackEnvironment: config.rollbackEnvironment ?? config.environment ?? null,
    environment: nextEnvironment,
  }
}
