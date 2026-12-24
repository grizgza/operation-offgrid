export type ServiceDiagnostic = {
  id: string
  name: string
  status: 'running' | 'stopped' | 'error' | 'unknown'
  uptimeSeconds: number | null
  cpuPercent: number | null
  memoryBytes: number | null
  recovery: string
  logs: string[]
  history: string[]
}

export type ServiceDiagnostics = {
  capturedAt: string
  services: ServiceDiagnostic[]
  readiness?: {
    bootEntry: boolean
    watchdog: boolean
    availableBytes: number | null
    batteryOptimization: 'unverified'
    removable: { id: string; label: string; state: string }[]
  }
}
