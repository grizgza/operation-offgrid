import NativeKolibriController from '#controllers/native_kolibri_controller'
import { middleware } from '#start/kernel'
import NativeKiwixController from '#controllers/native_kiwix_controller'
import NativeCyberChefController from '#controllers/native_cyberchef_controller'
import NativeEmulatorJSController from '#controllers/native_emulatorjs_controller'
import NativeFileSharingController from '#controllers/native_file_sharing_controller'
import NativeTranslationController from '#controllers/native_translation_controller'
import NativeDocumentsController from '#controllers/native_documents_controller'
import NativeNotesController from '#controllers/native_notes_controller'
import NativeFileManagerController from '#controllers/native_file_manager_controller'
import CustomServiceCardsController from '#controllers/custom_service_cards_controller'
import DashboardCardOrderController from '#controllers/dashboard_card_order_controller'
import db from '@adonisjs/lucid/services/db'
import { QueueService } from '#services/queue_service'
import AdminController from '#controllers/admin_controller'
/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/
import BenchmarkController from '#controllers/benchmark_controller'
import ChatsController from '#controllers/chats_controller'
import DocsController from '#controllers/docs_controller'
import DownloadsController from '#controllers/downloads_controller'
import EasySetupController from '#controllers/easy_setup_controller'
import HomeController from '#controllers/home_controller'
import MapsController from '#controllers/maps_controller'
import OllamaController from '#controllers/ollama_controller'
import RagController from '#controllers/rag_controller'
import SettingsController from '#controllers/settings_controller'
import BackupManagementController from '#controllers/backup_management_controller'
import SystemController from '#controllers/system_controller'
import CollectionUpdatesController from '#controllers/collection_updates_controller'
import ApplicationUpdatesController from '#controllers/application_updates_controller'
import ZimController from '#controllers/zim_controller'
import router from '@adonisjs/core/services/router'
import transmit from '@adonisjs/transmit/services/main'

