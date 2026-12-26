(() => {
  function syncTheme() {
    let theme = 'light'
    try { theme = localStorage.getItem('nomad:theme') === 'dark' ? 'dark' : 'light' } catch {}
    document.documentElement.dataset.theme = theme
    const logo = document.querySelector('#retro-brand-logo')
    if (logo) logo.src = theme === 'dark' ? '/branding/operation-offgrid-dark-transparent.png' : '/branding/operation-offgrid-light-transparent.png'
  }
  syncTheme()
  window.addEventListener('storage', (event) => { if (event.key === 'nomad:theme') syncTheme() })
  const $ = (selector) => document.querySelector(selector)
  const status = $('#library-status')
  const games = $('#games')
  const categories = $('#categories')
  const diagnostics = $('#library-diagnostics')
  const returnStateKey = 'nomad-retro-library-state'
  const returnFlagKey = 'nomad-retro-library-return'
  const diagnosticsKey = 'nomad-retro-diagnostics'
  if (new URLSearchParams(location.search).get('diagnostics') === '1') {
    try { sessionStorage.setItem(diagnosticsKey, '1') } catch {}
    history.replaceState(history.state, '', `${location.pathname}${location.hash}`)
  }
  let returnState = null
  try {
    if (sessionStorage.getItem(returnFlagKey) === '1') {
      returnState = JSON.parse(sessionStorage.getItem(returnStateKey) || 'null')
      sessionStorage.removeItem(returnFlagKey)
    }
  } catch {}
  const state = { view: 'all', console: 'all', search: '', sort: 'title', locationId: '', layout: 'grid', offset: 0, total: 0, selected: null, expandedId: null, pending: false, preferenceLoaded: false, restoreOffset: 0, restoreScroll: null, launchPending: false }
  if (returnState && typeof returnState === 'object') {
    state.view = ['all', 'favorites', 'recent'].includes(returnState.view) ? returnState.view : 'all'
    state.console = typeof returnState.console === 'string' ? returnState.console.slice(0, 32) : 'all'
    state.search = typeof returnState.search === 'string' ? returnState.search.slice(0, 300) : ''
    state.sort = returnState.sort === 'recent' ? 'recent' : 'title'
    state.locationId = typeof returnState.locationId === 'string' ? returnState.locationId.slice(0, 128) : ''
    state.layout = returnState.layout === 'list' ? 'list' : 'grid'
    state.preferenceLoaded = true
    state.restoreOffset = Math.min(10000, Math.max(0, Number(returnState.offset) || 0))
    state.restoreScroll = Math.min(1000000, Math.max(0, Number(returnState.scrollY) || 0))
    $('#search').value = state.search
    $('#sort').value = state.sort
    $('#location').value = state.locationId
    $('#grid-view').setAttribute('aria-pressed', String(state.layout === 'grid'))
    $('#list-view').setAttribute('aria-pressed', String(state.layout === 'list'))
  }
  const consoleNames = { nes: 'NES', snes: 'Super Nintendo', segaMD: 'Sega Genesis', gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance' }
  const rightsNote = document.createElement('p')
  rightsNote.className = 'artwork-rights'
  rightsNote.textContent = 'Artwork is user-downloaded from Libretro Thumbnails. Copyright remains with the game publishers and developers; the archive does not grant a blanket redistribution license.'
  $('#download-artwork').parentElement.before(rightsNote)
  let timer
  let requestController = null
  let requestVersion = 0
  let scanTimer = null
  let nextCursor = null
  let scanRevision = null
  const pageCache = new Map()
  const cacheLifetime = 60000
  function cachePage(key, data) {
    if (pageCache.size >= 24) pageCache.delete(pageCache.keys().next().value)
    pageCache.set(key, { data, expires: Date.now() + cacheLifetime })
  }
  async function fetchPage(params, signal) {
    const key = params.toString()
    const cached = pageCache.get(key)
    if (cached && cached.expires > Date.now()) return cached.data
    const response = await fetch(`/api/emulatorjs/library?${key}`, { credentials: 'same-origin', cache: 'no-store', signal })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
    // A scan may change the result while it is in progress.
    if (!data.scan?.running) cachePage(key, data)
    return data
  }

  function apiToken() {
    const item = document.cookie.split('; ').find((value) => value.startsWith('XSRF-TOKEN='))
    return item ? decodeURIComponent(item.slice('XSRF-TOKEN='.length)) : ''
  }

  async function post(url, body) {
    const response = await fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': apiToken() }, body: JSON.stringify(body) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || `Request failed (HTTP ${response.status})`)
    pageCache.clear()
    return data
  }

  function button(label, action, className = '') {
    const node = document.createElement('button')
    node.type = 'button'
    node.textContent = label
    node.className = className
    node.addEventListener('click', action)
    return node
  }

  function fallbackArt(game) {
    const art = document.createElement('div')
    art.className = `cover-fallback console-${game.console}`
    art.setAttribute('aria-label', `${consoleNames[game.console] || game.console}: ${game.title}`)
    const icons = { nes: 'nes', snes: 'snes', segaMD: 'genesis', gb: 'gb', gbc: 'gbc', gba: 'gba' }
    const icon = Object.hasOwn(icons, game.console) ? icons[game.console] : null
    if (icon) {
      const image = document.createElement('img')
      image.className = 'cover-console-art'
      image.alt = ''
      image.setAttribute('aria-hidden', 'true')
      image.loading = 'lazy'
      image.decoding = 'async'
      image.src = `/emulatorjs/console-${icon}-v1.webp`
      image.addEventListener('error', () => image.remove(), { once: true })
      art.append(image)
    }
    const mark = document.createElement('span')
    mark.className = 'cover-console'
    mark.textContent = consoleNames[game.console] || 'Retro'
    const copy = document.createElement('div')
    copy.className = 'cover-copy'
    const title = document.createElement('strong')
    title.textContent = game.title
    title.title = game.title
    copy.append(mark, title)
    art.append(copy)
    return art
  }

  function launchUrl(game) {
    const query = new URLSearchParams({ rom: game.path, core: game.core, locationId: game.locationId, from: 'library', fullscreen: '1', spa: '1' })
    try { if (sessionStorage.getItem(diagnosticsKey) === '1') query.set('diagnostics', '1') } catch {}
    return `/retro-gaming/launch?${query}`
  }

  function requestFullscreenFromSelection() {
    const root = document.documentElement
    try {
      if (root.requestFullscreen) return root.requestFullscreen({ navigationUI: 'hide' }).then(() => document.fullscreenElement === root).catch(() => false)
      if (root.webkitRequestFullscreen) return Promise.resolve(root.webkitRequestFullscreen()).then(() => document.webkitFullscreenElement === root).catch(() => false)
    } catch {}
    return Promise.resolve(false)
  }

  async function launchPlayerInPlace(url) {
    // Start the native request synchronously inside the original trusted tap.
    // The document root remains mounted while the library view becomes player.
    const fullscreen = requestFullscreenFromSelection()
    window.__nomadInitialFullscreenPromise = fullscreen
    window.__nomadInlinePlayer = true
    const waiting = document.createElement('div')
    waiting.className = 'retro-launch-preparing'
    waiting.setAttribute('role', 'status')
    waiting.innerHTML = '<span class="retro-launch-preparing-spinner" aria-hidden="true"></span><strong>Opening game…</strong>'
    document.body.append(waiting)
    try {
      const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', redirect: 'follow' })
      if (!response.ok) throw new Error(`The selected game could not be opened (HTTP ${response.status}).`)
      const destination = new URL(response.url, location.href)
      if (destination.origin !== location.origin || destination.pathname !== '/retro-gaming/player') throw new Error('The game launch returned an unexpected destination.')
      const html = await response.text()
      const playerDocument = new DOMParser().parseFromString(html, 'text/html')
      if (!playerDocument.querySelector('#emulator-shell, #launch-overlay')) throw new Error('The game player could not be prepared. Return to the library and try again.')

      window.removeEventListener('pageshow', onLibraryPageShow)
      history.pushState({ nomadRetroPlayer: true }, '', destination.href)
      document.title = playerDocument.title
      document.querySelectorAll('link[rel="stylesheet"][href*="/emulatorjs/library.css"]').forEach((link) => link.remove())
      document.querySelector('#offgrid-shared-styles')?.remove()
      const playerStyles = document.createElement('link')
      playerStyles.rel = 'stylesheet'
      playerStyles.href = '/emulatorjs/player.css'
      document.head.append(playerStyles)
      await new Promise((resolve) => {
        if (playerStyles.sheet) resolve()
        else { playerStyles.addEventListener('load', resolve, { once: true }); playerStyles.addEventListener('error', resolve, { once: true }) }
      })
      document.body.className = ''
      document.body.innerHTML = playerDocument.body.innerHTML
      document.body.querySelectorAll('script').forEach((script) => script.remove())
      const nativeFullscreen = await fullscreen
      if (nativeFullscreen) document.dispatchEvent(new Event('fullscreenchange'))
      else document.body.classList.add('player-fullscreen', 'player-fullscreen-simulated')
      const playerScript = document.createElement('script')
      playerScript.src = '/emulatorjs/player.js'
      document.body.append(playerScript)
    } catch (error) {
      waiting.remove()
      window.__nomadInlinePlayer = false
      window.__nomadInitialFullscreenPromise = null
      // Reconcile only while this library is visible. The server coalesces scans and
  // returns indexed results immediately; no polling is needed on the player.
  setInterval(async () => {
    if (document.hidden || state.pending || state.launchPending || !games.isConnected) return
    try {
      const params = pageParams(null)
      params.set('limit', '1')
      const response = await fetch(`/api/emulatorjs/library?${params}`, { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) return
      const data = await response.json()
      if (data.scan?.running) { scheduleScanCheck(); return }
      if (scanRevision !== null && data.scan?.revision !== scanRevision) {
        scanRevision = data.scan.revision
        pageCache.clear()
        status.textContent = 'Library changes detected. Refresh the library to see updated games.'
      }
    } catch { /* retry on the next visible interval */ }
  }, 60000)
  window.addEventListener('pageshow', onLibraryPageShow)
      try { if (document.fullscreenElement) await document.exitFullscreen() } catch {}
      state.launchPending = false
      for (const other of document.querySelectorAll('.game-launch')) other.removeAttribute('aria-disabled')
      status.textContent = error instanceof Error ? error.message : 'The selected game could not be opened.'
      status.dataset.error = 'true'
    }
  }

  function saveReturnState() {
    try {
      sessionStorage.setItem(returnStateKey, JSON.stringify({ view: state.view, console: state.console, search: state.search, sort: state.sort, locationId: state.locationId, layout: state.layout, offset: state.offset, scrollY: window.scrollY }))
      sessionStorage.removeItem(returnFlagKey)
    } catch {}
  }

  function stopRestore() {
    state.restoreOffset = 0
    state.restoreScroll = null
  }

  function launchLink(game, className, label) {
    const link = document.createElement('a')
    link.className = className
    link.href = launchUrl(game)
    link.setAttribute('aria-label', label)
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (state.launchPending) {
        event.preventDefault()
        return
      }
      event.preventDefault()
      saveReturnState()
      state.launchPending = true
      for (const other of document.querySelectorAll('.game-launch')) other.setAttribute('aria-disabled', 'true')
      void launchPlayerInPlace(link.href)
    })
    return link
  }

  function renderGame(game, index) {
    const card = document.createElement('article')
    card.className = 'game-card'
    card.dataset.gameId = game.id
    const cover = launchLink(game, 'game-cover game-launch', `Play ${game.title}`)
    if (game.artworkPath) {
      const image = document.createElement('img')
      image.loading = state.offset === 0 && index < 8 ? 'eager' : 'lazy'
      image.decoding = 'async'
      image.fetchPriority = state.offset === 0 && index < 4 ? 'high' : 'low'
      image.alt = `${game.title} cover`
      image.src = `/api/emulatorjs/library/${encodeURIComponent(game.id)}/artwork`
      image.addEventListener('error', () => image.replaceWith(fallbackArt(game)), { once: true })
      cover.append(image)
    } else cover.append(fallbackArt(game))
    const playOverlay = document.createElement('span')
    playOverlay.className = 'game-play-overlay'
    playOverlay.setAttribute('aria-hidden', 'true')
    playOverlay.textContent = '▶ Play'
    cover.append(playOverlay)
    const body = document.createElement('div')
    body.className = 'game-card-body'
    const heading = document.createElement('h3')
    const titleLink = launchLink(game, 'game-title-link game-launch', `Play ${game.title}`)
    titleLink.textContent = game.title
    heading.append(titleLink)
    const meta = document.createElement('p')
    meta.textContent = `${consoleNames[game.console] || game.console} · ${game.locationLabel} · ${(game.size / 1048576).toFixed(1)} MiB`
    const actions = document.createElement('div')
    actions.className = 'game-actions'
    const detailsButton = button('Details', () => showDetails(game, card, detailsButton), 'details-toggle')
    detailsButton.setAttribute('aria-expanded', 'false')
    actions.append(button(game.favorite ? '★ Favorited' : '☆ Favorite', () => toggleFavorite(game), 'favorite-button'), detailsButton)
    body.append(heading, meta)
    if (game.artworkSourceUrl) {
      const credit = document.createElement('a')
      credit.className = 'art-credit-link'
      credit.href = game.artworkSourceUrl
      credit.target = '_blank'
      credit.rel = 'noopener noreferrer'
      credit.textContent = 'Artwork source'
      body.append(credit)
    }
    body.append(actions)
    card.append(cover, body)
    return card
  }

  function closeDetails(panel, detailsButton, immediate = false) {
    if (!panel) return
    detailsButton?.setAttribute('aria-expanded', 'false')
    detailsButton?.removeAttribute('aria-controls')
    if (detailsButton) detailsButton.textContent = 'Details'
    if (state.expandedId === panel.dataset.gameId) {
      state.expandedId = null
      state.selected = null
    }
    if (immediate) { panel.remove(); return }
    panel.style.maxHeight = `${panel.scrollHeight}px`
    panel.classList.remove('is-open')
    panel.classList.add('is-closing')
    requestAnimationFrame(() => { panel.style.maxHeight = '0px' })
    window.setTimeout(() => panel.remove(), 240)
  }

  function showDetails(game, card, detailsButton) {
    const existing = [...games.querySelectorAll('.game-details')].find((panel) => panel.dataset.gameId === game.id)
    if (existing && state.expandedId === game.id) {
      closeDetails(existing, detailsButton)
      return
    }
    const previous = games.querySelector('.game-details')
    if (previous) {
      const previousCard = [...games.querySelectorAll('.game-card')].find((item) => item.dataset.gameId === previous.dataset.gameId)
      const previousButton = previousCard?.querySelector('.details-toggle')
      closeDetails(previous, previousButton, true)
    }
    state.selected = game
    state.expandedId = game.id
    const panel = document.createElement('section')
    panel.className = 'game-details'
    panel.dataset.gameId = game.id
    panel.id = `game-details-${Date.now()}-${Math.random().toString(36).slice(2)}`
    panel.setAttribute('aria-label', `${game.title} details`)
    detailsButton.classList.add('details-toggle')
    detailsButton.textContent = 'Hide details'
    detailsButton.setAttribute('aria-expanded', 'true')
    detailsButton.setAttribute('aria-controls', panel.id)
    const close = button('Close details', () => closeDetails(panel, detailsButton), 'details-close')
    const title = document.createElement('h2'); title.textContent = game.title
    const info = document.createElement('p'); info.textContent = `${consoleNames[game.console] || game.console} · ${game.locationLabel} · ${game.path} · ${game.extension} · ${(game.size / 1048576).toFixed(1)} MiB`
    const actions = document.createElement('div'); actions.className = 'game-actions'
    actions.append(button(game.favorite ? 'Remove from Favorites' : 'Add to Favorites', () => toggleFavorite(game)), button(game.artworkPath ? 'Replace artwork' : 'Download artwork', async () => {
      await runArtwork('game', game.console, game.id, Boolean($('#artwork-replace').checked) || Boolean(game.artworkPath))
      const params = new URLSearchParams({ search: game.title, limit: '100' })
      const response = await fetch(`/api/emulatorjs/library?${params}`, { credentials: 'same-origin', cache: 'no-store' })
      const data = await response.json()
      const updated = data.games?.find((item) => item.id === game.id)
      if (updated) {
        await load(false)
        const updatedCard = [...games.querySelectorAll('.game-card')].find((item) => item.dataset.gameId === updated.id)
        const updatedButton = updatedCard?.querySelector('.details-toggle')
        if (updatedCard && updatedButton) showDetails(updated, updatedCard, updatedButton)
      }
    }))
    panel.append(close, title, info, actions)
    const manual = document.createElement('section')
    manual.className = 'manual-artwork'
    const choose = button('Choose artwork manually', async () => {
      choose.disabled = true
      manualStatus.textContent = 'Looking up this console’s box art…'
      try {
        const response = await fetch(`/api/emulatorjs/artwork/candidates/${encodeURIComponent(game.id)}`, { credentials: 'same-origin', cache: 'no-store' })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
        options.replaceChildren(...data.candidates.map((candidate) => {
          const option = new Option(`${candidate.file} · ${candidate.region}${candidate.revision}${candidate.regionMismatch ? ' · different region' : ''} · ${candidate.strategy}`, candidate.file)
          return option
        }))
        options.hidden = data.candidates.length === 0
        apply.hidden = data.candidates.length === 0
        manualStatus.textContent = data.candidates.length
          ? `${data.candidates.length} same-console candidates. Check the filename and region before selecting a cover.`
          : 'No plausible same-console artwork candidates were found for this title.'
        if (data.automatic?.reason === 'ambiguous') manualStatus.textContent = `${manualStatus.textContent} Automatic matching left this title unmatched because multiple covers were plausible.`
      } catch (error) { manualStatus.textContent = `Could not load artwork choices: ${error.message}` }
      finally { choose.disabled = false }
    })
    const options = document.createElement('select')
    options.setAttribute('aria-label', `Artwork candidate for ${game.title}`)
    options.hidden = true
    const apply = button('Download selected cover', async () => {
      if (!options.value) return
      const replace = Boolean(game.artworkPath)
      if (replace && !window.confirm(`Replace the current cover for ${game.title}?`)) return
      apply.disabled = true
      try {
        await post(`/api/emulatorjs/artwork/select/${encodeURIComponent(game.id)}`, { filename: options.value, replace })
        const params = new URLSearchParams({ search: game.title, limit: '100' })
        const response = await fetch(`/api/emulatorjs/library?${params}`, { credentials: 'same-origin', cache: 'no-store' })
        const data = await response.json()
        const updated = data.games?.find((item) => item.id === game.id)
        await load(false)
        const updatedCard = [...games.querySelectorAll('.game-card')].find((item) => item.dataset.gameId === game.id)
        const updatedButton = updatedCard?.querySelector('.details-toggle')
        if (updated && updatedCard && updatedButton) showDetails(updated, updatedCard, updatedButton)
      } catch (error) { manualStatus.textContent = `Could not install the selected cover: ${error.message}` }
      finally { apply.disabled = false }
    })
    apply.hidden = true
    const manualStatus = document.createElement('p')
    manualStatus.setAttribute('role', 'status')
    manualStatus.textContent = 'Choose a same-console cover when automatic matching is ambiguous or no exact title is available.'
    manual.append(choose, options, apply, manualStatus)
    panel.append(manual)
    if (game.artworkSourceUrl) {
      const credit = document.createElement('a'); credit.href = game.artworkSourceUrl; credit.target = '_blank'; credit.rel = 'noopener noreferrer'; credit.textContent = 'Artwork source and attribution (Libretro Thumbnails)'
      panel.append(credit)
    }
    // Keep the details as its own library-grid item so it can span the full
    // outer container instead of being constrained to the selected card.
    games.insertBefore(panel, card.nextSibling)
    panel.style.maxHeight = '0px'
    requestAnimationFrame(() => {
      panel.classList.add('is-open')
      panel.style.maxHeight = `${panel.scrollHeight}px`
    })
    panel.addEventListener('transitionend', (event) => {
      if (event.propertyName === 'max-height' && panel.classList.contains('is-open')) panel.style.maxHeight = 'none'
    })
  }

  async function toggleFavorite(game) {
    try {
      const updatedGame = { ...game, favorite: !game.favorite }
      await post(`/api/emulatorjs/library/${encodeURIComponent(game.id)}`, { action: 'favorite', favorite: updatedGame.favorite })
      const reopen = state.expandedId === game.id
      const scrollY = window.scrollY
      state.expandedId = null
      state.selected = null
      await load(false)
      if (reopen) {
        const updated = [...games.querySelectorAll('.game-card')].find((item) => item.dataset.gameId === game.id)
        const detailsButton = updated?.querySelector('.game-actions button.details-toggle')
        if (updated && detailsButton) showDetails(updatedGame, updated, detailsButton)
      }
      requestAnimationFrame(() => window.scrollTo(0, scrollY))
    } catch (error) { status.textContent = error.message; status.dataset.error = 'true' }
  }

  function renderCategories(data) {
    const count = data.categories.reduce((sum, item) => sum + item.count, 0)
    const entries = [
      { id: 'all', label: `All Games (${count})`, view: 'all' },
      { id: 'favorites', label: 'Favorites', view: 'favorites' },
      { id: 'recent', label: 'Recently Played', view: 'recent' },
      ...data.categories.map((item) => ({ id: item.console, label: `${consoleNames[item.console] || item.console} (${item.count})`, view: 'all' })),
    ]
    categories.replaceChildren(...entries.map((item) => button(item.label, () => {
      stopRestore()
      state.console = ['all', 'favorites', 'recent'].includes(item.id) ? 'all' : item.id
      state.view = item.view
      renderCategories(data)
      load(false)
    }, categoryIsActive(item) ? 'category active' : 'category')))
  }

  function categoryIsActive(item) {
    if (item.id === 'all') return state.view === 'all' && state.console === 'all'
    if (item.id === 'favorites' || item.id === 'recent') return state.view === item.id
    return state.view === 'all' && state.console === item.id
  }

  function pageParams(cursor, offset = 0) {
    const params = new URLSearchParams({ search: state.search, console: state.console, view: state.view, sort: state.sort, locationId: state.locationId, offset: String(offset), limit: '48' })
    if (cursor) { params.set('cursor', cursor); params.delete('offset') }
    return params
  }

  function scheduleScanCheck() {
    clearTimeout(scanTimer)
    scanTimer = setTimeout(async () => {
      if (document.hidden) { scheduleScanCheck(); return }
      try {
        const params = pageParams(null)
        params.set('limit', '1')
        const response = await fetch(`/api/emulatorjs/library?${params}`, { credentials: 'same-origin', cache: 'no-store' })
        if (!response.ok) return
        const data = await response.json()
        if (data.scan?.running) { scheduleScanCheck(); return }
        pageCache.clear()
        if (state.offset <= 48 && !state.pending) {
          const y = window.scrollY
          await load(false)
          requestAnimationFrame(() => window.scrollTo(0, y))
        } else status.textContent = 'Library scan finished. Refresh to see updated results.'
      } catch { /* a later navigation or manual refresh can retry */ }
    }, 1200)
  }

  async function load(append) {
    if (append && state.pending) return
    if (!append) {
      requestController?.abort()
      clearTimeout(scanTimer)
      state.offset = 0
      nextCursor = null
      state.expandedId = null
      state.selected = null
      games.replaceChildren()
    }
    const version = ++requestVersion
    const controller = new AbortController()
    requestController = controller
    state.pending = true
    status.dataset.error = 'false'
    status.textContent = append ? 'Loading more games…' : 'Loading indexed games…'
    const params = pageParams(append ? nextCursor : null, append && !nextCursor ? state.offset : 0)
    try {
      const data = await fetchPage(params, controller.signal)
      if (version !== requestVersion) return
      const scan = data.scan || { discovered: data.total || 0, skipped: 0, inaccessibleCount: 0, inaccessible: [] }
      scanRevision = scan.revision ?? scanRevision
      diagnostics.replaceChildren()
      diagnostics.hidden = !(scan.skipped || scan.inaccessibleCount)
      if (scan.skipped) {
        const skipped = document.createElement('span')
        skipped.textContent = `${scan.skipped} unsupported or empty file${scan.skipped === 1 ? '' : 's'} skipped. `
        diagnostics.append(skipped)
      }
      if (scan.inaccessibleCount) {
        const summary = document.createElement('strong')
        summary.textContent = `${scan.inaccessibleCount} ROM location${scan.inaccessibleCount === 1 ? '' : 's'} could not be scanned. Check Settings → Storage, confirm Termux storage access, and reconnect any unavailable card.`
        diagnostics.append(summary)
        for (const issue of (scan.inaccessible || []).slice(0, 5)) {
          const line = document.createElement('div')
          line.textContent = `${issue.path}: ${issue.reason}`
          diagnostics.append(line)
        }
        if (scan.inaccessibleCount > 5) {
          const more = document.createElement('div')
          more.textContent = `${scan.inaccessibleCount - 5} additional inaccessible paths are omitted.`
          diagnostics.append(more)
        }
      }
      if (!state.preferenceLoaded && data.preferences) {
        const previous = `${state.layout}:${state.sort}:${state.locationId}`
        state.layout = data.preferences.view === 'list' ? 'list' : 'grid'
        state.sort = data.preferences.sort === 'recent' ? 'recent' : 'title'
        state.locationId = typeof data.preferences.locationId === 'string' ? data.preferences.locationId : ''
        state.preferenceLoaded = true
        $('#sort').value = state.sort
        $('#grid-view').setAttribute('aria-pressed', String(state.layout === 'grid'))
        $('#list-view').setAttribute('aria-pressed', String(state.layout === 'list'))
        if (previous !== `${state.layout}:${state.sort}:${state.locationId}`) { void load(false); return }
      }
      if (!append) {
        renderCategories(data)
        const selected = state.locationId
        const options = [new Option('All storage locations', ''), ...data.locations.map((location) => new Option(`${location.label}${location.state === 'disconnected' ? ' (disconnected)' : location.state === 'unavailable' ? ' (unavailable)' : ''}`, location.id))]
        $('#location').replaceChildren(...options)
        $('#location').value = selected
      }
      games.classList.toggle('list-view', state.layout === 'list')
      games.append(...data.games.map(renderGame))
      state.total = data.total
      state.offset += data.games.length
      nextCursor = data.nextCursor
      $('#load-more').hidden = !nextCursor && state.offset >= state.total
      status.textContent = scan.running ? `Scanning ROM locations in the background · ${data.total.toLocaleString()} indexed games`
        : scan.error ? scan.error
        : data.total ? `${data.total.toLocaleString()} game${data.total === 1 ? '' : 's'}${state.search ? ' found' : ''}`
        : scan.inaccessibleCount ? 'No games are currently available because one or more ROM locations could not be read. See scan details below.'
        : 'No supported games found. Check the configured ROM locations and scan details below.'
      if (scan.running) scheduleScanCheck()
      if (nextCursor) {
        const next = pageParams(nextCursor)
        // One page ahead, cancelled with the current navigation request.
        setTimeout(() => { if (!controller.signal.aborted) void fetchPage(next, controller.signal).catch(() => {}) }, 100)
      }
    } catch (error) {
      if (controller.signal.aborted || version !== requestVersion) return
      state.restoreOffset = 0
      status.textContent = `Could not load the game library: ${error.message}`
      status.dataset.error = 'true'
    } finally {
      if (version === requestVersion) {
        state.pending = false
        if (state.restoreOffset > state.offset && state.offset < state.total) queueMicrotask(() => load(true))
        else if (state.restoreScroll !== null) {
          const scrollY = state.restoreScroll
          state.restoreOffset = 0
          state.restoreScroll = null
          requestAnimationFrame(() => window.scrollTo(0, scrollY))
        }
      }
    }
  }

  async function savePreferences() {
    try { await post('/api/emulatorjs/library/settings', { preferences: { view: state.layout, sort: state.sort, locationId: state.locationId } }) }
    catch (error) { status.textContent = `Could not save library preferences: ${error.message}`; status.dataset.error = 'true' }
  }

  function artworkSummary(job) {
    const strategyCounts = Object.entries(job.matchesByStrategy || {}).map(([name, count]) => `${name}: ${count}`).join(', ')
    const ambiguous = job.unmatchedReasons?.ambiguous || 0
    return `Artwork: ${job.processed}/${job.total} checked · ${job.matched} downloaded${strategyCounts ? ` (${strategyCounts})` : ''} · ${job.unmatched} unmatched${ambiguous ? ` (${ambiguous} ambiguous; choose artwork manually on a game’s Details panel)` : ''} · ${job.skipped} skipped · ${job.failed} failed${job.currentTitle ? ` · ${job.currentTitle}` : ''}`
  }

  async function runArtwork(scope, consoleName = '', gameId = '', replace = false, action = 'download') {
    const output = $('#artwork-status')
    const progress = $('#artwork-progress')
    const cancel = $('#cancel-artwork')
    const retry = $('#retry-artwork')
    $('#download-artwork').disabled = true
    retry.disabled = true
    cancel.hidden = false
    progress.hidden = false
    try {
      let job
      if (action === 'retry') job = (await post('/api/emulatorjs/artwork', { action: 'retry', replace })).job
      else job = (await post('/api/emulatorjs/artwork', { action: 'download', scope, console: consoleName, gameId, replace })).job
      while (job && ['running', 'cancelling'].includes(job.state)) {
        progress.max = Math.max(1, job.total)
        progress.value = job.processed
        output.textContent = artworkSummary(job)
        await new Promise((resolve) => setTimeout(resolve, 650))
        const response = await fetch('/api/emulatorjs/artwork/job', { credentials: 'same-origin', cache: 'no-store' })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
        job = data.job
      }
      if (job) {
        progress.max = Math.max(1, job.total)
        progress.value = job.processed
        output.textContent = `${artworkSummary(job)}${job.state === 'cancelled' ? ' · cancelled' : ''}${job.error ? ` · ${job.error}` : ''}`
        retry.hidden = job.failed === 0
      }
      if (action !== 'retry') await load(false)
    } catch (error) { output.textContent = `Artwork download could not run: ${error.message}`; output.dataset.error = 'true' }
    finally { $('#download-artwork').disabled = false; retry.disabled = false; cancel.hidden = true }
  }

  $('#search').addEventListener('input', (event) => { stopRestore(); state.search = event.target.value; clearTimeout(timer); timer = setTimeout(() => load(false), 220) })
  $('#sort').addEventListener('change', (event) => { stopRestore(); state.sort = event.target.value; savePreferences(); load(false) })
  $('#location').addEventListener('change', (event) => { stopRestore(); state.locationId = event.target.value; savePreferences(); load(false) })
  $('#grid-view').addEventListener('click', () => { stopRestore(); state.layout = 'grid'; $('#grid-view').setAttribute('aria-pressed', 'true'); $('#list-view').setAttribute('aria-pressed', 'false'); savePreferences(); load(false) })
  $('#list-view').addEventListener('click', () => { stopRestore(); state.layout = 'list'; $('#grid-view').setAttribute('aria-pressed', 'false'); $('#list-view').setAttribute('aria-pressed', 'true'); savePreferences(); load(false) })
  $('#load-more').addEventListener('click', () => load(true))
  $('#rescan').addEventListener('click', async () => { $('#rescan').disabled = true; try { await post('/api/emulatorjs/library/rescan', {}); state.offset = 0; await load(false) } catch (error) { status.textContent = error.message } finally { $('#rescan').disabled = false } })
  $('#download-artwork').addEventListener('click', () => { const selectedConsole = $('#artwork-console').value; runArtwork(selectedConsole ? 'console' : 'all', selectedConsole, '', $('#artwork-replace').checked) })
  $('#cancel-artwork').addEventListener('click', async () => { try { await post('/api/emulatorjs/artwork', { action: 'cancel' }) } catch (error) { $('#artwork-status').textContent = error.message } })
  $('#retry-artwork').addEventListener('click', () => runArtwork('retry', '', '', $('#artwork-replace').checked, 'retry'))
  function onLibraryPageShow() {
    syncTheme()
    try { sessionStorage.removeItem(returnFlagKey) } catch {}
    state.launchPending = false
    for (const link of document.querySelectorAll('.game-launch')) link.removeAttribute('aria-disabled')
  }
  // Reconcile only while this library is visible. The server coalesces scans and
  // returns indexed results immediately; no polling is needed on the player.
  setInterval(async () => {
    if (document.hidden || state.pending || state.launchPending || !games.isConnected) return
    try {
      const params = pageParams(null)
      params.set('limit', '1')
      const response = await fetch(`/api/emulatorjs/library?${params}`, { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) return
      const data = await response.json()
      if (data.scan?.running) { scheduleScanCheck(); return }
      if (scanRevision !== null && data.scan?.revision !== scanRevision) {
        scanRevision = data.scan.revision
        pageCache.clear()
        status.textContent = 'Library changes detected. Refresh the library to see updated games.'
      }
    } catch { /* retry on the next visible interval */ }
  }, 60000)
  window.addEventListener('pageshow', onLibraryPageShow)
  load(false)
})()
