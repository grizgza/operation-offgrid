import { kiwixStatus, runKiwix, supportsNativeKiwix } from '#services/native_kiwix'
import { SERVICE_NAMES } from '../../constants/service_names.js'
import { isDocker } from '#config/runtime'
import type { DockerService } from '#services/docker_service'
import { NativeInferenceService } from '#services/native_inference_service'
import KVStore from '#models/kv_store'
import { nativeCopyparty } from '#services/native_copyparty_service'
import { nativeKolibri } from '#services/native_kolibri_service'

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

async function remoteInferenceConfigured() {
  try { return Boolean(await KVStore.getValue('ai.remoteOllamaUrl')) }
  catch { return false }
}

async function nativeAction(name: string, action: 'install' | 'start' | 'stop' | 'restart' | 'update'): Promise<Result> {
  if (name === SERVICE_NAMES.KOLIBRI) {
    if (action === 'install' || action === 'update') return { success: false, message: 'Manage the verified Kolibri runtime in Settings → Apps.' }
    try {
      await nativeKolibri[action]()
      return { success: true, message: 'Kolibri ' + action + ' complete' }
    } catch (error) { return { success: false, message: error instanceof Error ? error.message : 'Kolibri action failed' } }
  }
  if (name === SERVICE_NAMES.OLLAMA) {
    if (await remoteInferenceConfigured()) return { success: false, message: 'The configured remote AI backend is controlled by its host.' }
    if (action === 'install' || action === 'update') return { success: false, message: 'Install llama.cpp using the platform package manager; model downloads are not managed here.' }
    try {
      const inference = NativeInferenceService.instance()
      if (action === 'stop') await inference.shutdown()
      else if (action === 'restart') await inference.restart()
      else await inference.startConfigured()
      return { success: true, message: `Native llama.cpp ${action} complete` }
    } catch (error) { return { success: false, message: error instanceof Error ? error.message : 'Native inference action failed' } }
  }
  if (name === SERVICE_NAMES.FILE_SHARING && isDocker) return { success: false, message: 'Copyparty is available only in the native Termux backend.' }
  if (name === SERVICE_NAMES.FILE_SHARING) {
    try {
      if (action === 'install') await nativeCopyparty.install()
      else if (action === 'update') await nativeCopyparty.update()
      else if (action === 'stop') await nativeCopyparty.stop()
      else if (action === 'restart') await nativeCopyparty.restart()
      else await nativeCopyparty.start()
      return { success: true, message: `Copyparty ${action} complete` }
    } catch (error) { return { success: false, message: error instanceof Error ? error.message : 'Copyparty action failed' } }
  }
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
  status: async () => {
    const result: Status[] = []
    if (supportsNativeKiwix) result.push({ service_name: SERVICE_NAMES.KIWIX, status: await kiwixStatus() })
    if (await remoteInferenceConfigured()) result.push({ service_name: SERVICE_NAMES.OLLAMA, status: 'remote' })
    else {
      const status = await NativeInferenceService.instance().status()
      if (status.available) result.push({ service_name: SERVICE_NAMES.OLLAMA, status: status.running ? (await NativeInferenceService.instance().health()) : 'stopped' })
    }
    const fileSharing = await nativeCopyparty.status()
    result.push({ service_name: SERVICE_NAMES.FILE_SHARING, status: fileSharing.installed ? fileSharing.status === 'running' ? 'running' : fileSharing.status === 'failed' ? 'failed' : 'stopped' : 'not-installed' })
    const kolibri = await nativeKolibri.status()
    result.push({ service_name: SERVICE_NAMES.KOLIBRI, status: kolibri.healthy ? 'running' : kolibri.installed ? 'stopped' : 'not-installed' })
    return result
  },
  health: async (name) => name === SERVICE_NAMES.KOLIBRI ? ((await nativeKolibri.status()).healthy ? 'running' : 'stopped') : name === SERVICE_NAMES.KIWIX ? kiwixStatus() : name === SERVICE_NAMES.OLLAMA ? ((await remoteInferenceConfigured()) ? 'remote' : NativeInferenceService.instance().health()) : name === SERVICE_NAMES.FILE_SHARING ? (await nativeCopyparty.status()).status : 'unsupported',
  version: (name) => nativeDetail(name, 'version'),
  update: (name) => nativeAction(name, 'update'),
  logs: (name) => nativeDetail(name, 'logs'),
  resources: (name) => nativeDetail(name, 'resources'),
}

function nativeDetail(name: string, action: 'version' | 'logs' | 'resources') {
  if (name === SERVICE_NAMES.KOLIBRI) {
    return nativeKolibri.status().then((status) => action === 'version' ? status.version :
      action === 'logs' ? status.error : JSON.stringify({ running: status.running, locationId: status.locationId }))
  }
  if (name === SERVICE_NAMES.FILE_SHARING) {
    return nativeCopyparty.status().then((status) => action === 'version' ? status.version : action === 'logs' ? status.error : JSON.stringify({ port: status.port, storagePath: status.storagePath, enabled: status.enabled, running: status.status === 'running' }))
  }
  if (name === SERVICE_NAMES.OLLAMA) {
    const service = NativeInferenceService.instance()
    if (action === 'version') return service.version().catch(() => null)
    if (action === 'logs') return service.status().then((status) => status.error)
    return service.status().then((status) => JSON.stringify({ host: status.host, port: status.port, model: status.model, running: status.running }))
  }
  return name === SERVICE_NAMES.KIWIX && supportsNativeKiwix ? runKiwix(action).catch(() => null) : Promise.resolve(null)
}

export function resolveServiceManager(docker: DockerService): ServiceManager {
  if (!isDocker) return native

  return {
    install: (name) => name === SERVICE_NAMES.FILE_SHARING ? Promise.resolve({ success: false, message: 'Copyparty is available only in the native Termux backend.' }) : docker.createContainerPreflight(name),
    control: (name, action) => name === SERVICE_NAMES.FILE_SHARING ? Promise.resolve({ success: false, message: 'Copyparty is available only in the native Termux backend.' }) : docker.affectContainer(name, action),
    status: async () => (await docker.getServicesStatus()).filter((service) => service.service_name !== SERVICE_NAMES.FILE_SHARING),
    async health(name) {
      if (name === SERVICE_NAMES.FILE_SHARING) return 'unsupported'
      const { State } = await docker.docker.getContainer(name).inspect()
      return State.Health?.Status ?? State.Status
    },
    async version(name) {
      if (name === SERVICE_NAMES.FILE_SHARING) return null
      const { Config } = await docker.docker.getContainer(name).inspect()
      return Config.Image
    },
    update: (name, version) => name === SERVICE_NAMES.FILE_SHARING ? Promise.resolve({ success: false, message: 'Copyparty is available only in the native Termux backend.' }) : docker.updateContainer(name, version),
    async logs(name) {
      if (name === SERVICE_NAMES.FILE_SHARING) return null
      const output = await docker.docker.getContainer(name).logs({ stdout: true, stderr: true, tail: 200 })
      return output.toString()
    },
    resources: (name) => name === SERVICE_NAMES.FILE_SHARING ? Promise.resolve(null) : docker.docker.getContainer(name).stats({ stream: false }),
  }
}
