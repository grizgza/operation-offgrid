export type DashboardStatus = {
  label: string
  tone: 'success' | 'warning' | 'danger' | 'neutral'
}

/** Converts only backend-reported service state into user-facing status. */
export function dashboardStatus(status: string | null | undefined): DashboardStatus {
  switch ((status ?? '').trim().toLowerCase()) {
    case 'running':
    case 'healthy':
    case 'ready':
      return { label: 'Operational', tone: 'success' }
    case 'starting':
    case 'installing':
    case 'restarting':
    case 'created':
      return { label: 'Starting', tone: 'warning' }
    case 'checking':
      return { label: 'Checking', tone: 'warning' }
    case 'online':
      return { label: 'Online', tone: 'success' }
    case 'stopped':
    case 'exited':
    case 'paused':
      return { label: 'Stopped', tone: 'neutral' }
    case 'offline':
      return { label: 'Offline', tone: 'warning' }
    case 'authentication_required':
      return { label: 'Authentication required', tone: 'warning' }
    case 'failed':
    case 'error':
    case 'dead':
    case 'unhealthy':
      return { label: 'Error', tone: 'danger' }
    case 'not-installed':
      return { label: 'Not installed', tone: 'neutral' }
    case 'unavailable':
    case 'unsupported':
      return { label: 'Unavailable', tone: 'neutral' }
    case 'remote':
      return { label: 'Configured remotely', tone: 'neutral' }
    case 'not-checked':
      return { label: 'Not checked', tone: 'neutral' }
    case 'read-only':
      return { label: 'Read-only storage', tone: 'warning' }
    case 'storage-unavailable':
      return { label: 'Storage unavailable', tone: 'warning' }
    case 'setup-required':
      return { label: 'Setup required', tone: 'warning' }
    case 'available-offline':
      return { label: 'Available offline', tone: 'success' }
    default:
      return { label: 'Unknown', tone: 'neutral' }
  }
}
