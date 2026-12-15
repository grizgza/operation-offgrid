import assert from 'node:assert/strict'
import test from 'node:test'
import { parseRemoteCatalogPage } from '../../build/util/zim.js'
import { catalogError, ContentServiceError } from '../../build/app/services/content_service_errors.js'

test('OPDS catalog accepts single, multiple and empty feeds and rejects HTML challenges', () => {
  const entry = '<entry><id>book</id><title>Reference</title><summary>Text</summary></entry>'
  const feed = (entries, total) => `<?xml version="1.0"?><feed><totalResults>${total}</totalResults>${entries}</feed>`
  assert.equal(parseRemoteCatalogPage(feed(entry, 1)).entries.length, 1)
  assert.equal(parseRemoteCatalogPage(feed(entry + entry, 2)).entries.length, 2)
  assert.deepEqual(parseRemoteCatalogPage(feed('', 0)), { entries: [], total: 0 })
  assert.equal(parseRemoteCatalogPage('<html><title>Access confirmation</title></html>'), null)
  assert.equal(parseRemoteCatalogPage('<feed><title>Missing total</title></feed>'), null)
})

test('expected catalog errors distinguish connectivity from upstream responses', () => {
  assert.ok(catalogError({ code: 'ENOTFOUND' }) instanceof ContentServiceError)
  assert.equal(catalogError({ code: 'ENOTFOUND' }).code, 'internet_unavailable')
  assert.equal(catalogError().code, 'catalog_unavailable')
  assert.equal(new ContentServiceError('insufficient_storage', 'Not enough space', 507).status, 507)
})
