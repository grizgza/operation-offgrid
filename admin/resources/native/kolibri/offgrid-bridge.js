(() => {
  const parentOrigin = document.currentScript?.dataset.parentOrigin
  if (!parentOrigin) return
  const apply = (theme) => {
    document.documentElement.dataset.offgridTheme = theme
    try { sessionStorage.setItem('offgrid-kolibri-theme', theme) } catch {}
  }
  let initial = 'light'
  try { initial = sessionStorage.getItem('offgrid-kolibri-theme') === 'dark' ? 'dark' : 'light' } catch {}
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
