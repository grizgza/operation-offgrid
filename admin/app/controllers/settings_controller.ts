import { nativeKolibri } from '#services/native_kolibri_service'
import KVStore from '#models/kv_store'
import { BenchmarkService } from '#services/benchmark_service'
import { MapService } from '#services/map_service'
import { OllamaService } from '#services/ollama_service'
import { SystemService } from '#services/system_service'
import { getSettingSchema, updateSettingSchema } from '#validators/settings'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { activeAccessInfo, coreInstanceId, coreRestartAvailability, restartNeedsApply } from '#services/core_restart_service'
import { boundToLan, configuredLan } from '#services/access_network'
import { readAccessSettings } from '#services/local_credentials'
import { isDocker, paths } from '#config/runtime'
import { NativeInferenceService } from '#services/native_inference_service'
import { customServiceCards } from '#services/custom_service_cards'
import { detectedLanIpv4 } from '#services/lan_interface'
import type CustomServiceCard from '#models/custom_service_card'
import { storageLocations } from '#services/storage_locations'
import { nativeCopyparty } from '#services/native_copyparty_service'
import { dashboardCardOrder, visibleDashboardCards } from '#services/dashboard_card_order_service'
import { nativeTranslation } from '#services/native_translation_service'
import { nativeDocuments } from '#services/native_documents_service'
import { applicationUpdateStatus } from '#services/application_update_status_service'
import { applicationUpdateBackend } from '#services/application_update_backend_service'

function publicStorageState(state: Awaited<ReturnType<typeof storageLocations.snapshot>>) {
  return {
    ...state,
    locations: state.locations.map(({ path: _path, ...item }) => item),
    directories: state.directories.map(({ path: _path, ...item }) => item),
    romDirectories: state.romDirectories.map(({ path: _path, ...item }) => item),
    authorizedRoots: state.authorizedRoots.map(({ path: _path, ...item }) => item),
  }
}

@inject()
export default class SettingsController {
  constructor(
    private systemService: SystemService,
    private mapService: MapService,
    private benchmarkService: BenchmarkService,
    private ollamaService: OllamaService
  ) {}

  async serviceLogs({ inertia }: HttpContext) {
    return inertia.render('settings/service-logs')
  }

  async system({ inertia }: HttpContext) {
    const [systemInfo, access] = await Promise.all([this.systemService.getSystemInfo(), readAccessSettings()])
    const network = activeAccessInfo()
    return inertia.render('settings/system', {
      system: {
        info: systemInfo,
        controls: {
          ...network,
          instanceId: coreInstanceId,
          restartRequired: restartNeedsApply(configuredLan(access.lanEnabled), boundToLan()),
          availability: coreRestartAvailability(),
        },
      },
    })
  }

  async apps({ inertia }: HttpContext) {
    const [services, translation, documents, kolibri] = await Promise.all([this.systemService.getServices({ installedOnly: false }), nativeTranslation.status(), nativeDocuments.status(), nativeKolibri.status()])
    return inertia.render('settings/apps', {
      system: {
        services,
        translation,
        documents,
        kolibri,
      },
    })
  }

  async storage({ inertia }: HttpContext) {
    const [view, access] = await Promise.all([storageLocations.snapshot(), readAccessSettings()])
    return inertia.render('settings/storage', { ...publicStorageState(view), lanEnabled: access.lanEnabled, authEnabled: access.authEnabled })
  }

  async updateStorage({ request, response }: HttpContext) {
    try {
      const state = publicStorageState(
        await storageLocations.setAssignments(
          request.input('assignments'),
          request.input('confirmedCreation') === true
        )
      )
      const status = await nativeCopyparty.status()
      if (status.enabled && status.installed) await nativeCopyparty.restart()
      return { ...state, fileSharingRestarted: status.enabled && status.installed }
    } catch (cause) {
      return response.badRequest({
        error: cause instanceof Error ? cause.message : 'Storage configuration could not be saved.',
      })
    }
  }

  async initializeStorageFolders({ request, response }: HttpContext) {
    try {
      const body = request.body()
      const state = await storageLocations.initializeFolders({
        locationId: body.locationId,
        categories: body.categories,
        confirmed: body.confirmed,
        useForCategories: body.useForCategories,
      })
      return publicStorageState(state)
    } catch (cause) {
      return response.badRequest({
        error:
          cause instanceof Error
            ? cause.message
            : 'Folder initialization failed. Some folders may already have been created.',
      })
    }
  }

  async browseStorageDirectories({ request, response }: HttpContext) {
    try {
      return await storageLocations.browseDirectories(request.input('locationId'), request.input('path', ''), request.input('area') === 'managed' ? 'managed' : 'volume')
    } catch (cause) {
      return response.badRequest({ error: cause instanceof Error ? cause.message : 'This storage location could not be browsed.' })
    }
  }

