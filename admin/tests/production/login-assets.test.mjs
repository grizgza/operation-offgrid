import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'

const publicRoot = new URL('../../public/', import.meta.url)

test('offline login theme initializes before paint and saved light preference is respected', async () => {
  const source = await readFile(new URL('login.js', publicRoot), 'utf8')
  const attributes = new Map()
  const themeColor = { content: '', setAttribute: (_name, value) => { themeColor.content = value } }
  const document = {
    documentElement: { setAttribute: (name, value) => attributes.set(name, value) },
    querySelector: (selector) => selector === 'meta[name="theme-color"]' ? themeColor : null,
    addEventListener: () => {},
  }
  runInNewContext(source, { document, localStorage: { getItem: () => 'light' } })
  assert.equal(attributes.get('data-theme'), 'light')
  assert.equal(themeColor.content, '#f0ede4')
})

test('login defaults to dark when no saved preference exists or storage is unavailable', async () => {
  const source = await readFile(new URL('login.js', publicRoot), 'utf8')
  for (const localStorage of [{ getItem: () => null }, { getItem: () => { throw new Error('blocked') } }]) {
    const attributes = new Map()
    const themeColor = { content: '', setAttribute: (_name, value) => { themeColor.content = value } }
    const document = {
      documentElement: { setAttribute: (name, value) => attributes.set(name, value) },
      querySelector: () => themeColor,
      addEventListener: () => {},
    }
    runInNewContext(source, { document, localStorage })
    assert.equal(attributes.get('data-theme'), 'dark')
    assert.equal(themeColor.content, '#1c2019')
  }
})

test('password toggle reveals and conceals the field with synchronized accessible state', async () => {
  const source = await readFile(new URL('login.js', publicRoot), 'utf8')
  const listeners = {}
  const input = { type: 'password' }
  const attributes = new Map([['aria-pressed', 'false']])
  const toggle = { setAttribute: (key, value) => attributes.set(key, value), addEventListener: (_name, fn) => { listeners.toggle = fn } }
  const label = { textContent: 'Show' }
  const document = {
    documentElement: { setAttribute: () => {} },
    getElementById: (id) => id === 'password' ? input : null,
    querySelector: (selector) => selector === '[data-password-toggle]' ? toggle : selector === '[data-password-toggle-label]' ? label : null,
    addEventListener: (name, fn) => { listeners[name] = fn },
  }
  runInNewContext(source, { document, localStorage: { getItem: () => 'dark' } })
  listeners.DOMContentLoaded()
  listeners.toggle()
  assert.equal(input.type, 'text')
  assert.equal(attributes.get('aria-pressed'), 'true')
  assert.equal(label.textContent, 'Hide')
  listeners.toggle()
  assert.equal(input.type, 'password')
  assert.equal(attributes.get('aria-pressed'), 'false')
  assert.equal(label.textContent, 'Show')
})

test('login styling is token-based, local, bounded on large screens, and scroll-safe on mobile', async () => {
  const css = await readFile(new URL('login.css', publicRoot), 'utf8')
  const view = await readFile(new URL('../../resources/views/login.edge', import.meta.url), 'utf8')
  assert.match(css, /width: min\(100%, 27rem\)/)
  assert.match(css, /min-height: 100svh/)
  assert.match(css, /@media \(max-height: 620px\)/)
  assert.match(css, /var\(--brand-topographic-asset\)/)
  assert.match(css, /:root\[data-theme="dark"\]/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(view, /operation-offgrid-light-transparent\.png/)
  assert.match(view, /operation-offgrid-dark-transparent\.png/)
  assert.match(view, /<h1 id="login-heading">Welcome back<\/h1>/)
  assert.doesNotMatch(view, /login-eyebrow|DIGITAL BASECAMP/)
  assert.match(view, /<span>Digital Basecamp<\/span>/)
  assert.doesNotMatch(view, /https?:\/\//)
})
