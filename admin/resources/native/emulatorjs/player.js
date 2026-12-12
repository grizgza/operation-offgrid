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

  const fullscreenIcons = {
    enter: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
    exit: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v5H3M16 3v5h5M8 21v-5H3m13 5v-5h5"/></svg>',
  }

  function syncFullscreenState() {
    const active = document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell
    document.body.classList.toggle('player-fullscreen', active)
    fullscreenButton.setAttribute('aria-pressed', String(active))
    fullscreenButton.setAttribute('aria-label', active ? 'Exit Fullscreen' : 'Fullscreen')
    fullscreenButton.replaceChildren()
    fullscreenButton.insertAdjacentHTML('afterbegin', fullscreenIcons[active ? 'exit' : 'enter'])
    const label = document.createElement('span')
    label.textContent = active ? 'Exit Fullscreen' : 'Fullscreen'
    fullscreenButton.append(label)
  }

  async function toggleFullscreen() {
    const active = document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell
    try {
      if (active) {
        if (document.exitFullscreen) await document.exitFullscreen()
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen()
        else status('This browser cannot exit fullscreen. Use its system Back gesture or Escape key.', true)
        return
      }
      if (emulatorShell.requestFullscreen) await emulatorShell.requestFullscreen({ navigationUI: 'hide' })
      else if (emulatorShell.webkitRequestFullscreen) emulatorShell.webkitRequestFullscreen()
      else status('Fullscreen is not available in this browser. Continue playing in the embedded view.', true)
    } catch (error) {
      status(`Could not change fullscreen mode: ${error.message || 'browser permission denied'}`, true)
    }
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
    script.onload = () => {
      if (!window.EJS_emulator) status('The local emulator could not initialize. Check the selected core and ROM format.', true)
    }
    document.head.append(script)
  }

  romSelect.addEventListener('change', updateSelection)
  startButton.addEventListener('click', startGame)
  fullscreenButton.addEventListener('click', toggleFullscreen)
  document.addEventListener('fullscreenchange', syncFullscreenState)
  document.addEventListener('webkitfullscreenchange', syncFullscreenState)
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
