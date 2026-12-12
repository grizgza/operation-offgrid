import type { HttpContext } from '@adonisjs/core/http'
import { nativeNotes, NotesConflictError } from '#services/native_notes_service'

export const notesPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

const notes = nativeNotes
function message(cause: unknown, fallback: string) { return cause instanceof Error ? cause.message : fallback }

export default class NativeNotesController {
  async page({ inertia, response }: HttpContext) {
    response.header('Content-Security-Policy', notesPolicy)
      .header('Cache-Control', 'private, no-store, max-age=0')
      .header('Referrer-Policy', 'no-referrer')
      .header('X-Content-Type-Options', 'nosniff')
    try {
      const lastScan = await notes.scan()
      const [library, storage] = await Promise.all([notes.list({ sort: 'updated' }), notes.status()])
      return inertia.render('notes', { ...library, storage, lastScan })
    } catch (cause) {
      return inertia.render('notes', { items: [], total: 0, offset: 0, limit: 100, tags: [], storage: { available: false, writable: false, total: 0, accessible: 0, directories: [], unavailable: [], lastScan: null }, initialError: message(cause, 'Notes could not be loaded.') })
    }
  }

  async list({ request }: HttpContext) {
    const query = request.qs()
    const sort = query.sort === 'title' ? 'title' : 'updated'
    return notes.list({ search: String(query.search ?? ''), tag: String(query.tag ?? '') || undefined, sort, offset: Number(query.offset) || 0, limit: Number(query.limit) || 100 })
  }

  async read({ request, response }: HttpContext) {
    try {
      const note = await notes.read(request.param('id'))
      if (!note) return response.notFound({ error: 'This note is no longer in the library. Rescan Notes and try again.' })
      if ('unavailable' in note) return response.status(410).send({ error: 'The configured Notes storage is unavailable. Reconnect that volume; the note was not moved or copied.' })
      return note
    } catch (cause) { return response.badRequest({ error: message(cause, 'This note could not be read.') }) }
  }

  async create({ request, response }: HttpContext) {
    try {
      const body = request.body() as Record<string, unknown>
      const note = await notes.create({ title: body.title, content: body.content, tags: body.tags ?? [], locationId: body.locationId })
      return response.created(note)
    } catch (cause) { return response.badRequest({ error: message(cause, 'The note could not be created.') }) }
  }

  async update({ request, response }: HttpContext) {
    try {
      const body = request.body() as Record<string, unknown>
      const note = await notes.update(request.param('id'), { title: body.title, content: body.content, tags: body.tags, expectedRevision: body.expectedRevision })
      if (!note) return response.notFound({ error: 'This note is no longer in the library. Rescan Notes before saving.' })
      return note
    } catch (cause) {
      if (cause instanceof NotesConflictError) return response.status(409).send({ error: cause.message, conflict: true, current: cause.current })
      return response.badRequest({ error: message(cause, 'The note could not be saved.') })
    }
  }

  async remove({ request, response }: HttpContext) {
    try {
      const body = request.body() as { expectedRevision?: unknown }
      if (!await notes.remove(request.param('id'), body.expectedRevision)) return response.notFound({ error: 'This note is no longer in the library.' })
      return { success: true }
    } catch (cause) { return response.badRequest({ error: message(cause, 'The note could not be deleted.') }) }
  }

  async rescan() {
    return notes.scan()
  }

  async reindex() {
    return notes.reindex()
  }

  async status() {
    return notes.status()
  }
}
