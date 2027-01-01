// Shared by the Inertia shell and standalone OFFGRID pages.
(() => {
  const preferenceKey = 'nomad:appearance'
  const themeKey = 'nomad:theme'
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const valid = (value) => ['light', 'dark', 'system'].includes(value)
  const read = (key) => { try { return localStorage.getItem(key) } catch { return null } }
  const write = (key, value) => { try { if (localStorage.getItem(key) !== value) localStorage.setItem(key, value) } catch {} }
  const initial = read(preferenceKey) || read(themeKey)
  const legacy = initial?.trim().toLowerCase()
  let preference = valid(initial) ? initial : ['day ops', 'day-ops'].includes(legacy) ? 'light' : 'dark'
  let theme = 'dark'
  function apply() {
    if (window.__nomadInlinePlayer) return
    theme = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference
    document.documentElement.dataset.theme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.content = theme === 'dark' ? '#1c2019' : '#f0ede4'
    write(themeKey, theme) // Resolved color remains available to existing integrations.
    window.dispatchEvent(new CustomEvent('offgrid:appearance', { detail: { preference, theme } }))
  }
  window.OffgridAppearance = {
    get: () => ({ preference, theme }),
    set: (value) => {
      if (!valid(value)) return
      preference = value
      write(preferenceKey, value)
      apply()
    },
  }
  media.addEventListener('change', () => { if (preference === 'system') apply() })
  window.addEventListener('storage', (event) => {
    if (event.key === preferenceKey || (event.key === themeKey && !read(preferenceKey))) {
      const value = read(preferenceKey) || read(themeKey)
      if (valid(value)) { preference = value; apply() }
    }
  })
  apply()
})()
