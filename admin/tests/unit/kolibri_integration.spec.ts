import { test } from '@japa/runner'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import {
  isKolibriContentStoragePath, kolibriAuthority, kolibriContentStoragePath, kolibriContentStorageRequestPath,
  kolibriFrameAncestors, kolibriUpstreamCookies, permittedBrowserRequest, scopedKolibriCookie, selectedCookies,
} from '../../app/services/kolibri_gateway_policy.js'
import { extractKolibriPackageVersion, formatKolibriVersion, KOLIBRI_PACKAGE_VERSION, KOLIBRI_PIP_VERIFIED_WHEEL_OPTIONS, KOLIBRI_VERSION, KOLIBRI_WHEEL_FILENAME, KOLIBRI_WHEEL_SHA256, retainKolibriRollbackEnvironment } from '../../app/services/kolibri_version.js'

const base = {
  method: 'GET', own: 'http://192.168.1.4:39251', parent: 'http://192.168.1.4:8080',
  other: 'http://192.168.1.4:39251', zip: false, path: '/kolibri/en/learn/',
}

test('Kolibri gateway only accepts local interface hosts and exact ports', ({ assert }) => {
  assert.equal(kolibriAuthority('192.168.1.4:39251', 39251, ['192.168.1.4']), '192.168.1.4')
  assert.equal(kolibriAuthority('localhost:39251', 39251, []), 'localhost')
  for (const host of ['evil.test:39251', '192.168.1.5:39251', 'localhost:8080', '127.0.0.1.evil:39251']) {
    assert.isNull(kolibriAuthority(host, 39251, ['192.168.1.4']))
  }
})

test('Kolibri framing and writes require the intended browser origin', ({ assert }) => {
  assert.isFalse(permittedBrowserRequest(base))
  assert.isTrue(permittedBrowserRequest({ ...base, fetchSite: 'same-origin' }))
  assert.isTrue(permittedBrowserRequest({ ...base, fetchSite: 'same-site', fetchDest: 'iframe', referer: base.parent + '/education' }))
  assert.isFalse(permittedBrowserRequest({ ...base, fetchSite: 'same-site', fetchDest: 'iframe', referer: 'http://evil.test/' }))
  assert.isTrue(permittedBrowserRequest({ ...base, method: 'POST', origin: base.own, fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...base, method: 'POST', origin: base.parent }))
  assert.isFalse(permittedBrowserRequest({ ...base, method: 'POST' }))
  assert.isTrue(permittedBrowserRequest({ ...base, referer: base.own + '/kolibri/' }))
  assert.isTrue(permittedBrowserRequest({ ...base, path: '/kolibri/', referer: base.parent + '/education' }))
  assert.isFalse(permittedBrowserRequest({ ...base, referer: 'http://evil.test/' }))
  assert.isTrue(permittedBrowserRequest({ ...base, referer: base.parent + '/education' }))
  assert.isFalse(permittedBrowserRequest({ ...base, fetchDest: 'script', referer: base.parent + '/education' }))
  for (const path of ['/kolibri/../api', '/kolibri/%2e%2e/api', '/kolibri/%2fapi', '/api/admin']) {
    assert.isFalse(permittedBrowserRequest({ ...base, path, fetchSite: 'same-origin' }))
  }
})

test('educational ZIP origin only accepts read requests and the Kolibri frame', ({ assert }) => {
  const zip = { ...base, zip: true, path: '/zip-lab/content/static/sandbox.html', own: 'http://192.168.1.4:39252' }
  assert.isTrue(permittedBrowserRequest({ ...zip, fetchSite: 'same-site', fetchDest: 'iframe', referer: base.own + '/kolibri/' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, method: 'POST', origin: zip.own }))
  assert.isFalse(permittedBrowserRequest({ ...zip, fetchDest: 'iframe', referer: base.parent }))
})

