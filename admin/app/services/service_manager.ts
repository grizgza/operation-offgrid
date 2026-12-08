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

const unavailable = async () => ({ success: false, message: nativeServiceMessage })
const native: ServiceManager = {
  install: unavailable,
  control: unavailable,
  status: async () => [],
  health: async () => 'unsupported',
  version: async () => null,
  update: unavailable,
  logs: async () => null,
  resources: async () => null,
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
