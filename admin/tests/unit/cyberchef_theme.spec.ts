import { test } from '@japa/runner'
import { withOffgridCyberChefTheme } from '#services/cyberchef_theme'

test.group('CyberChef OFFGRID theme', () => {
  test('adds local theme assets without rewriting upstream scripts', ({ assert }) => {
    const original = '<html><head><script>boot()</script></head><body>Workspace</body></html>'
    const styled = withOffgridCyberChefTheme(original)
    assert.include(styled, '<script>boot()</script>')
    assert.include(styled, 'href="/branding/offgrid-tokens.css"')
    assert.include(styled, 'href="/offgrid/cyberchef/theme.css"')
    assert.include(styled, 'src="/offgrid/cyberchef/theme.js"')
    assert.isBelow(styled.indexOf('theme.js'), styled.indexOf('</head>'))
    assert.include(styled, '<body>Workspace</body>')
    assert.include(styled, 'name="viewport"')
    const existing = withOffgridCyberChefTheme('<head><meta name="viewport" content="width=device-width"></head>')
    assert.equal((existing.match(/name="viewport"/g) ?? []).length, 1)
  })
})