test('Kolibri content storage thumbnails use a narrowly scoped same-origin read route', ({ assert }) => {
  const path = '/content/storage/4/5/457c808d652e79dc1b510838530943ac.png'
  assert.isTrue(isKolibriContentStoragePath(path))
  assert.isTrue(isKolibriContentStoragePath('/content/storage/4/5/457c808d652e79dc1b510838530943ac-data.mp4'))
  assert.isTrue(permittedBrowserRequest({ ...base, path, fetchSite: 'same-origin', fetchDest: 'image' }))
  assert.isTrue(permittedBrowserRequest({ ...base, path, referer: base.own + '/kolibri/en/learn/' }))
  assert.isFalse(permittedBrowserRequest({ ...base, path, referer: base.parent + '/education', fetchDest: 'image' }))
  assert.isFalse(permittedBrowserRequest({ ...base, path, fetchSite: 'cross-site' }))
  assert.isFalse(permittedBrowserRequest({ ...base, path, method: 'POST', origin: base.own, fetchSite: 'same-origin' }))
  const zip = { ...base, zip: true, path, own: 'http://192.168.1.4:39252' }
  assert.isFalse(permittedBrowserRequest({ ...zip, fetchSite: 'same-origin', fetchDest: 'image' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, method: 'POST', origin: zip.own, fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, fetchSite: 'cross-site' }))
  for (const invalid of [
    '/content/storage/../secret',
    '/content/storage/4/5/not-a-checksum.png',
    '/content/storage/4/5/457c808d652e79dc1b510838530943ac/extra.png',
    '/content/storage/4/5/%2e%2e%2fsecret',
  ]) {
    assert.isFalse(isKolibriContentStoragePath(invalid))
    assert.isFalse(permittedBrowserRequest({ ...base, path: invalid, fetchSite: 'same-origin' }))
  }
})

test('local hexadecimal thumbnail shards reach the prefixed application store only', ({ assert }) => {
  const path = '/content/storage/1/c/1c3514cb2dbcb9b2a88a4a3ff4f2452f.png'
  const request = { ...base, path, referer: base.own + '/' }
  assert.isTrue(permittedBrowserRequest(request))
  assert.equal(kolibriContentStorageRequestPath(path + '?download=0', false), '/kolibri' + path + '?download=0')
  assert.isFalse(permittedBrowserRequest({ ...request, method: 'POST', origin: base.own }))
  assert.isFalse(permittedBrowserRequest({ ...request, referer: base.parent }))
  assert.isNull(kolibriContentStoragePath('/kolibri' + path, true))
  for (const shard of ['1/d', '1/g', '1/%63', '1/..']) {
    assert.isFalse(permittedBrowserRequest({ ...request, path: path.replace('1/c', shard) }))
  }
})

test('isolated ZIP gateway accepts only prefixed checksum content paths and maps them to the content store', ({ assert }) => {
  const zip = { ...base, zip: true, own: 'http://192.168.1.4:39252', path: '/kolibri/content/storage/9/0/9030c90bccb46fa2107494ce6513b19a.h5p' }
  const mapped = '/content/storage/9/0/9030c90bccb46fa2107494ce6513b19a.h5p'
  assert.equal(kolibriContentStoragePath(zip.path, true), zip.path)
  assert.equal(kolibriContentStorageRequestPath(zip.path + '?download=0', true), zip.path + '?download=0')
  assert.throws(() => kolibriContentStorageRequestPath(mapped, true))
  assert.equal(kolibriContentStorageRequestPath(mapped, false), zip.path)
  for (const prefix of ['../', '%2e%2e/', '%252e%252e%252f']) {
    assert.isFalse(permittedBrowserRequest({ ...zip, path: zip.path.replace('9/0/', prefix), fetchSite: 'same-origin' }))
  }
  assert.equal(kolibriContentStoragePath(mapped, false), mapped)
  assert.isNull(kolibriContentStoragePath(mapped, true))
  assert.isNull(kolibriContentStoragePath(zip.path))
  assert.isFalse(isKolibriContentStoragePath(zip.path))
  assert.isTrue(permittedBrowserRequest({ ...zip, referer: zip.own + '/' }))
  assert.isTrue(permittedBrowserRequest({ ...zip, method: 'HEAD', fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, method: 'POST', origin: zip.own, fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, method: 'PUT', origin: zip.own, fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, method: 'DELETE', origin: zip.own, fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, origin: base.own, referer: zip.own + '/' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, referer: base.parent + '/education' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, path: '/kolibri/content/storage/9/0/not-a-checksum.h5p', fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, path: '/kolibri/content/storage/9/0/9030c90bccb46fa2107494ce6513b19a.h5p/extra', fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, path: '/kolibri/content/storage/9/0/%2532%2530%2533%2530c90bccb46fa2107494ce6513b19a.h5p', fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, path: '/kolibri/../api', fetchSite: 'same-origin' }))
  assert.isFalse(permittedBrowserRequest({ ...zip, path: '/kolibri/en/learn/', fetchSite: 'same-origin' }))
  assert.equal(kolibriUpstreamCookies(true, 'nomad-session=private; kolibri=session; XSRF-TOKEN=secret'), '')
  assert.equal(kolibriUpstreamCookies(false, 'nomad-session=private; kolibri=session; XSRF-TOKEN=secret'), 'kolibri=session')
})

