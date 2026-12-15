export type KiwixLibraryState = 'ready' | 'empty' | 'stopped' | 'not-installed' | 'unavailable'

export function kiwixLibraryState(status: string, archiveCount?: number): KiwixLibraryState {
  if (status === 'not-installed') return 'not-installed'
  if (status === 'stopped') return 'stopped'
  if (status !== 'running' || archiveCount === undefined) return 'unavailable'
  return archiveCount > 0 ? 'ready' : 'empty'
}
