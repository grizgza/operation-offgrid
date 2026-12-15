/* Follow the OFFGRID preference without restarting CyberChef or changing its recipe. */
(() => {
  const key = 'nomad:theme'
  function applyTheme() {
    let preference = null
    try { preference = localStorage.getItem(key) } catch {}
    const value = preference?.trim().toLowerCase()
    const light = value === 'light' || value === 'day ops' || value === 'day-ops'
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark')
  }
  applyTheme()
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) applyTheme()
  })
  window.addEventListener('pageshow', applyTheme)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) applyTheme()
  })
})()
