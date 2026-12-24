import { access, realpath, stat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { isAbsolute, relative, sep } from 'node:path'

/** Validate an existing runtime before the HTTP application can create directories. */
export async function verifyRuntimeIdentity(settings: { root?: string; environment?: string; database?: string }) {
  const { root, environment, database } = settings
  if (![root, environment, database].every((path) => path && isAbsolute(path))) {
    throw new Error('Explicit absolute NOMAD_HOME, NOMAD_ENV_FILE and DB_FILENAME are required.')
  }
  try {
    const [rootPath, envPath, dbPath] = await Promise.all([realpath(root!), realpath(environment!), realpath(database!)])
    const [rootInfo, envInfo, dbInfo] = await Promise.all([stat(rootPath), stat(envPath), stat(dbPath)])
    const child = relative(rootPath, dbPath)
    if (!rootInfo.isDirectory() || !envInfo.isFile() || !dbInfo.isFile() || dbInfo.size === 0 ||
      !child || child === '..' || child.startsWith('..' + sep) || isAbsolute(child)) throw new Error()
    await Promise.all([access(envPath, constants.R_OK), access(dbPath, constants.R_OK | constants.W_OK)])
  } catch {
    throw new Error('The configured runtime, environment or existing database is unavailable or outside the runtime. Refusing to initialize an empty installation.')
  }
}
