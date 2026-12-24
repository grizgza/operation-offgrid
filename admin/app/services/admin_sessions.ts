import Database from 'better-sqlite3'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { closeSync, lstatSync, mkdirSync, openSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from '#config/runtime'

export type SessionPolicy = { idleMinutes: number; maximumHours: number }
export const defaultSessionPolicy: SessionPolicy = { idleMinutes: 30, maximumHours: 12 }
export function validSessionPolicy(value: SessionPolicy) {
  return Number.isInteger(value.idleMinutes) && value.idleMinutes >= 1 && value.idleMinutes <= 1440 &&
    Number.isInteger(value.maximumHours) && value.maximumHours >= 1 && value.maximumHours <= 24 &&
    value.idleMinutes <= value.maximumHours * 60
}
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

/** A persistent revocation registry, independent of the framework's file session store. */
export class AdminSessionRegistry {
  private db: Database.Database
  constructor(filename: string, private now: () => number = Date.now) {
    mkdirSync(dirname(filename), { recursive: true, mode: 0o700 })
    try { closeSync(openSync(filename, 'wx', 0o600)) }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
    const file = lstatSync(filename)
    if (!file.isFile() || (process.platform !== 'win32' && (file.mode & 0o077) !== 0))
      throw new Error('Session registry must be a private regular file.')
    this.db = new Database(filename, { fileMustExist: true, timeout: 5000 })
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS session_policy (id INTEGER PRIMARY KEY CHECK(id=1), idle INTEGER NOT NULL, maximum INTEGER NOT NULL);
      INSERT OR IGNORE INTO session_policy VALUES (1, 30, 12);
      CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, revision TEXT NOT NULL,
        created INTEGER NOT NULL, activity INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0
      );
    `)
  }

  policy(): SessionPolicy {
    const row = this.db.prepare('SELECT idle, maximum FROM session_policy WHERE id=1').get() as { idle: number; maximum: number }
    const policy = { idleMinutes: row.idle, maximumHours: row.maximum }
    if (!validSessionPolicy(policy)) throw new Error('Invalid stored session policy')
    return policy
  }
  setPolicy(policy: SessionPolicy) {
    if (!validSessionPolicy(policy)) throw new Error('Invalid session policy')
    this.db.transaction(() => {
      const expire = (p: SessionPolicy) => {
        const now = this.now()
        this.db.prepare('UPDATE admin_sessions SET revoked=1 WHERE revoked=0 AND (activity>? OR activity<=? OR created<=?)')
          .run(now, now - p.idleMinutes * 60_000, now - p.maximumHours * 3_600_000)
      }
      expire(this.policy())
      this.db.prepare('UPDATE session_policy SET idle=?, maximum=? WHERE id=1').run(policy.idleMinutes, policy.maximumHours)
      expire(policy)
    }).immediate()
  }
  create(revision: string) {
    const token = randomBytes(32).toString('hex')
    const now = this.now()
    this.db.prepare('INSERT INTO admin_sessions (id,digest,revision,created,activity) VALUES (?,?,?,?,?)')
      .run(randomUUID(), digest(token), revision, now, now)
    return token
  }
  private active(token: unknown, revision: string) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null
    const row = this.db.prepare('SELECT id, created, activity, revoked FROM admin_sessions WHERE digest=? AND revision=?')
      .get(digest(token), revision) as { id: string; created: number; activity: number; revoked: number } | undefined
    if (!row || row.revoked) return null
    const policy = this.policy(), now = this.now()
    if (now < row.activity || now - row.activity >= policy.idleMinutes * 60_000 ||
      now - row.created >= policy.maximumHours * 3_600_000) {
      this.db.prepare('UPDATE admin_sessions SET revoked=1 WHERE id=?').run(row.id)
      return null
    }
    return row
  }
  valid(token: unknown, revision: string) { return Boolean(this.active(token, revision)) }
  deadline(token: unknown, revision: string): number | null {
    const row = this.active(token, revision)
    if (!row) return null
    const policy = this.policy()
    return Math.min(row.activity + policy.idleMinutes * 60_000, row.created + policy.maximumHours * 3_600_000)
  }
  touch(token: unknown, revision: string) {
    return this.db.transaction(() => {
      const row = this.active(token, revision)
      if (!row) return false
      this.db.prepare('UPDATE admin_sessions SET activity=? WHERE id=? AND revoked=0').run(this.now(), row.id)
      return true
    }).immediate()
  }
  list(token: unknown, revision: string) {
    const current = this.active(token, revision)?.id
    const rows = this.db.prepare('SELECT id,created,activity FROM admin_sessions WHERE revision=? AND revoked=0 ORDER BY created DESC')
      .all(revision) as { id: string; created: number; activity: number }[]
    const policy = this.policy(), now = this.now()
    return rows.filter(row => now >= row.activity && now - row.activity < policy.idleMinutes * 60_000 &&
      now - row.created < policy.maximumHours * 3_600_000)
      .map(({ id, created, activity }) => ({ id, created, activity, current: id === current }))
  }
  revoke(token: unknown) {
    if (typeof token === 'string' && /^[a-f0-9]{64}$/.test(token))
      this.db.prepare('UPDATE admin_sessions SET revoked=1 WHERE digest=?').run(digest(token))
  }
  revokeId(id: string, revision: string) {
    return this.db.prepare('UPDATE admin_sessions SET revoked=1 WHERE id=? AND revision=?').run(id, revision).changes > 0
  }
  revokeAll(revision: string) {
    this.db.prepare('UPDATE admin_sessions SET revoked=1 WHERE revision=?').run(revision)
  }
  close() { this.db.close() }
}

let registry: AdminSessionRegistry | undefined
export function adminSessions() {
  return registry ??= new AdminSessionRegistry(join(paths.config, 'admin-sessions.sqlite'))
}
