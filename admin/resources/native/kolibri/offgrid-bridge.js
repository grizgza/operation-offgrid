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
  // Kolibri 0.19.5's drawer uses generated classes for its active style.
  // Match the current route without changing the navigation or its handlers.
  let scheduled = false
  const markCurrent = () => {
    scheduled = false
    // AuthBase has no runtime title setting after startup. Update only its
    // prominent product heading, leaving facility names and attribution intact.
    document.querySelectorAll('.fh .box .kolibri-title').forEach((heading) => {
      if (heading.textContent.trim() === 'Kolibri') heading.textContent = 'Education Platform'
    })
    document.querySelectorAll('.side-nav a.core-menu-option').forEach((link) => {
      // Expandable section headings have no href. In 0.19.5 Kolibri marks
      // the active section with bold text in its generated theme class.
      let current = Number(getComputedStyle(link).fontWeight) >= 600
      try {
        const target = new URL(link.href, location.href)
        current ||= link.hasAttribute('href') && target.origin === location.origin &&
          target.pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, '')
      } catch {}
      link.toggleAttribute('data-offgrid-current', current)
    })
  }
  const schedule = () => {
    if (!scheduled) { scheduled = true; requestAnimationFrame(markCurrent) }
  }
  new MutationObserver(schedule).observe(document.body, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'class', 'aria-current'],
  })
  window.addEventListener('popstate', schedule)
  window.addEventListener('hashchange', schedule)
  document.addEventListener('click', schedule, true)
  schedule()
  window.addEventListener('message', (event) => {
    if (event.origin !== parentOrigin || event.source !== window.parent) return
    const data = event.data
    if (!data || typeof data !== 'object' || Object.keys(data).length !== 2 ||
      data.type !== 'offgrid:theme' || !['light', 'dark'].includes(data.theme)) return
    apply(data.theme)
  })
  const activity = (event) => {
    if (event.isTrusted && window.parent !== window)
      window.parent.postMessage({ type: 'offgrid:activity' }, parentOrigin)
  }
  for (const name of ['pointerdown', 'keydown', 'wheel'])
    window.addEventListener(name, activity, { passive: true, capture: true })
  if (window.parent !== window) window.parent.postMessage({ type: 'offgrid:ready' }, parentOrigin)
})()
