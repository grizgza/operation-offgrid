import { test } from '@japa/runner'
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import JSZip from 'jszip'
import { NativeDocumentsService, inspectEpubArchive } from '#services/native_documents_service'
import { parseByteRange } from '#controllers/native_documents_controller'
import type { CategoryDirectory } from '#services/storage_locations'
import { applicationRoot } from '#config/runtime'

function storageFor(directories: CategoryDirectory[]) {
  return { snapshot: async () => ({ directories }) }
}

async function epubFixture() {
  const zip = new JSZip()
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' })
  zip.file('META-INF/container.xml', '<container><rootfiles><rootfile full-path="OEBPS/package.opf"/></rootfiles></container>')
  zip.file('OEBPS/package.opf', `<?xml version="1.0"?><package><metadata><dc:title>Nested Lanterns</dc:title><dc:creator>Test Author</dc:creator></metadata><manifest><item id="cover" href="images/Cover.svg" media-type="image/svg+xml" properties="cover-image"/><item id="chapter" href="text/chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>`)
  zip.file('OEBPS/images/Cover.svg', `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" viewBox="0 0 10 10"><script>alert(2)</script><foreignObject><div>unsafe</div></foreignObject><rect width="10" height="10" fill="#4a7758"/><image href="https://example.invalid/cover.png"/></svg>`)
  zip.file('OEBPS/text/chapter.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><head><link rel="stylesheet" href="../styles/book theme.css"/></head><body><h1>Test</h1><img src="../images/Nested%20Folder/plate%20one.png"/><a href="chapter.xhtml#next">Next</a><script>alert(3)</script><p onclick="alert(4)">Safe text</p></body></html>')
  zip.file('OEBPS/styles/book theme.css', '@font-face { font-family: Test; src: url("../fonts/Test%20Font.ttf"); } body { background-image: url("../images/Nested%20Folder/plate%20one.png"); }')
  zip.file('OEBPS/images/Nested Folder/plate one.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]))
  zip.file('OEBPS/fonts/Test Font.ttf', Buffer.from([0, 1, 0, 0]))
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

test('EPUB inspection safely extracts metadata and sanitizes an SVG cover', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-documents-epub-'))
  try {
    const file = join(root, 'sample.epub')
    await writeFile(file, await epubFixture())
    const archive = await inspectEpubArchive(file)
    assert.equal(archive?.title, 'Nested Lanterns')
    assert.equal(archive?.author, 'Test Author')
    assert.equal(archive?.coverType, 'image/svg+xml')
    assert.include(archive?.cover?.toString() ?? '', '<svg')
    assert.notInclude(archive?.cover?.toString() ?? '', 'script')
    assert.notInclude(archive?.cover?.toString() ?? '', 'foreignObject')
    assert.notInclude(archive?.cover?.toString() ?? '', 'example.invalid')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('document discovery covers multiple roots incrementally and retains disconnected-volume records', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-documents-scan-'))
  const books = join(root, 'books')
  const documents = join(root, 'documents')
  const outside = join(root, 'outside.epub')
  const db = join(root, 'nomad.db')
  await mkdir(join(books, 'Novel Collection'), { recursive: true })
  await mkdir(join(documents, 'Manuals'), { recursive: true })
  await writeFile(join(books, 'Novel Collection', 'Shared Title.EPUB'), await epubFixture())
  await writeFile(join(documents, 'Manuals', 'Shared Title.PDF'), Buffer.from('%PDF-1.7\nfixture'))
  await writeFile(outside, await epubFixture())
  await symlink(outside, join(books, 'escaped.epub'))
  const dirs: CategoryDirectory[] = [
    { category: 'books', locationId: 'internal-books', label: 'Internal Books', path: books, state: 'available', readOnly: false, availableBytes: 1000 },
    { category: 'documents', locationId: 'sd-documents', label: 'SD Documents', path: documents, state: 'available', readOnly: false, availableBytes: 1000 },
  ]
  const service = new NativeDocumentsService(db, storageFor(dirs))
  try {
    const first = await service.scan()
    assert.equal(first.discovered, 2)
    assert.equal(first.added, 2)
    assert.isAtLeast(first.skipped, 1)
    const library = await service.library({ search: 'Shared Title', limit: 10 })
    assert.equal(library.total, 2)
    assert.equal(new Set(library.items.map((item) => item.id)).size, 2)
    const book = library.items.find((item) => item.format === 'epub')!
    assert.equal(book.title, 'Nested Lanterns')
    assert.equal(book.author, 'Test Author')
    assert.isTrue(book.hasCover)
    const cover = await service.cover(book.id)
    assert.equal(cover?.type, 'image/svg+xml')
    assert.notInclude(cover?.bytes.toString() ?? '', 'alert')
    const second = await service.scan()
    assert.equal(second.discovered, 2)
    assert.equal(second.added, 0)
    assert.equal(second.unchanged, 2)
    dirs[1] = { ...dirs[1], state: 'disconnected' }
    const disconnected = await service.scan()
    assert.equal(disconnected.inaccessibleCount, 1)
    const retained = await service.library({ search: 'Shared Title' })
    assert.equal(retained.total, 2)
    assert.isFalse(retained.items.find((item) => item.format === 'pdf')!.available)
    assert.isTrue(Boolean((await service.cover(book.id))?.bytes.length), 'cached EPUB cover remains when the source volume disconnects')
    const unavailable = await service.file(library.items.find((item) => item.format === 'pdf')!.id)
    assert.isTrue(Boolean(unavailable && 'unavailable' in unavailable))
    dirs[1] = { ...dirs[1], state: 'available' }
    const reconnected = await service.scan()
    assert.equal(reconnected.unchanged, 2)
    assert.isTrue((await service.library({ search: 'Shared Title' })).items.every((item) => item.available))
    const pathTraversal = await service.file('../outside')
    assert.isNull(pathTraversal)
  } finally {
    await service.resetForTests()
    await rm(root, { recursive: true, force: true })
  }
})

test('PDF byte range parsing covers bounded, suffix and invalid ranges', async ({ assert }) => {
  assert.deepEqual(parseByteRange(undefined, 100), { status: 200, start: 0, end: 99 })
  assert.deepEqual(parseByteRange('bytes=10-19', 100), { status: 206, start: 10, end: 19 })
  assert.deepEqual(parseByteRange('bytes=90-', 100), { status: 206, start: 90, end: 99 })
  assert.deepEqual(parseByteRange('bytes=-12', 100), { status: 206, start: 88, end: 99 })
  assert.isNull(parseByteRange('bytes=100-101', 100))
  assert.isNull(parseByteRange('bytes=0-1,4-5', 100))
  assert.isNull(parseByteRange('bytes=-0', 100))
})

test('reader runtime assets are bundled locally with scripting and remote access disabled', async ({ assert }) => {
  const documentsRoot = join(applicationRoot, 'resources/native/documents')
  const required = [
    'pdfjs/web/viewer.html', 'pdfjs/web/viewer.mjs', 'pdfjs/web/viewer.css', 'pdfjs/build/pdf.mjs',
    'pdfjs/build/pdf.worker.mjs', 'pdfjs/web/locale/en-US/viewer.ftl',
    'foliate/view.js', 'foliate/epub.js', 'foliate/epubcfi.js', 'foliate/progress.js',
    'foliate/overlayer.js', 'foliate/text-walker.js', 'foliate/paginator.js', 'foliate/fixed-layout.js',
    'foliate/vendor/zip.js', 'foliate/vendor/fflate.js',
  ]
  for (const asset of required) await access(join(documentsRoot, asset))
  const [pdfViewer, pdfHtml, paginator, foliateView] = await Promise.all([
    readFile(join(documentsRoot, 'pdfjs/web/viewer.mjs'), 'utf8'),
    readFile(join(documentsRoot, 'pdfjs/web/viewer.html'), 'utf8'),
    readFile(join(documentsRoot, 'foliate/paginator.js'), 'utf8'),
    readFile(join(documentsRoot, 'foliate/view.js'), 'utf8'),
  ])
  assert.match(pdfViewer, /\["enableScripting",\s*\{\s*value:\s*false/)
  assert.include(pdfHtml, "connect-src 'self' blob: data:")
  assert.include(paginator, "setAttribute('sandbox', 'allow-same-origin')")
  assert.notInclude(paginator, 'allow-scripts')
  assert.include(foliateView, "this.#emit('external-link'")
  assert.include(foliateView, 'e.preventDefault()')
})
