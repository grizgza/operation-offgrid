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
  let fullscreenThemeSnapshot = undefined
  let nightOpsApplied = false

  const screenAspectRatios = {
    nes: [4, 3],
    snes: [4, 3],
    segaMD: [4, 3],
    gb: [10, 9],
    gba: [3, 2],
  }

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
    if (active && !nightOpsApplied) {
      fullscreenThemeSnapshot = document.documentElement.getAttribute('data-theme')
      document.documentElement.setAttribute('data-theme', 'dark')
      nightOpsApplied = true
    } else if (!active && nightOpsApplied) {
      if (fullscreenThemeSnapshot === null) document.documentElement.removeAttribute('data-theme')
      else document.documentElement.setAttribute('data-theme', fullscreenThemeSnapshot)
      fullscreenThemeSnapshot = undefined
      nightOpsApplied = false
    }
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
      for (const name of [
        '--nomad-controller-parent-top',
        '--nomad-primary-top',
        '--nomad-secondary-top',
        '--nomad-control-scale',
        '--nomad-action-scale',
        '--nomad-dpad-scale',
        '--nomad-shoulder-width',
        '--nomad-shoulder-height',
        '--nomad-shoulder-right-top',
        '--nomad-secondary-width',
        '--nomad-secondary-height',
        '--nomad-secondary-font-size',
        '--nomad-control-gap',
      ]) game.style.removeProperty(name)
      return
    }

    game.classList.add('nomad-handheld-controls')
    const gameRect = game.getBoundingClientRect()
    const canvasRect = canvas.getBoundingClientRect()
    const screenBottom = Math.max(0, canvasRect.bottom - gameRect.top)
    const [aspectWidth, aspectHeight] = screenAspectRatios[window.EJS_core] || [4, 3]
    const aspect = aspectWidth / aspectHeight
    const shoulderGap = 50
    const secondaryGap = 50
    const availableForControls = Math.max(0, game.clientHeight - screenBottom - 8)
    const preferredControlsHeight = 350
    const scale = Math.min(1, Math.max(0.7, availableForControls / preferredControlsHeight))
    const shoulderHeight = 50 * scale
    const primaryTop = shoulderHeight + shoulderGap * scale
    const primaryHeight = 156 * scale
    const secondaryTop = primaryTop + primaryHeight + secondaryGap * scale
    const actionScale = 1.2 * scale

    // Keep the existing canvas at the selected core's display ratio so
    // EmulatorJS can resize its output buffer without stretching or cropping
    // the game. Position its existing native controls after that measured
    // canvas, preserving the core-specific mappings and touch handlers.
    game.style.setProperty('--nomad-screen-aspect', `${aspectWidth} / ${aspectHeight}`)
    game.style.setProperty('--nomad-controller-parent-top', `${screenBottom + 8}px`)
    game.style.setProperty('--nomad-primary-top', `${primaryTop}px`)
    game.style.setProperty('--nomad-secondary-top', `${secondaryTop}px`)
    game.style.setProperty('--nomad-control-scale', `${scale}`)
    game.style.setProperty('--nomad-action-scale', `${actionScale}`)
    game.style.setProperty('--nomad-dpad-scale', `${1.2 * scale}`)
    game.style.setProperty('--nomad-shoulder-width', `${87.5 * scale}px`)
    game.style.setProperty('--nomad-shoulder-height', `${shoulderHeight}px`)
    game.style.setProperty('--nomad-shoulder-right-top', `${-primaryTop / actionScale}px`)
    game.style.setProperty('--nomad-secondary-width', `${50 * scale}px`)
    game.style.setProperty('--nomad-secondary-height', `${44 * scale}px`)
    game.style.setProperty('--nomad-secondary-font-size', `${13 * scale}px`)
    game.style.setProperty('--nomad-control-gap', `${5 * scale}px`)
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
    const [aspectWidth, aspectHeight] = screenAspectRatios[core] || [4, 3]
    game.style.setProperty('--nomad-screen-aspect', `${aspectWidth} / ${aspectHeight}`)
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
  new ResizeObserver(scheduleHandheldControlLayout).observe(game)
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
