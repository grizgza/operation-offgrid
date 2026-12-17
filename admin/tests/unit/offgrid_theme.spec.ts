import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'

function declarations(css: string, selector: string): Record<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const block = css.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`))?.[1] ?? ''
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]))
}

function luminance(hex: string): number {
  const channels = hex.replace('#', '').match(/.{2}/g)!.map((channel) => parseInt(channel, 16) / 255)
  const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
}

function contrast(first: string, second: string): number {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

test('OFFGRID design tokens provide the approved light and dark palettes and readable action pairs', async ({ assert }) => {
  const css = await readFile(new URL('../../inertia/css/app.css', import.meta.url), 'utf8') + '\n' +
    await readFile(new URL('../../public/branding/offgrid-tokens.css', import.meta.url), 'utf8')
  const light = declarations(css, ':root')
  const dark = declarations(css, ':root[data-theme="dark"]')

  assert.equal(light['--brand-primary'], '#58633d')
  assert.equal(light['--brand-secondary'], '#8b7854')
  assert.equal(light['--page-background'], '#f0ede4')
  assert.equal(light['--surface-card'], '#faf8f1')
  assert.equal(light['--surface-elevated'], '#e5e1d4')
  assert.equal(dark['--brand-primary'], '#a4aa72')
  assert.equal(dark['--brand-secondary'], '#c5b89a')
  assert.equal(dark['--page-background'], '#1c2019')
  assert.equal(dark['--surface-card'], '#292d23')
  assert.equal(dark['--surface-elevated'], '#343b2c')

  for (const [name, tokens] of Object.entries({ light, dark })) {
    const pairs = [
      ['--text-primary', '--page-background'],
      ['--text-primary', '--surface-card'],
      ['--text-secondary', '--page-background'],
      ['--text-muted', '--surface-card'],
      ['--brand-primary', '--page-background'],
      ['--brand-primary', '--surface-card'],
      ['--on-primary', '--brand-primary'],
      ['--on-secondary', '--action-secondary'],
      ['--on-danger', '--state-error'],
      ['--on-success', '--state-success'],
      ['--on-warning', '--state-warning'],
      ['--on-info', '--state-info'],
      ['--on-action', '--action-orange'],
      ['--focus-ring', '--surface-card'],
    ] as const
    for (const [foreground, background] of pairs) {
      assert.isAtLeast(
        contrast(tokens[foreground], tokens[background]),
        4.5,
        `${name} ${foreground} on ${background} should meet WCAG AA for normal text`
      )
    }
  }
})

test('theme selection defaults to dark, preserves saved values, and keeps Night Ops aliases', async ({ assert }) => {
  const hook = await readFile(new URL('../../inertia/hooks/useTheme.ts', import.meta.url), 'utf8')
  const layout = await readFile(new URL('../../resources/views/inertia_layout.edge', import.meta.url), 'utf8')

  assert.match(hook, /const STORAGE_KEY = 'nomad:theme'/)
  assert.match(hook, /preference === 'dark' \|\| preference === 'night ops' \|\| preference === 'night-ops' \|\| preference === 'night_ops'/)
  assert.match(hook, /return 'dark'/)
  assert.match(hook, /localStorage\.setItem\(STORAGE_KEY, newTheme\)/)
  assert.match(layout, /var theme = 'dark'/)
  assert.match(layout, /savedTheme === 'light'/)
  assert.match(layout, /setAttribute\('data-theme', theme\)/)
  assert.match(layout, /savedTheme = \(localStorage\.getItem\('nomad:theme'\)/)
})

test('OFFGRID identity metadata uses the supplied transparent assets and preserves the Apache license', async ({ assert }) => {
  const logo = await readFile(new URL('../../inertia/components/BrandLogo.tsx', import.meta.url), 'utf8')
  const layout = await readFile(new URL('../../resources/views/inertia_layout.edge', import.meta.url), 'utf8')
  const manifest = JSON.parse(await readFile(new URL('../../public/site.webmanifest', import.meta.url), 'utf8'))
  const sourceLight = await readFile(new URL('../../resources/branding/source/operation-offgrid-transparent-light.png', import.meta.url))
  const sourceDark = await readFile(new URL('../../resources/branding/source/operation-offgrid-transparent-dark.png', import.meta.url))
  const publicLight = await readFile(new URL('../../public/branding/operation-offgrid-light-transparent.png', import.meta.url))
  const publicDark = await readFile(new URL('../../public/branding/operation-offgrid-dark-transparent.png', import.meta.url))
  const publicFullLight = await readFile(new URL('../../public/branding/operation-offgrid-light-full.png', import.meta.url))
  const publicFullDark = await readFile(new URL('../../public/branding/operation-offgrid-dark-full.png', import.meta.url))
  const retroController = await readFile(new URL('../../app/controllers/native_emulatorjs_controller.ts', import.meta.url), 'utf8')
  const retroTheme = await readFile(new URL('../../resources/native/emulatorjs/library.js', import.meta.url), 'utf8')
  const appLayout = await readFile(new URL('../../inertia/layouts/AppLayout.tsx', import.meta.url), 'utf8')
  const sourceIcon = await readFile(new URL('../../resources/branding/source/operation-offgrid-icon-dark.png', import.meta.url))
  const publicIcon = await readFile(new URL('../../public/branding/operation-offgrid-icon-dark.png', import.meta.url))
  const license = await readFile(new URL('../../../LICENSE', import.meta.url))
  const publicLicense = await readFile(new URL('../../public/licenses/apache-2.0.txt', import.meta.url))

  assert.match(logo, /operation-offgrid-dark-transparent\.png/)
  assert.match(logo, /operation-offgrid-light-transparent\.png/)
  assert.match(layout, /operation-offgrid-icon-light\.png/)
  assert.match(layout, /operation-offgrid-icon-dark\.png/)
  assert.equal(manifest.name, 'Operation OFFGRID — Digital Basecamp')
  assert.equal(manifest.short_name, 'OFFGRID')
  assert.equal(manifest.display, 'standalone')
  assert.deepEqual(publicLight, sourceLight)
  assert.deepEqual(publicDark, sourceDark)
  assert.deepEqual(publicFullLight, sourceLight)
  assert.deepEqual(publicFullDark, sourceDark)
  assert.equal(sourceLight.readUInt32BE(16), 1694)
  assert.equal(sourceLight.readUInt32BE(20), 414)
  assert.equal(sourceDark.readUInt32BE(16), 1694)
  assert.equal(sourceDark.readUInt32BE(20), 414)
  assert.match(retroController, /operation-offgrid-light-transparent\.png/)
  assert.match(retroTheme, /operation-offgrid-dark-transparent\.png/)
  assert.match(appLayout, /w-\[12\.34rem\].*sm:w-\[15\.7rem\]/)
  assert.deepEqual(publicIcon, sourceIcon)
  assert.deepEqual(publicLicense, license)
})

test('shared styles expose optional local contours, reduced motion, focus, and scoped control defaults', async ({ assert }) => {
  const css = await readFile(new URL('../../inertia/css/app.css', import.meta.url), 'utf8') + '\n' +
    await readFile(new URL('../../public/branding/offgrid-tokens.css', import.meta.url), 'utf8')
  const contour = await readFile(new URL('../../public/branding/topographic-contours.svg', import.meta.url), 'utf8')
  const button = await readFile(new URL('../../inertia/components/StyledButton.tsx', import.meta.url), 'utf8')
  const sidebar = await readFile(new URL('../../inertia/components/StyledSidebar.tsx', import.meta.url), 'utf8')

  assert.match(css, /--brand-topographic-asset:\s*url\('\/branding\/topographic-contours\.svg'\)/)
  assert.match(css, /\.bg-topographic-contours\s*\{[^}]*background-repeat:\s*repeat/s)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
  assert.match(css, /:where\(input, textarea, select, button, a, \[tabindex\]\):focus-visible/)
  assert.match(css, /@layer base/)
  assert.match(css, /\.maplibregl-popup-content/)
  assert.match(contour, /<svg[^>]+width="480" height="320"/)
  assert.match(button, /bg-brand-primary text-on-primary/)
  assert.match(button, /focus-visible:ring-focus-ring/)
  assert.match(sidebar, /hover:bg-surface-secondary/)
  assert.notMatch(css, /(^|\s)(iframe|\.ejs_|\.cp-|\.kiwix)/)
})
