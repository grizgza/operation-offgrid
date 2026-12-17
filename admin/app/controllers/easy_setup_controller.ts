import { SystemService } from '#services/system_service'
import { ZimService } from '#services/zim_service'
import { CollectionManifestService } from '#services/collection_manifest_service'
import { storageLocations } from '#services/storage_locations'
import { nativeDocuments } from '#services/native_documents_service'
import { nativeTranslation } from '#services/native_translation_service'
import { nativeKolibri } from '#services/native_kolibri_service'
import { isDocker } from '#config/runtime'
import KVStore from '#models/kv_store'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class EasySetupController {
  constructor(
    private systemService: SystemService,
    private zimService: ZimService
  ) {}

  async index({ inertia }: HttpContext) {
    const [services, remoteOllamaUrl, storage, documents, translation, education] = await Promise.all([
      this.systemService.getServices({ installedOnly: false }),
      KVStore.getValue('ai.remoteOllamaUrl'),
      storageLocations.snapshot(),
      nativeDocuments.status(),
      nativeTranslation.status(),
      nativeKolibri.status(),
    ])
    return inertia.render('easy-setup/index', {
      system: {
        services: services,
        remoteOllamaUrl: remoteOllamaUrl ?? '',
        native: !isDocker,
        storage: {
          volumes: storage.volumes,
          assignments: storage.assignments,
          directories: storage.directories.map(({ path: _path, ...directory }) => directory),
        },
        documents: { total: documents.total, available: documents.available },
        translation: {
          engine: translation.engine,
          directionCount: translation.directions.length,
          installedDirections: translation.directions.filter((direction) => direction.installed).length,
        },
        education: {
          supported: education.supported,
          installed: education.installed,
          running: education.running,
        },
      },
    })
  }

  async complete({ inertia }: HttpContext) {
    return inertia.render('easy-setup/complete')
  }

  async listCuratedCategories({}: HttpContext) {
    return await this.zimService.listCuratedCategories()
  }

  async refreshManifests({}: HttpContext) {
    const manifestService = new CollectionManifestService()
    const [zim, maps, wiki] = await Promise.all([
      manifestService.refreshSpec('zim_categories'),
      manifestService.refreshSpec('maps'),
      manifestService.refreshSpec('wikipedia'),
    ])
    const results = { zim_categories: zim, maps, wikipedia: wiki }
    return {
      success: Object.values(results).every((result) => result.available),
      changed: { zim_categories: zim.changed, maps: maps.changed, wikipedia: wiki.changed },
      unavailable: Object.entries(results).filter(([, result]) => !result.available).map(([name]) => name),
    }
  }
}
