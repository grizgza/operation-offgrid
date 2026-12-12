(() => {
  try {
    document.documentElement.dataset.theme = localStorage.getItem('nomad:theme') === 'dark' ? 'dark' : 'light'
  } catch {}
  const romSelect = document.querySelector('#rom')
  const coreSelect = document.querySelector('#core')
  const startButton = document.querySelector('#start')
  const launcher = document.querySelector('#launcher')
  const message = document.querySelector('#message')
  const emulatorShell = document.querySelector('#emulator-shell')
  const fullscreenButton = document.querySelector('#fullscreen')
  const game = document.querySelector('#game')
  const systems = {
    nes: 'Nintendo Entertainment System',
    snes: 'Super Nintendo (Snes9x)',
    segaMD: 'Sega Genesis / Master System',
    gb: 'Game Boy / Game Boy Color',
    gba: 'Game Boy Advance',
  }
  let roms = []
  let simulatedFullscreen = false
  let previousScroll = { x: 0, y: 0 }
  let wasNativeFullscreen = false
  let handheldLayoutFrame = 0

  const fullscreenIcons = {
    enter: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
    exit: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v5H3M16 3v5h5M8 21v-5H3m13 5v-5h5"/></svg>',
  }

  function syncFullscreenState() {
    const nativeActive = document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell
    const exitedNativeFullscreen = wasNativeFullscreen && !nativeActive
    wasNativeFullscreen = nativeActive
    if (nativeActive) simulatedFullscreen = false
    const active = nativeActive || simulatedFullscreen
    document.body.classList.toggle('player-fullscreen', active)
    document.documentElement.classList.toggle('player-fullscreen', active)
    document.body.classList.toggle('player-fullscreen-simulated', simulatedFullscreen && !nativeActive)
    document.documentElement.classList.toggle('player-fullscreen-simulated', simulatedFullscreen && !nativeActive)
    fullscreenButton.setAttribute('aria-pressed', String(active))
    fullscreenButton.setAttribute('aria-label', active ? 'Exit Fullscreen' : 'Fullscreen')
    fullscreenButton.replaceChildren()
    fullscreenButton.insertAdjacentHTML('afterbegin', fullscreenIcons[active ? 'exit' : 'enter'])
    const label = document.createElement('span')
    label.textContent = active ? 'Exit Fullscreen' : 'Fullscreen'
    fullscreenButton.append(label)
    scheduleHandheldControlLayout()
    if (exitedNativeFullscreen) requestAnimationFrame(() => window.scrollTo(previousScroll.x, previousScroll.y))
  }

  function enterSimulatedFullscreen() {
    previousScroll = { x: window.scrollX, y: window.scrollY }
    document.body.style.setProperty('--nomad-scroll-lock-top', `${-previousScroll.y}px`)
    simulatedFullscreen = true
    syncFullscreenState()
    window.scrollTo(0, 0)
  }

  function exitSimulatedFullscreen() {
    simulatedFullscreen = false
    syncFullscreenState()
    document.body.style.removeProperty('--nomad-scroll-lock-top')
    requestAnimationFrame(() => window.scrollTo(previousScroll.x, previousScroll.y))
  }

  function syncHandheldControlLayout() {
    const portraitFullscreen = document.body.classList.contains('player-fullscreen')
      && window.matchMedia('(orientation: portrait) and (max-width: 900px)').matches
    const controlParent = game.querySelector('.ejs_virtualGamepad_parent')
    const canvas = game.querySelector('canvas')
    if (!portraitFullscreen || !controlParent || !canvas) {
      game.classList.remove('nomad-handheld-controls')
      game.style.removeProperty('--nomad-controller-shoulder-top')
      game.style.removeProperty('--nomad-controller-main-top')
      game.style.removeProperty('--nomad-controller-bottom-top')
      return
    }

    game.classList.add('nomad-handheld-controls')
    const gameRect = game.getBoundingClientRect()
    const canvasRect = canvas.getBoundingClientRect()
    const screenBottom = Math.max(0, canvasRect.bottom - gameRect.top)
    // Measure the actual native controller cluster for this console/core. The
    // group composition and spacing differ between NES, SNES, Genesis and GB;
    // moving the existing parent keeps EmulatorJS's mappings and multitouch
    // listeners intact without guessing at console-specific pixel offsets.
    const controlNodes = [...game.querySelectorAll('.ejs_virtualGamepad_button, .ejs_dpad_main')]
      .map((node) => ({ node, rect: node.getBoundingClientRect(), style: getComputedStyle(node) }))
      .filter(({ rect, style }) => style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 1 && rect.height > 1)
    if (!controlNodes.length) return

    const controlTop = Math.min(...controlNodes.map(({ rect }) => rect.top))
    const controlBottom = Math.max(...controlNodes.map(({ rect }) => rect.bottom))
    const parentRect = controlParent.getBoundingClientRect()
    const controlOffset = controlTop - parentRect.top
    const controllerHeight = controlBottom - controlTop
    const remainingHeight = Math.max(0, game.clientHeight - screenBottom)
    const gap = remainingHeight >= controllerHeight ? (remainingHeight - controllerHeight) / 2 : 4
    const clusterTop = Math.max(screenBottom + 4, Math.min(screenBottom + gap, game.clientHeight - controllerHeight))
    const parentTop = clusterTop - controlOffset
    game.style.setProperty('--nomad-controller-parent-top', `${parentTop}px`)
  }

  function scheduleHandheldControlLayout() {
    if (handheldLayoutFrame) return
    handheldLayoutFrame = requestAnimationFrame(() => {
      handheldLayoutFrame = 0
      syncHandheldControlLayout()
    })
  }

  async function toggleFullscreen() {
    const nativeActive = document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell
    if (simulatedFullscreen && !nativeActive) {
      exitSimulatedFullscreen()
      return
    }
    if (nativeActive) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen()
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen()
        syncFullscreenState()
      } catch {
        status('The browser could not exit native fullscreen. Use the fullscreen control again or press Escape.', true)
      }
      return
    }

    previousScroll = { x: window.scrollX, y: window.scrollY }
    try {
      if (emulatorShell.requestFullscreen) await emulatorShell.requestFullscreen({ navigationUI: 'hide' })
      else if (emulatorShell.webkitRequestFullscreen) await emulatorShell.webkitRequestFullscreen()
      if (document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell) {
        syncFullscreenState()
        return
      }
    } catch {
      // iPhone browsers commonly omit element fullscreen or reject it. The
      // local fixed-position fallback keeps gameplay available in that case.
    }
    enterSimulatedFullscreen()
  }

  function status(value, failed = false) {
    message.textContent = value
    message.dataset.error = failed ? 'true' : 'false'
  }

  function fillCores(selected) {
    coreSelect.replaceChildren(...Object.entries(systems).map(([value, label]) => {
      const option = document.createElement('option')
      option.value = value
      option.textContent = label
      option.selected = value === selected
      return option
    }))
  }

  function selectedRom() {
    return roms.find((rom) => `${rom.locationId}:${rom.path}` === romSelect.value)
  }

  function updateSelection() {
    const rom = selectedRom()
    startButton.disabled = !rom || !window.EJS_INSTALLATION
    if (rom) {
      fillCores(rom.core)
      status(`${rom.name} · ${(rom.size / (1024 * 1024)).toFixed(1)} MiB`)
    }
  }

  async function loadLibrary() {
    try {
      const initial = new URLSearchParams(location.search)
      const query = new URLSearchParams()
      for (const key of ['rom', 'locationId', 'core']) if (initial.has(key)) query.set(key === 'rom' ? 'path' : key, initial.get(key))
      const response = await fetch(`/api/emulatorjs/roms${query.size ? `?${query}` : ''}`, { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      roms = data.roms || []
      window.EJS_INSTALLATION = data.installation || null
      const options = roms.map((rom) => {
        const option = document.createElement('option')
        option.value = `${rom.locationId}:${rom.path}`
        option.textContent = `${rom.path} — ${rom.locationLabel} (${rom.extension}, ${(rom.size / (1024 * 1024)).toFixed(1)} MiB)`
        return option
      })
      romSelect.replaceChildren(...options)
      if (!roms.length) {
        const empty = document.createElement('option')
        empty.textContent = 'No supported ROM files found in shared ROMs folder'
        empty.value = ''
        romSelect.append(empty)
        status('Add a ROM in the File Sharing app under the shared ROMs folder.', true)
        startButton.disabled = true
        return
      }
      const selected = roms.find((rom) => rom.path === initial.get('rom') && rom.locationId === (initial.get('locationId') || 'internal-shared'))
      if (selected) romSelect.value = `${selected.locationId}:${selected.path}`
      updateSelection()
      const selectedCore = initial.get('core')
      if (selectedCore && Object.hasOwn(systems, selectedCore)) coreSelect.value = selectedCore
    } catch (error) {
      status(`Could not load the shared ROM library: ${error.message}`, true)
    }
  }

  function startGame() {
    const rom = selectedRom()
    if (!rom) return
    const core = coreSelect.value
    const path = encodeURIComponent(rom.path)
    const install = window.EJS_INSTALLATION
    if (!install) {
      status('The local EmulatorJS runtime is not installed. Open Settings → Apps to install it.', true)
      return
    }

    startButton.disabled = true
    romSelect.disabled = true
    coreSelect.disabled = true
    launcher.hidden = true
    document.body.classList.add('emulator-active')
    status(`Loading ${rom.name} with ${systems[core]} from local storage. When ready, tap the in-player Start Game control to activate audio.`)
    game.replaceChildren()

    window.EJS_player = '#game'
    window.EJS_core = core
    window.EJS_gameUrl = `/api/emulatorjs/rom?path=${path}&locationId=${encodeURIComponent(rom.locationId)}`
    window.EJS_gameName = rom.name
    window.EJS_pathtodata = `/emulatorjs/${install}/data/`
    window.EJS_startOnLoaded = false
    window.EJS_startButtonName = 'Start Game'
    window.EJS_disableAutoLang = true
    window.EJS_disableDatabases = true
    window.EJS_threads = false
    window.EJS_volume = 0.5
    window.EJS_gameID = Array.from(rom.path).reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619), 2166136261) >>> 0
    window.EJS_ready = () => status(`${rom.name} is ready. Tap the in-player Start Game control to begin with audio.`)
    window.EJS_onGameStart = () => status(`Playing ${rom.name} offline.`)

    const script = document.createElement('script')
    script.src = `${window.EJS_pathtodata}loader.js`
    script.onerror = () => status('The local EmulatorJS loader could not be opened. Reinstall the verified runtime from Settings → Apps.', true)
    document.head.append(script)
  }

  romSelect.addEventListener('change', updateSelection)
  startButton.addEventListener('click', startGame)
  fullscreenButton.addEventListener('click', toggleFullscreen)
  document.addEventListener('fullscreenchange', syncFullscreenState)
  document.addEventListener('webkitfullscreenchange', syncFullscreenState)
  window.addEventListener('resize', scheduleHandheldControlLayout, { passive: true })
  window.addEventListener('orientationchange', scheduleHandheldControlLayout, { passive: true })
  new MutationObserver(scheduleHandheldControlLayout).observe(game, { childList: true, subtree: true })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && simulatedFullscreen) exitSimulatedFullscreen()
  })
  window.addEventListener('error', (event) => {
    if (event.filename && event.filename.startsWith(location.origin) && !/^ResizeObserver loop/.test(event.message)) {
      const detail = event.message ? ` (${event.message})` : ''
      status(`A local emulator asset failed to load${detail}. Reinstall the verified runtime or check that the selected core is supported.`, true)
    }
  })
  window.addEventListener('unhandledrejection', (event) => {
    const detail = event.reason instanceof Error ? ` (${event.reason.message})` : ''
    status(`The game failed to initialize${detail}. Confirm the ROM is valid and any required BIOS is available in your shared library.`, true)
  })
  loadLibrary()
})()
