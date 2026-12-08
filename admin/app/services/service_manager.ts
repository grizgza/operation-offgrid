import { kiwixStatus, runKiwix, supportsNativeKiwix } from '#services/native_kiwix'
import { SERVICE_NAMES } from '../../constants/service_names.js'
import { isDocker } from '#config/runtime'
import type { DockerService } from '#services/docker_service'

export const nativeServiceMessage = 'This service has no native Termux integration in this release.'
type Result = { success: boolean; message: string }
type Status = { service_name: string; status: string }

export interface ServiceManager {
  install(name: string): Promise<Result>
  control(name: string, action: 'start' | 'stop' | 'restart'): Promise<Result>
  status(): Promise<Status[]>
  health(name: string): Promise<string>
  version(name: string): Promise<string | null>
  update(name: string, version: string): Promise<Result>
  logs(name: string): Promise<string | null>
  resources(name: string): Promise<unknown>
}

async function nativeAction(name: string, action: 'install' | 'start' | 'stop' | 'restart' | 'update'): Promise<Result> {
  if (name !== SERVICE_NAMES.KIWIX || !supportsNativeKiwix) {
    return { success: false, message: nativeServiceMessage }
  }
  try {
    await runKiwix(action)
    return { success: true, message: `Kiwix ${action} complete` }
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : 'Kiwix action failed' }
  }
}

const native: ServiceManager = {
  install: (name) => nativeAction(name, 'install'),
  control: (name, action) => nativeAction(name, action),
  status: async () => supportsNativeKiwix ? [{ service_name: SERVICE_NAMES.KIWIX, status: await kiwixStatus() }] : [],
  health: async (name) => name === SERVICE_NAMES.KIWIX ? kiwixStatus() : 'unsupported',
  version: (name) => nativeDetail(name, 'version'),
  update: (name) => nativeAction(name, 'update'),
  logs: (name) => nativeDetail(name, 'logs'),
  resources: (name) => nativeDetail(name, 'resources'),
}

function nativeDetail(name: string, action: 'version' | 'logs' | 'resources') {
  return name === SERVICE_NAMES.KIWIX && supportsNativeKiwix ? runKiwix(action).catch(() => null) : Promise.resolve(null)
}

export function resolveServiceManager(docker: DockerService): ServiceManager {
  if (!isDocker) return native

  return {
    install: (name) => docker.createContainerPreflight(name),
    control: (name, action) => docker.affectContainer(name, action),
    status: () => docker.getServicesStatus(),
    async health(name) {
      const { State } = await docker.docker.getContainer(name).inspect()
      return State.Health?.Status ?? State.Status
    },
    async version(name) {
      const { Config } = await docker.docker.getContainer(name).inspect()
      return Config.Image
    },
    update: (name, version) => docker.updateContainer(name, version),
    async logs(name) {
      const output = await docker.docker.getContainer(name).logs({ stdout: true, stderr: true, tail: 200 })
      return output.toString()
    },
    resources: (name) => docker.docker.getContainer(name).stats({ stream: false }),
  }
}