  async assignStorageDirectory({ request, response }: HttpContext) {
    try {
      const state = await storageLocations.assignContentDirectory({
        category: request.input('category'), locationId: request.input('locationId'),
        relativePath: request.input('relativePath'), label: request.input('label'), area: request.input('area') === 'managed' ? 'managed' : 'volume',
      })
      return publicStorageState(state)
    } catch (cause) {
      return response.badRequest({ error: cause instanceof Error ? cause.message : 'The content folder could not be assigned.' })
    }
  }

  async authorizeStorageDirectory({ request, response }: HttpContext) {
    try {
      const body = request.body()
      if (body.confirmed !== true) return response.badRequest({ error: 'Confirm the shared-storage access warning before authorizing this folder.' })
      const state = await storageLocations.authorizeDirectory({
        locationId: body.locationId, relativePath: body.relativePath, label: body.label, area: body.area === 'managed' ? 'managed' : 'volume',
      })
      return publicStorageState(state)
    } catch (cause) {
      return response.badRequest({ error: cause instanceof Error ? cause.message : 'The shared folder could not be authorized.' })
    }
  }

  async revokeStorageAuthorization({ request, response }: HttpContext) {
    try {
      const body = request.body()
      if (body.confirmed !== true) return response.badRequest({ error: 'Confirm that you want to revoke this additional shared folder.' })
      return publicStorageState(await storageLocations.revokeAdditionalAuthorization(body.fileManagerId, true))
    } catch (cause) {
      return response.badRequest({ error: cause instanceof Error ? cause.message : 'The shared folder authorization could not be revoked.' })
    }
  }

  async legal({ inertia }: HttpContext) {
    return inertia.render('settings/legal', { appVersion: SystemService.getAppVersion() })
  }

  async support({ inertia }: HttpContext) {
    return inertia.render('settings/support')
  }

  async customServiceCards({ inertia }: HttpContext) {
    const [cards, detectedLanIp, services] = await Promise.all([
      customServiceCards.list(), detectedLanIpv4(), this.systemService.getServices({ installedOnly: true }),
    ])
    const orderedKeys = await dashboardCardOrder.synchronize(visibleDashboardCards(services, cards))
    return inertia.render('settings/service-cards', {
      cards: cards.map((card: CustomServiceCard) => customServiceCards.publicCard(card)),
      detectedLanIp,
      services,
      orderedKeys,
    })
  }

  async maps({ inertia }: HttpContext) {
    const [baseAssetsExist, protomapsAssetsExist, regionFiles] = await Promise.all([
      this.mapService.checkBaseAssetsExist(),
      this.mapService.checkProtomapsAssetsExist(),
      this.mapService.listRegions(),
    ])
    return inertia.render('settings/maps', {
      maps: {
        baseAssetsExist,
        protomapsAssetsExist,
        regionFiles: regionFiles.files,
        capacity: regionFiles.capacity,
      },
    })
  }

  async models({ inertia }: HttpContext) {
    const nativeMode = !isDocker && await this.ollamaService.isNativeMode()
    const availableModels = nativeMode ? null : await this.ollamaService.getAvailableModels({
      sort: 'pulls',
      recommendedOnly: false,
      query: null,
      limit: 15,
    })
    const installedModels = await this.ollamaService.getModels().catch(() => [])
    const chatSuggestionsEnabled = await KVStore.getValue('chat.suggestionsEnabled')
    const aiAssistantCustomName = await KVStore.getValue('ai.assistantCustomName')
    const remoteOllamaUrl = await KVStore.getValue('ai.remoteOllamaUrl')
    const ollamaFlashAttention = await KVStore.getValue('ai.ollamaFlashAttention')
    const [nativeModel, nativeEmbeddingModel, nativeContext, nativeThreads, nativeIdleSeconds, nativeMemoryReserveMb, nativeStatus, nativeManagement] = await Promise.all([
      KVStore.getValue('ai.nativeModel'), KVStore.getValue('ai.nativeEmbeddingModel'), KVStore.getValue('ai.nativeContext'),
      KVStore.getValue('ai.nativeThreads'), KVStore.getValue('ai.nativeIdleSeconds'), KVStore.getValue('ai.nativeMemoryReserveMb'),
      nativeMode ? NativeInferenceService.instance().status() : Promise.resolve(null),
      nativeMode ? (await import('#services/native_model_manager_service')).NativeModelManagerService.instance().snapshot() : Promise.resolve(null),
    ])
    return inertia.render('settings/models', {
      models: {
        availableModels: availableModels?.models || [],
        installedModels: installedModels || [],
        settings: {
          chatSuggestionsEnabled: chatSuggestionsEnabled ?? false,
          aiAssistantCustomName: aiAssistantCustomName ?? '',
          remoteOllamaUrl: remoteOllamaUrl ?? '',
          ollamaFlashAttention: ollamaFlashAttention ?? true,
          nativeMode,
          nativeModel: nativeModel ?? 'qwen2.5-1.5b-instruct-q4_k_m.gguf',
          nativeEmbeddingModel: nativeEmbeddingModel ?? 'nomic-embed-text-v1.5.Q4_K_M.gguf',
          nativeContext: nativeContext ?? 512,
          nativeThreads: nativeThreads ?? 1,
          nativeIdleSeconds: nativeIdleSeconds ?? 300,
          nativeMemoryReserveMb: nativeMemoryReserveMb ?? 512,
          nativeModelsPath: paths.models,
          nativeStatus,
        },
        nativeManagement,
      },
    })
  }

