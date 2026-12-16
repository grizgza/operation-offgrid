/** Kolibri's wheel metadata uses PEP 440 spelling for beta releases. */
export const KOLIBRI_PACKAGE_VERSION = '0.20.0b1'
export const KOLIBRI_VERSION = '0.20.0-beta1'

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
    rollbackEnvironment: config.environment ?? config.rollbackEnvironment ?? null,
    environment: nextEnvironment,
  }
}