transmit.registerRoutes()
router.get('/login', [AdminController, 'show'])
router.post('/login', [AdminController, 'login'])
router.get('/information-library', [NativeKiwixController, 'library'])
router.get('/api/application-updates/status', [ApplicationUpdatesController, 'status'])
router.post('/api/application-updates/authorization/challenges', [ApplicationUpdatesController, 'challenge'])
router.post('/api/application-updates/authorization/grants', [ApplicationUpdatesController, 'grant'])
router.put('/api/application-updates/packages', [ApplicationUpdatesController, 'upload'])
router.post('/api/application-updates/production/review', [ApplicationUpdatesController, 'reviewProduction'])
router.post('/api/application-updates/packages/:id/validate', [ApplicationUpdatesController, 'validate'])
router.post('/api/application-updates/transactions', [ApplicationUpdatesController, 'prepare'])
router.get('/api/application-updates/transactions/:id', [ApplicationUpdatesController, 'transaction'])
router.get('/api/application-updates/transactions/:id/recovery', [ApplicationUpdatesController, 'recovery'])
router.post('/api/application-updates/transactions/:id/activate', [ApplicationUpdatesController, 'activate'])
router.post('/api/application-updates/transactions/:id/cancel', [ApplicationUpdatesController, 'cancel'])
router.get('/kiwix-content', [NativeKiwixController, 'proxy'])
router.get('/kiwix-content/*', [NativeKiwixController, 'proxy'])
router.get('/settings/kiwix', [NativeKiwixController, 'page'])
router.get('/settings/service-cards', [SettingsController, 'customServiceCards'])
router.get('/settings/backup-recovery', [BackupManagementController, 'page'])
router.get('/api/backup-management', [BackupManagementController, 'status'])
router.post('/api/backup-management/destinations', [BackupManagementController, 'configureDestination'])
router.post('/api/backup-management/operations', [BackupManagementController, 'start'])
router.post('/api/backup-management/operations/:id/cancel', [BackupManagementController, 'cancel'])
router.post('/api/backup-management/import', [BackupManagementController, 'import'])
router.get('/api/backup-management/archives/:destination/:name', [BackupManagementController, 'export'])
router.get('/settings/storage', [SettingsController, 'storage'])
router.get('/api/storage/directories', [SettingsController, 'browseStorageDirectories'])
router.post('/api/storage/assign-directory', [SettingsController, 'assignStorageDirectory'])
router.post('/api/storage/authorize-directory', [SettingsController, 'authorizeStorageDirectory'])
router.post('/api/storage/revoke-authorization', [SettingsController, 'revokeStorageAuthorization'])
router.get('/settings/translation', [NativeTranslationController, 'page'])
router.get('/offline-translator', [NativeTranslationController, 'translator'])
router.get('/api/translation/status', [NativeTranslationController, 'status'])
router.get('/education', [NativeKolibriController, 'page'])
router.get('/settings/education', [NativeKolibriController, 'settings'])
router.get('/api/kolibri/authorize', [NativeKolibriController, 'authorize'])
router.get('/api/kolibri/status', [NativeKolibriController, 'status'])
router.post('/api/kolibri/action', [NativeKolibriController, 'action'])
router.get('/documents', [NativeDocumentsController, 'page'])
router.get('/files', [NativeFileManagerController, 'page'])
router.get('/api/file-manager/roots', [NativeFileManagerController, 'roots'])
router.get('/api/file-manager/list', [NativeFileManagerController, 'list'])
router.get('/api/file-manager/download', [NativeFileManagerController, 'download'])
router.post('/api/file-manager/folders', [NativeFileManagerController, 'createFolder'])
router.patch('/api/file-manager/rename', [NativeFileManagerController, 'rename'])
router.post('/api/file-manager/transfer', [NativeFileManagerController, 'transfer'])
router.delete('/api/file-manager/remove', [NativeFileManagerController, 'remove'])
router.put('/api/file-manager/upload', [NativeFileManagerController, 'upload'])
router.get('/notes', [NativeNotesController, 'page'])
router.get('/api/notes', [NativeNotesController, 'list'])
router.post('/api/notes/rescan', [NativeNotesController, 'rescan'])
router.post('/api/notes/reindex', [NativeNotesController, 'reindex'])
router.get('/api/notes/status', [NativeNotesController, 'status'])
router.post('/api/notes', [NativeNotesController, 'create'])
router.get('/api/notes/:id', [NativeNotesController, 'read'])
router.put('/api/notes/:id', [NativeNotesController, 'update'])
router.delete('/api/notes/:id', [NativeNotesController, 'remove'])
router.get('/documents/pdfjs/*', [NativeDocumentsController, 'pdfAsset'])
router.get('/documents/foliate/*', [NativeDocumentsController, 'foliateAsset'])
router.get('/api/documents/status', [NativeDocumentsController, 'status'])
router.get('/api/documents', [NativeDocumentsController, 'library'])
router.get('/api/documents/recent', [NativeDocumentsController, 'recent'])
router.post('/api/documents/rescan', [NativeDocumentsController, 'rescan'])
router.post('/api/documents/:id/open', [NativeDocumentsController, 'openDocument'])
router.put('/api/documents/:id/reading-state', [NativeDocumentsController, 'savePosition'])
router.delete('/api/documents/:id/reading-state', [NativeDocumentsController, 'clearPosition'])
router.get('/api/documents/:id/thumbnail', [NativeDocumentsController, 'thumbnail'])
router.post('/api/documents/:id/thumbnail', [NativeDocumentsController, 'saveThumbnail'])
router.get('/api/documents/:id/file', [NativeDocumentsController, 'file'])
router.get('/api/documents/:id/cover', [NativeDocumentsController, 'cover'])
router.get('/api/translation/storage', [NativeTranslationController, 'storage'])
router.post('/api/translation/engine', [NativeTranslationController, 'engineAction'])
router.post('/api/translation/packs/:direction/download', [NativeTranslationController, 'downloadPack'])
router.post('/api/translation/packs/:direction/remove', [NativeTranslationController, 'removePack'])
router.post('/api/translation/packs/import', [NativeTranslationController, 'importPack'])
router.get('/api/translation/packs/:direction/export', [NativeTranslationController, 'exportPack'])
router.get('/api/translation/packs/:direction/:type', [NativeTranslationController, 'packAsset'])
router.get('/api/translation/registry', [NativeTranslationController, 'registry'])
router.get('/api/translation/operations/:id', [NativeTranslationController, 'operation'])
router.post('/api/translation/operations/:id/cancel', [NativeTranslationController, 'cancel'])
router.get('/api/translation/engine/:version/*', [NativeTranslationController, 'asset'])
router.post('/api/storage', [SettingsController, 'updateStorage'])
router.post('/api/storage/initialize-folders', [
  () => import('#controllers/settings_controller'),
  'initializeStorageFolders',
])
router.get('/api/custom-service-cards', [CustomServiceCardsController, 'index'])
router.post('/api/custom-service-cards', [CustomServiceCardsController, 'create'])
router.put('/api/custom-service-cards/:id', [CustomServiceCardsController, 'update'])
router.delete('/api/custom-service-cards/:id', [CustomServiceCardsController, 'remove'])
router.post('/api/custom-service-cards/reorder', [CustomServiceCardsController, 'reorder'])
router.post('/api/custom-service-cards/:id/check-availability', [CustomServiceCardsController, 'checkAvailability'])
router.get('/api/custom-service-cards/:id/icon', [CustomServiceCardsController, 'icon'])
router.get('/api/dashboard-cards/order', [DashboardCardOrderController, 'index'])
router.post('/api/dashboard-cards/reorder', [DashboardCardOrderController, 'reorder'])
router.post('/api/dashboard-cards/reset', [DashboardCardOrderController, 'reset'])
router.get('/api/kiwix', [NativeKiwixController, 'info'])
router.post('/api/kiwix', [NativeKiwixController, 'change'])
router.get('/settings/cyberchef', [NativeCyberChefController, 'page'])
router.post('/api/cyberchef', [NativeCyberChefController, 'change'])
router.get('/cyberchef', [NativeCyberChefController, 'open'])
router.get('/cyberchef/*', [NativeCyberChefController, 'asset'])
router.get('/settings/emulatorjs', [NativeEmulatorJSController, 'settings'])
router.get('/api/emulatorjs', [NativeEmulatorJSController, 'info'])
router.post('/api/emulatorjs', [NativeEmulatorJSController, 'change'])
router.get('/api/emulatorjs/roms', [NativeEmulatorJSController, 'roms'])
router.get('/api/emulatorjs/library', [NativeEmulatorJSController, 'library'])
router.post('/api/emulatorjs/library/rescan', [NativeEmulatorJSController, 'rescan'])
router.post('/api/emulatorjs/library/settings', [NativeEmulatorJSController, 'librarySettings'])
router.post('/api/emulatorjs/library/:id', [NativeEmulatorJSController, 'libraryAction'])
router.get('/api/emulatorjs/artwork/job', [NativeEmulatorJSController, 'artworkJob'])
router.get('/api/emulatorjs/artwork/candidates/:id', [NativeEmulatorJSController, 'artworkCandidates'])
router.post('/api/emulatorjs/artwork/select/:id', [NativeEmulatorJSController, 'artworkSelect'])
router.post('/api/emulatorjs/artwork', [NativeEmulatorJSController, 'artworkDownload'])
router.get('/api/emulatorjs/library/:id/artwork', [NativeEmulatorJSController, 'artwork'])
router.get('/api/emulatorjs/rom', [NativeEmulatorJSController, 'rom'])
router.get('/retro-gaming/launch', [NativeEmulatorJSController, 'launch'])
router.get('/retro-gaming/player', [NativeEmulatorJSController, 'playerPage'])
router.get('/retro-gaming', [NativeEmulatorJSController, 'page'])
router.get('/emulatorjs/:name', [NativeEmulatorJSController, 'playerAsset'])
router.get('/emulatorjs/*', [NativeEmulatorJSController, 'asset'])
router.get('/settings/file-sharing', [NativeFileSharingController, 'page'])
router.get('/file-manager/open', [NativeFileSharingController, 'open'])
router.get('/api/file-sharing', [NativeFileSharingController, 'info'])
router.post('/api/file-sharing', [NativeFileSharingController, 'change'])
router.any('/file-manager', [NativeFileSharingController, 'proxy'])
router.any('/file-manager/*', [NativeFileSharingController, 'proxy'])
router.get('/settings/access', [AdminController, 'access'])
router.get('/api/settings/access/connection', [AdminController, 'connection'])
router.put('/api/settings/access', [AdminController, 'updateAccess'])
router.post('/logout', [AdminController, 'logout'])
router.post('/api/session/activity', [AdminController, 'activity'])
router.put('/api/session/policy', [AdminController, 'sessionPolicy'])
router.post('/api/session/revoke', [AdminController, 'revokeSessions'])
router.get('/logout', ({ response, request }) =>
  response.header('Content-Type', 'text/html; charset=utf-8')
    .header('Content-Security-Policy', "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
    .send(`<!doctype html><title>Sign out</title><form method="post"><input type="hidden" name="_csrf" value="${request.csrfToken}"><button>Sign out</button></form>`)
)

router.get('/', [HomeController, 'index'])
router.get('/home', [HomeController, 'home'])
router.on('/about').renderInertia('about')
router.get('/chat', [ChatsController, 'inertia'])
router.get('/maps', [MapsController, 'index'])
router.get('/pmtiles/:filename', ({ response }) => response.notFound()).use(middleware.mapsStatic())
router.get('/basemaps-assets/*', ({ response }) => response.notFound()).use(middleware.mapsStatic())
router.on('/knowledge-base').redirectToPath('/chat?knowledge_base=true') // redirect for legacy knowledge-base links

router.get('/easy-setup', [EasySetupController, 'index'])
router.get('/easy-setup/complete', [EasySetupController, 'complete'])
router.get('/api/easy-setup/curated-categories', [EasySetupController, 'listCuratedCategories'])
router.post('/api/manifests/refresh', [EasySetupController, 'refreshManifests'])
router
  .group(() => {
    router.post('/check', [CollectionUpdatesController, 'checkForUpdates'])
    router.post('/apply', [CollectionUpdatesController, 'applyUpdate'])
    router.post('/apply-all', [CollectionUpdatesController, 'applyAllUpdates'])
  })
  .prefix('/api/content-updates')

router
  .group(() => {
    router.get('/system', [SettingsController, 'system'])
    router.get('/service-logs', [SettingsController, 'serviceLogs'])
    router.get('/apps', [SettingsController, 'apps'])
    router.get('/legal', [SettingsController, 'legal'])
    router.get('/maps', [SettingsController, 'maps'])
    router.get('/models', [SettingsController, 'models'])
    router.get('/update', [SettingsController, 'update'])
    router.get('/application-updates', [SettingsController, 'applicationUpdates'])
    router.get('/zim', [SettingsController, 'zim'])
    router.get('/zim/remote-explorer', [SettingsController, 'zimRemote'])
    router.get('/benchmark', [SettingsController, 'benchmark'])
    router.get('/support', [SettingsController, 'support'])
  })
  .prefix('/settings')

router
  .group(() => {
    router.get('/:slug', [DocsController, 'show'])
    router.get('/', ({ response }) => {
      // redirect to /docs/home if accessing root
      response.redirect('/docs/home')
    })
  })
  .prefix('/docs')

router
  .group(() => {
    router.get('/regions', [MapsController, 'listRegions'])
    router.post('/import', [MapsController, 'importArchive'])
    router.get('/styles', [MapsController, 'styles'])
    router.get('/curated-collections', [MapsController, 'listCuratedCollections'])
    router.post('/fetch-latest-collections', [MapsController, 'fetchLatestCollections'])
    router.post('/download-base-assets', [MapsController, 'downloadBaseAssets'])
    router.post('/download-remote', [MapsController, 'downloadRemote'])
    router.post('/download-remote-preflight', [MapsController, 'downloadRemotePreflight'])
    router.post('/download-collection', [MapsController, 'downloadCollection'])
    router.get('/global-map-info', [MapsController, 'globalMapInfo'])
    router.post('/download-global-map', [MapsController, 'downloadGlobalMap'])
    router.get('/markers', [MapsController, 'listMarkers'])
    router.post('/markers', [MapsController, 'createMarker'])
    router.patch('/markers/:id', [MapsController, 'updateMarker'])
    router.delete('/markers/:id', [MapsController, 'deleteMarker'])
    router.delete('/:filename', [MapsController, 'delete'])
  })
  .prefix('/api/maps')

router
  .group(() => {
    router.get('/list', [DocsController, 'list'])
  })
  .prefix('/api/docs')

router
  .group(() => {
    router.get('/jobs', [DownloadsController, 'index'])
    router.get('/jobs/:filetype', [DownloadsController, 'filetype'])
    router.delete('/jobs/:jobId', [DownloadsController, 'removeJob'])
    router.post('/jobs/:jobId/cancel', [DownloadsController, 'cancelJob'])
  })
  .prefix('/api/downloads')

router.get('/api/health', async ({ response }) => {
  const { coreInstanceId } = await import('#services/core_restart_service')
  response.header('X-Nomad-Instance', coreInstanceId)
  const checks = await Promise.allSettled([
    db.from('kv_store').select('key').limit(1),
    QueueService.ping(),
  ])
  if (checks.some((check) => check.status === 'rejected')) {
    return response.status(503).send({ status: 'unavailable' })
  }
  return { status: 'ok' }
})

router
  .group(() => {
    router.post('/chat', [OllamaController, 'chat'])
    router.post('/embeddings', [OllamaController, 'embeddings'])
    router.get('/models', [OllamaController, 'availableModels'])
    router.post('/models', [OllamaController, 'dispatchModelDownload'])
    router.delete('/models', [OllamaController, 'deleteModel'])
    router.get('/installed-models', [OllamaController, 'installedModels'])
    router.get('/native-models', [OllamaController, 'nativeModelManagement'])
    router.post('/native-models/import', [OllamaController, 'importNativeModel'])
    router.post('/native-models/verify', [OllamaController, 'verifyNativeModel'])
    router.delete('/native-models/jobs/:id', [OllamaController, 'cancelNativeModelDownload'])
    router.post('/configure-remote', [OllamaController, 'configureRemote'])
    router.get('/remote-status', [OllamaController, 'remoteStatus'])
    router.get('/runtime-status', [OllamaController, 'runtimeStatus'])
  })
  .prefix('/api/ollama')

router
  .group(() => {
    router.get('/', [ChatsController, 'index'])
    router.post('/', [ChatsController, 'store'])
    router.delete('/all', [ChatsController, 'destroyAll'])
    router.get('/:id', [ChatsController, 'show'])
    router.put('/:id', [ChatsController, 'update'])
    router.delete('/:id', [ChatsController, 'destroy'])
    router.post('/:id/messages', [ChatsController, 'addMessage'])
  })
  .prefix('/api/chat/sessions')

router.get('/api/chat/suggestions', [ChatsController, 'suggestions'])

router
  .group(() => {
    router.post('/upload', [RagController, 'upload'])
    router.get('/files', [RagController, 'getStoredFiles'])
    router.delete('/files', [RagController, 'deleteFile'])
    router.get('/active-jobs', [RagController, 'getActiveJobs'])
    router.get('/failed-jobs', [RagController, 'getFailedJobs'])
    router.delete('/failed-jobs', [RagController, 'cleanupFailedJobs'])
    router.get('/job-status', [RagController, 'getJobStatus'])
    router.post('/sync', [RagController, 'scanAndSync'])
  })
  .prefix('/api/rag')

router
  .group(() => {
    router.get('/debug-info', [SystemController, 'getDebugInfo'])
    router.get('/info', [SystemController, 'getSystemInfo'])
    router.get('/internet-status', [SystemController, 'getInternetStatus'])
    router.post('/restart', [SystemController, 'restartCore'])
    router.get('/services', [SystemController, 'getServices'])
    router.post('/services/affect', [SystemController, 'affectService'])
    router.post('/services/install', [SystemController, 'installService'])
    router.post('/services/force-reinstall', [SystemController, 'forceReinstallService'])
    router.post('/services/check-updates', [SystemController, 'checkServiceUpdates'])
    router.get('/services/:name/available-versions', [SystemController, 'getAvailableVersions'])
    router.post('/services/update', [SystemController, 'updateService'])
    router.get('/latest-version', [SystemController, 'checkLatestVersion'])
    router.post('/update', [SystemController, 'requestSystemUpdate'])
    router.get('/update/status', [SystemController, 'getSystemUpdateStatus'])
    router.get('/update/logs', [SystemController, 'getSystemUpdateLogs'])
    router.get('/service-diagnostics', [SystemController, 'getServiceDiagnostics'])
    router.get('/settings', [SettingsController, 'getSetting'])
    router.patch('/settings', [SettingsController, 'updateSetting'])
  })
  .prefix('/api/system')

router
  .group(() => {
    router.get('/storage', [ZimController, 'storage'])
    router.get('/list', [ZimController, 'list'])
    router.get('/list-remote', [ZimController, 'listRemote'])
    router.get('/curated-categories', [ZimController, 'listCuratedCategories'])
    router.post('/download-remote', [ZimController, 'downloadRemote'])
    router.post('/download-category-tier', [ZimController, 'downloadCategoryTier'])

    router.get('/wikipedia', [ZimController, 'getWikipediaState'])
    router.post('/wikipedia/select', [ZimController, 'selectWikipedia'])
    router.delete('/:filename', [ZimController, 'delete'])
  })
  .prefix('/api/zim')

router
  .group(() => {
    router.post('/run', [BenchmarkController, 'run'])
    router.post('/run/system', [BenchmarkController, 'runSystem'])
    router.post('/run/ai', [BenchmarkController, 'runAI'])
    router.get('/results', [BenchmarkController, 'results'])
    router.get('/results/latest', [BenchmarkController, 'latest'])
    router.get('/results/:id', [BenchmarkController, 'show'])
    router.post('/submit', [BenchmarkController, 'submit'])
    router.post('/builder-tag', [BenchmarkController, 'updateBuilderTag'])
    router.get('/comparison', [BenchmarkController, 'comparison'])
    router.get('/status', [BenchmarkController, 'status'])
    router.get('/settings', [BenchmarkController, 'settings'])
    router.post('/settings', [BenchmarkController, 'updateSettings'])
  })
  .prefix('/api/benchmark')