test('nested ZIP lessons can be framed without granting other origins access', ({ assert }) => {
  assert.equal(kolibriFrameAncestors(base.parent, base.own, false), base.parent)
  assert.equal(kolibriFrameAncestors(base.parent, base.own, true), base.parent + ' ' + base.own + " 'self'")
})

test('gateway filters cookies and rejects ambiguous credentials', ({ assert }) => {
  assert.equal(selectedCookies('nomad-session=secret; kolibri=abc; XSRF-TOKEN=other', ['kolibri']), 'kolibri=abc')
  assert.throws(() => selectedCookies('nomad-session=a; nomad-session=b', ['nomad-session']))
  assert.equal(selectedCookies('kolibri_csrftoken=path; kolibri_csrftoken=legacy; kolibri=session',
    ['kolibri', 'kolibri_csrftoken'], ['kolibri_csrftoken']), 'kolibri_csrftoken=path; kolibri=session')
  assert.throws(() => selectedCookies('kolibri=a; kolibri=b', ['kolibri'], ['kolibri_csrftoken']))
  assert.isNull(scopedKolibriCookie('nomad-session=bad; Path=/'))
  assert.equal(scopedKolibriCookie('kolibri=abc; Domain=example.org; Path=/; HttpOnly; SameSite=Lax'),
    'kolibri=abc; HttpOnly; SameSite=Lax; Path=/kolibri/')
})

test('bundled Kolibri theme wheel and release lock are pinned', async ({ assert }) => {
  const root = new URL('../../resources/native/kolibri/', import.meta.url)
  const wheel = await readFile(new URL('offgrid_theme-0.1.0-py3-none-any.whl', root))
  assert.equal(createHash('sha256').update(wheel).digest('hex'), 'd49cfd5ee05b7617c484e39a95763f769b5b6edfb1b0f8cf808b2de014df0b71')
  const lock = await readFile(new URL('requirements.lock', root), 'utf8')
  assert.include(lock, `kolibri==${KOLIBRI_PACKAGE_VERSION}`)
  assert.include(lock, KOLIBRI_WHEEL_SHA256)
  assert.equal(KOLIBRI_WHEEL_FILENAME, 'kolibri-0.20.0b1-py3-none-any.whl')
})

test('Kolibri reports installed wheel metadata, including beta normalization', ({ assert }) => {
  assert.equal(KOLIBRI_PACKAGE_VERSION, '0.20.0b1')
  assert.equal(KOLIBRI_VERSION, '0.20.0-beta1')
  assert.deepEqual(KOLIBRI_PIP_VERIFIED_WHEEL_OPTIONS, ['--pre', '--no-index', '--no-deps', '--require-hashes', '--only-binary=:all:'])
  assert.equal(extractKolibriPackageVersion('Metadata-Version: 2.1\nName: kolibri\nVersion: 0.19.5\n'), '0.19.5')
  assert.equal(formatKolibriVersion('0.19.5'), '0.19.5')
  assert.equal(formatKolibriVersion('0.20.0b1'), '0.20.0-beta1')
  assert.isNull(extractKolibriPackageVersion('Metadata-Version: 2.1\nName: kolibri\n'))
  assert.deepEqual(retainKolibriRollbackEnvironment({ environment: 'venv-old', enabled: true }, 'venv-new'), {
    environment: 'venv-new', rollbackEnvironment: 'venv-old', enabled: true,
  })
  assert.equal(retainKolibriRollbackEnvironment({ environment: 'venv-new', rollbackEnvironment: 'venv-old' }, 'venv-latest').rollbackEnvironment, 'venv-old')
})
