(() => {
  try {
    document.documentElement.dataset.theme = localStorage.getItem('nomad:theme') === 'dark' ? 'dark' : 'light'
  } catch {}
  const $ = (selector) => document.querySelector(selector)
  const status = $('#library-status')
  const games = $('#games')
  const categories = $('#categories')
  const diagnostics = $('#library-diagnostics')
  const returnStateKey = 'nomad-retro-library-state'
  const returnFlagKey = 'nomad-retro-library-return'
  let returnState = null
  try {
    if (sessionStorage.getItem(returnFlagKey) === '1') {
      returnState = JSON.parse(sessionStorage.getItem(returnStateKey) || 'null')
      sessionStorage.removeItem(returnFlagKey)
    }
  } catch {}
  const state = { view: 'all', console: 'all', search: '', sort: 'title', locationId: '', layout: 'grid', offset: 0, total: 0, selected: null, pending: false, preferenceLoaded: false, restoreOffset: 0, restoreScroll: null, launchPending: false }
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

  function apiToken() {
    const item = document.cookie.split('; ').find((value) => value.startsWith('XSRF-TOKEN='))
    return item ? decodeURIComponent(item.slice('XSRF-TOKEN='.length)) : ''
  }

  async function post(url, body) {
    const response = await fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': apiToken() }, body: JSON.stringify(body) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || `Request failed (HTTP ${response.status})`)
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
    art.setAttribute('aria-label', `${consoleNames[game.console] || 'Retro'} artwork placeholder`)
    const glyph = document.createElement('span')
    glyph.className = 'cover-glyph'
    glyph.setAttribute('aria-hidden', 'true')
    glyph.textContent = ({ snes: 'S', segaMD: '16', nes: '8', gba: 'A', gbc: 'C', gb: 'B' })[game.console] || '▶'
    const mark = document.createElement('span')
    mark.className = 'cover-console'
    mark.textContent = consoleNames[game.console] || 'Retro'
    const title = document.createElement('strong')
    title.textContent = game.title
    art.append(glyph, mark, title)
    return art
  }

  function launchUrl(game) {
    const query = new URLSearchParams({ rom: game.path, core: game.core, locationId: game.locationId, from: 'library' })
    return `/retro-gaming/launch?${query}`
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
      if (state.launchPending) {
        event.preventDefault()
        return
      }
      saveReturnState()
      state.launchPending = true
      for (const other of document.querySelectorAll('.game-launch')) other.setAttribute('aria-disabled', 'true')
    })
    return link
  }

  function renderGame(game) {
    const card = document.createElement('article')
    card.className = 'game-card'
    card.dataset.gameId = game.id
    const cover = launchLink(game, 'game-cover game-launch', `Play ${game.title}`)
    if (game.artworkPath) {
      const image = document.createElement('img')
      image.loading = 'lazy'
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
    actions.append(button(game.favorite ? '★ Favorited' : '☆ Favorite', () => toggleFavorite(game), 'favorite-button'), button('Details', () => showDetails(game)))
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

  function showDetails(game) {
    state.selected = game
    const panel = $('#details')
    panel.replaceChildren()
    const close = button('Close', () => { panel.hidden = true }, 'details-close')
    const title = document.createElement('h2'); title.textContent = game.title
    const info = document.createElement('p'); info.textContent = `${consoleNames[game.console] || game.console} · ${game.locationLabel} · ${game.path} · ${game.extension} · ${(game.size / 1048576).toFixed(1)} MiB`
    const actions = document.createElement('div'); actions.className = 'game-actions'
    actions.append(button(game.favorite ? 'Remove from Favorites' : 'Add to Favorites', () => toggleFavorite(game)), button(game.artworkPath ? 'Replace artwork' : 'Download artwork', async () => {
      await runArtwork('game', game.console, game.id, Boolean($('#artwork-replace').checked) || Boolean(game.artworkPath))
      const params = new URLSearchParams({ search: game.title, limit: '100' })
      const response = await fetch(`/api/emulatorjs/library?${params}`, { credentials: 'same-origin', cache: 'no-store' })
      const data = await response.json()
      const updated = data.games?.find((item) => item.id === game.id)
      if (updated) showDetails(updated)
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
        if (updated) showDetails(updated)
        await load(false)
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
    panel.hidden = false
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  async function toggleFavorite(game) {
    try {
      await post(`/api/emulatorjs/library/${encodeURIComponent(game.id)}`, { action: 'favorite', favorite: !game.favorite })
      await load(true)
      if (state.selected?.id === game.id) state.selected.favorite = !game.favorite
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

  async function load(append) {
    if (state.pending) return
    state.pending = true
    if (!append) { state.offset = 0; games.replaceChildren() }
    status.dataset.error = 'false'
    status.textContent = 'Scanning configured ROM locations…'
    const params = new URLSearchParams({ search: state.search, console: state.console, view: state.view, sort: state.sort, locationId: state.locationId, offset: String(state.offset), limit: '48' })
    try {
      const response = await fetch(`/api/emulatorjs/library?${params}`, { credentials: 'same-origin', cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
      const scan = data.scan || { discovered: data.total || 0, skipped: 0, inaccessibleCount: 0, inaccessible: [] }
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
        if (previous !== `${state.layout}:${state.sort}:${state.locationId}`) { state.pending = false; await load(false); return }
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
      $('#load-more').hidden = state.offset >= state.total
      status.textContent = data.total ? `${data.total.toLocaleString()} game${data.total === 1 ? '' : 's'}${state.search ? ' found' : ''} · ${scan.discovered.toLocaleString()} supported files discovered` : scan.inaccessibleCount ? 'No games are currently available because one or more ROM locations could not be read. See scan details below.' : 'No supported games found. Check the configured ROM locations, supported file extensions, and scan details below.'
    } catch (error) { state.restoreOffset = 0; status.textContent = `Could not load the game library: ${error.message}`; status.dataset.error = 'true' }
    finally {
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
  window.addEventListener('pageshow', () => {
    try { sessionStorage.removeItem(returnFlagKey) } catch {}
    state.launchPending = false
    for (const link of document.querySelectorAll('.game-launch')) link.removeAttribute('aria-disabled')
  })
  load(false)
})()
