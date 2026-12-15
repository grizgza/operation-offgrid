// The only accepted command is a validated theme value from the embedding parent.
(() => {
  const parentOrigin = location.protocol + '//' + location.hostname + ':18770'
  const apply = (theme) => {
    document.documentElement.dataset.offgridTheme = theme
    try { sessionStorage.setItem('offgrid-preview-theme', theme) } catch {}
  }
  let initial = 'light'
  try { initial = sessionStorage.getItem('offgrid-preview-theme') === 'dark' ? 'dark' : 'light' } catch {}
  apply(initial)
  window.addEventListener('message', (event) => {
    if (event.origin !== parentOrigin || event.source !== window.parent) return
    const data = event.data
    if (!data || typeof data !== 'object' || Object.keys(data).length !== 2 ||
        data.type !== 'offgrid:theme' || !['light', 'dark'].includes(data.theme)) return
    apply(data.theme)
  })
  if (window.parent !== window) window.parent.postMessage({ type: 'offgrid:ready' }, parentOrigin)
})()
