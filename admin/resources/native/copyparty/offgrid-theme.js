/* Synchronize Copyparty's supported light/dark class with N.O.M.A.D.'s
   same-origin theme preference. This changes no Copyparty settings/storage. */
(() => {
  const key = 'nomad:theme'
  const root = document.documentElement
  const apply = (value) => {
    const light = value === 'light'
    // Leave Copyparty's own theme class and storage untouched; the OFFGRID CSS
    // uses this data attribute at higher specificity for its palette only.
    root.dataset.nomadTheme = light ? 'light' : 'dark'
  }
  const read = () => {
    try { apply(window.localStorage.getItem(key)) } catch { apply('dark') }
  }
  read()
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) read()
  })
})()
