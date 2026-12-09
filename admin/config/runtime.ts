import env from '#start/env'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const applicationRoot = fileURLToPath(new URL('../', import.meta.url))

export function resolveRuntimePaths(settings: {
  home?: string
  prefix?: string
  root?: string
  storage?: string
  database?: string
  config?: string
  logs?: string
}) {
  const home = settings.home || homedir()
  const root = resolve(settings.root || (settings.prefix ? join(home, 'nomad') : join(home, '.nomad')))
  const data = resolve(settings.storage || join(root, 'data'))
  return {
    root,
    data,
    database: resolve(settings.database || join(data, 'nomad.db')),
    config: resolve(settings.config || join(root, 'config')),
    logs: resolve(settings.logs || join(data, 'logs')),
    temp: join(root, 'tmp'),
    binaries: settings.prefix ? join(settings.prefix, 'bin') : join(root, 'bin'),
    backups: join(root, 'backups'),
    cache: join(root, 'cache'),
    maps: join(data, 'maps'),
    zim: join(data, 'zim'),
    uploads: join(data, 'kb_uploads'),
    models: join(data, 'models'),
    customServiceIcons: join(data, 'custom-service-icons'),
    sharedFiles: resolve(process.env.NOMAD_SHARED_FILES_PATH || join(home, 'nomad-shared')),
    updateShared: resolve(process.env.NOMAD_UPDATE_SHARED_PATH || join(root, 'update-shared')),
    containerHostStorage: process.env.NOMAD_CONTAINER_STORAGE_PATH || data,
  }
}

export const isDocker = env.get('NOMAD_SERVICE_BACKEND') === 'docker'

export const paths = resolveRuntimePaths({
  home: process.env.HOME,
  prefix: process.platform === 'android' || process.env.TERMUX_VERSION ? process.env.PREFIX : undefined,
  root: env.get('NOMAD_HOME'),
  storage: env.get('NOMAD_STORAGE_PATH'),
  database: env.get('DB_FILENAME'),
  config: env.get('NOMAD_CONFIG_PATH'),
  logs: env.get('NOMAD_LOG_PATH'),
})

export async function initializeRuntimeDirectories() {
  await Promise.all([
    paths.data, dirname(paths.database), paths.config, paths.logs, paths.temp,
    paths.backups, paths.cache, paths.maps, paths.zim, paths.uploads, paths.models, paths.customServiceIcons,
  ].map((path) => mkdir(path, { recursive: true, mode: 0o700 })))
}