  async update({ inertia }: HttpContext) {
    const updateInfo = await this.systemService.checkLatestVersion()
    return inertia.render('settings/update', {
      system: {
        updateAvailable: updateInfo.updateAvailable,
        latestVersion: updateInfo.latestVersion,
        currentVersion: updateInfo.currentVersion,
      },
    })
  }

  async applicationUpdates({ inertia }: HttpContext) {
    const updates = await applicationUpdateStatus.snapshot()
    const capability = await applicationUpdateBackend.capability()
    return inertia.render('settings/application-updates', {
      updates: {
        ...updates,
        runtime: {
          ...updates.runtime,
          supported: capability.eligible,
          kind: capability.kind,
          label: capability.eligible ? 'Isolated update test runtime' : updates.runtime.label,
          explanation: capability.reason ?? 'Browser update operations are enabled only for this positively identified disposable test runtime.',
          runtimeId: capability.runtimeId,
          revision: capability.revision,
        },
        readiness: {
          state: capability.eligible ? 'eligible-test-runtime' : 'blocked',
          ready: capability.eligible,
          blockers: capability.eligible ? [] : [capability.reason ?? 'Runtime is not eligible for update testing.'],
        },
        signingTrust: capability.signingTrust,
        authorizationMode: capability.authorizationMode,
        controls: { packageSelectionEnabled: capability.eligible, validationEnabled: capability.eligible,
          activationEnabled: capability.eligible, recoveryEnabled: false },
        mutationRoutesAvailable: capability.eligible,
      },
      developmentPreviewAllowed: process.env.NODE_ENV === 'development',
    })
  }

  async zim({ inertia }: HttpContext) {
    return inertia.render('settings/zim/index')
  }

  async zimRemote({ inertia }: HttpContext) {
    return inertia.render('settings/zim/remote-explorer')
  }

  async benchmark({ inertia }: HttpContext) {
    const latestResult = await this.benchmarkService.getLatestResult()
    const status = this.benchmarkService.getStatus()
    return inertia.render('settings/benchmark', {
      benchmark: {
        latestResult,
        status: status.status,
        currentBenchmarkId: status.benchmarkId,
      },
    })
  }

  async getSetting({ request, response }: HttpContext) {
    const { key } = await getSettingSchema.validate({ key: request.qs().key });
    const value = await KVStore.getValue(key);
    return response.status(200).send({ key, value });
  }

  async updateSetting({ request, response }: HttpContext) {
    const reqData = await request.validateUsing(updateSettingSchema)
    if ((reqData.key === 'ai.nativeModel' || reqData.key === 'ai.nativeEmbeddingModel') && reqData.value !== undefined && reqData.value !== '' &&
      (typeof reqData.value !== 'string' || !/^[A-Za-z0-9_.+-]+\.gguf$/i.test(reqData.value))) {
      return response.status(400).send({ success: false, message: 'The native model setting must be a GGUF filename without a directory path.' })
    }
    const nativeNumberLimits: Partial<Record<string, [number, number]>> = {
      'ai.nativeContext': [128, 32768], 'ai.nativeThreads': [1, 64],
      'ai.nativeIdleSeconds': [0, 86400], 'ai.nativeMemoryReserveMb': [128, 65536],
    }
    const limits = nativeNumberLimits[reqData.key]
    if (limits && (typeof reqData.value !== 'number' || !Number.isInteger(reqData.value) || reqData.value < limits[0] || reqData.value > limits[1])) {
      return response.status(400).send({ success: false, message: `The ${reqData.key} setting must be an integer between ${limits[0]} and ${limits[1]}.` })
    }
    await this.systemService.updateSetting(reqData.key, reqData.value)
    return response.status(200).send({ success: true, message: 'Setting updated successfully' })
  }
}
