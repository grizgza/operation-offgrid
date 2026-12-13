(() => {
  try {
    document.documentElement.dataset.theme = localStorage.getItem('nomad:theme') === 'dark' ? 'dark' : 'light'
  } catch {}
  const message = document.querySelector('#message')
  const emulatorShell = document.querySelector('#emulator-shell')
  const fullscreenButton = document.querySelector('#fullscreen')
  const game = document.querySelector('#game')
  const launchOverlay = document.querySelector('#launch-overlay')
  const launchTitle = document.querySelector('#launch-title')
  const launchConsole = document.querySelector('#launch-console')
  const launchStage = document.querySelector('#launch-stage')
  const launchError = document.querySelector('#launch-error')
  const launchErrorMessage = document.querySelector('#launch-error-message')
  const retryLaunchButton = document.querySelector('#retry-launch')
  const cancelLaunchButton = document.querySelector('#cancel-launch')
  const errorBackLibraryButton = document.querySelector('#error-back-library')
  const gameActivation = document.querySelector('#game-activation')
  const gameActivationButton = document.querySelector('#game-activation-button')
  const loadingFullscreenExitButton = document.querySelector('#loading-fullscreen-exit')
  const soundActivationButton = document.querySelector('#sound-activation')
  const playerQuery = new URLSearchParams(location.search)
  const systems = {
    nes: 'Nintendo Entertainment System',
    snes: 'Super Nintendo (Snes9x)',
    segaMD: 'Sega Genesis / Master System',
    gb: 'Game Boy / Game Boy Color',
    gba: 'Game Boy Advance',
  }
  let launchStarted = false
  let gameStarted = false
  let readyForInput = false
  let launchTimeout
  let playerRequest
  let loaderScript
  const audioContexts = new Set()
  let simulatedFullscreen = document.body.classList.contains('player-fullscreen-simulated')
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
      || document.fullscreenElement === document.documentElement || document.webkitFullscreenElement === document.documentElement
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
    if (loadingFullscreenExitButton) loadingFullscreenExitButton.hidden = !active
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
        '--nomad-action-spacing',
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
    game.style.setProperty('--nomad-action-spacing', `${8 * scale}px`)
  }

  function scheduleHandheldControlLayout() {
    if (handheldLayoutFrame) return
    handheldLayoutFrame = requestAnimationFrame(() => {
      handheldLayoutFrame = 0
      syncHandheldControlLayout()
      if (!gameActivation.hidden) positionGameActivation()
    })
  }

  async function toggleFullscreen() {
    const nativeActive = document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell
      || document.fullscreenElement === document.documentElement || document.webkitFullscreenElement === document.documentElement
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
      if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      else if (emulatorShell.requestFullscreen) await emulatorShell.requestFullscreen({ navigationUI: 'hide' })
      else if (emulatorShell.webkitRequestFullscreen) await emulatorShell.webkitRequestFullscreen()
      if (document.fullscreenElement === document.documentElement || document.webkitFullscreenElement === document.documentElement || document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell) {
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

  function setLaunchStage(value) {
    launchStage.textContent = value
    status(value)
  }

  function showLaunchError(value) {
    clearTimeout(launchTimeout)
    launchOverlay.dataset.state = 'error'
    launchOverlay.classList.remove('is-leaving')
    launchOverlay.hidden = false
    launchErrorMessage.textContent = value
    launchError.hidden = false
    launchStage.hidden = true
    cancelLaunchButton.hidden = true
    status(value, true)
  }

  function hideLaunchOverlay() {
    clearTimeout(launchTimeout)
    launchOverlay.classList.add('is-leaving')
    window.setTimeout(() => {
      launchOverlay.hidden = true
      launchOverlay.classList.remove('is-leaving')
    }, 260)
  }

  function returnToLibrary() {
    if (window.__nomadInlinePlayer) {
      try { sessionStorage.setItem('nomad-retro-library-return', '1') } catch {}
      const nativeActive = document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell
        || document.fullscreenElement === document.documentElement || document.webkitFullscreenElement === document.documentElement
      if (nativeActive) {
        const exit = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen?.()
        Promise.resolve(exit).catch(() => {}).finally(() => history.back())
      } else {
        if (simulatedFullscreen) exitSimulatedFullscreen()
        history.back()
      }
      return
    }
    if (playerQuery.get('from') === 'library' && history.length > 1) {
      history.back()
      return
    }
    location.assign('/retro-gaming')
  }

  function ensureStartupFullscreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      syncFullscreenState()
      return
    }
    if (window.__nomadInitialFullscreenPromise) {
      window.__nomadInitialFullscreenPromise.then((active) => {
        if (active || document.fullscreenElement || document.webkitFullscreenElement) syncFullscreenState()
        else enterSimulatedFullscreen()
      })
      return
    }
    if (playerQuery.get('fullscreen') !== '1') return
    let request
    try {
      if (document.documentElement.requestFullscreen) request = document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      else if (emulatorShell.requestFullscreen) request = emulatorShell.requestFullscreen({ navigationUI: 'hide' })
      else if (emulatorShell.webkitRequestFullscreen) request = emulatorShell.webkitRequestFullscreen()
    } catch {}
    Promise.resolve(request).then(() => {
      if (document.fullscreenElement === document.documentElement || document.webkitFullscreenElement === document.documentElement || document.fullscreenElement === emulatorShell || document.webkitFullscreenElement === emulatorShell) syncFullscreenState()
      else enterSimulatedFullscreen()
    }).catch(enterSimulatedFullscreen)
  }

  const allowedMenuTarget = '.ejs_virtualGamepad_open, .ejs_menu_bar, .ejs_context_menu, .ejs_settings_parent, .ejs_settings_transition'

  function targetOf(event) {
    const target = event.target instanceof Element ? event.target : null
    return target
  }

  function preventBackgroundTapFromOpeningMenu(event) {
    const target = targetOf(event)
    if (!target || target.closest(allowedMenuTarget)) return
    // EmulatorJS 4.2.3 also treats compatibility mouse clicks outside the
    // explicit menu control as a menu-open gesture. Preserve button clicks,
    // while identifying the browser-generated click as touch input.
    if (event.pointerType === 'touch') return
    try { Object.defineProperty(event, 'pointerType', { configurable: true, value: 'touch' }) } catch {}
  }

  function preventPointerMovementFromOpeningMenu(event) {
    const target = targetOf(event)
    if (!target || target.closest(allowedMenuTarget)) return
    const menu = game.querySelector('.ejs_menu_bar')
    const menuTriggerTop = window.innerHeight - ((menu?.offsetHeight || 0) + 30)
    // EmulatorJS opens its menu when a mouse pointer moves into the lower
    // menu-trigger strip. iOS synthesizes a mouse pointermove after touch in
    // that same area. Stop only mouse movement in that trigger strip; native
    // touch movement and pointer movement elsewhere still reach the core.
    if (event.pointerType === 'mouse' && event.clientY >= menuTriggerTop) event.stopImmediatePropagation()
  }

  const guardedControllerGroups = new WeakSet()
  function guardEmptyControllerZones() {
    for (const group of game.querySelectorAll('.ejs_virtualGamepad_left, .ejs_virtualGamepad_right, .ejs_virtualGamepad_bottom')) {
      if (guardedControllerGroups.has(group)) continue
      guardedControllerGroups.add(group)
      group.addEventListener('touchstart', (event) => {
        const target = targetOf(event)
        if (target?.closest('.ejs_virtualGamepad_button, .ejs_virtualGamepad_open, .ejs_menu_bar, .ejs_settings_parent')) return
        // EmulatorJS's own buttons cancel touchstart. The uncovered group
        // areas do not, so iOS synthesizes mouse movement that its parent
        // interprets as a request to open the menu. Cancel only empty-space
        // touchstarts, leaving each native button's multi-touch handlers alone.
        if (event.cancelable) event.preventDefault()
      }, { capture: true, passive: false })
    }
  }

  function updateSoundControls() {
    const suspended = Array.from(audioContexts).some((context) => context.state === 'suspended')
    const activationRequired = readyForInput
      && (suspended || (!gameStarted && navigator.userActivation && !navigator.userActivation.isActive))
    gameActivation.hidden = !activationRequired
    soundActivationButton.hidden = !gameStarted || !suspended || activationRequired
    if (activationRequired) {
      gameActivationButton.textContent = gameStarted ? 'Tap to Resume & Enable Sound' : 'Tap to Play'
      positionGameActivation()
      hideLaunchOverlay()
    }
  }

  function positionGameActivation() {
    const stage = game.querySelector('canvas') || game
    const stageRect = stage.getBoundingClientRect()
    const rect = stageRect.width > 0 && stageRect.height > 0 ? stageRect : game.getBoundingClientRect()
    gameActivation.style.setProperty('--activation-top', `${rect.top}px`)
    gameActivation.style.setProperty('--activation-left', `${rect.left}px`)
    gameActivation.style.setProperty('--activation-width', `${rect.width}px`)
    gameActivation.style.setProperty('--activation-height', `${rect.height}px`)
  }

  function observeAudioContext(name) {
    const NativeContext = window[name]
    if (typeof NativeContext !== 'function' || NativeContext.__nomadObserved) return
    const ObservedContext = new Proxy(NativeContext, {
      construct(target, args, newTarget) {
        const context = Reflect.construct(target, args, newTarget)
        audioContexts.add(context)
        context.addEventListener('statechange', updateSoundControls)
        updateSoundControls()
        return context
      },
    })
    try {
      Object.defineProperty(ObservedContext, '__nomadObserved', { value: true })
      window[name] = ObservedContext
    } catch {}
  }

  async function activateSound() {
    let failed = false
    for (const context of audioContexts) {
      if (context.state === 'closed' || context.state === 'running') continue
      try { await context.resume() } catch { failed = true }
    }
    updateSoundControls()
    if (failed || Array.from(audioContexts).some((context) => context.state === 'suspended')) {
      status('The browser is still holding game audio. Check the device media volume and tap Enable Sound again.', true)
    }
  }

  function activateGame() {
    // Call resume/play synchronously from this trusted click, before awaiting,
    // so iOS grants its transient user activation to both Web Audio and the
    // emulator's paused main loop.
    const emulator = window.EJS_emulator
    let playResult
    try { if (typeof emulator?.play === 'function') playResult = emulator.play() } catch {}
    const resumes = Array.from(audioContexts).map((context) => {
      if (context.state === 'closed' || context.state === 'running') return Promise.resolve()
      try { return context.resume() } catch (error) { return Promise.reject(error) }
    })
    Promise.allSettled([...resumes, Promise.resolve(playResult)]).then(() => {
      updateSoundControls()
      if (!gameStarted) status('Starting game…')
    })
  }

  async function loadSelectedGame() {
    if (launchStarted) return
    launchStarted = true
    const romPath = playerQuery.get('rom')
    const locationId = playerQuery.get('locationId')
    const core = playerQuery.get('core')
    if (!romPath || !locationId || !core || !Object.hasOwn(systems, core)) {
      showLaunchError('Choose a game from the Retro Gaming library to start playing.')
      return
    }
    const filename = romPath.split('/').pop() || romPath
    const fallbackName = filename.replace(/\.[^.]+$/, '')
    launchTitle.textContent = fallbackName
    launchConsole.textContent = systems[core]
    launchOverlay.dataset.state = 'loading'
    document.body.classList.add('emulator-active')
    setLaunchStage('Loading game…')
    launchTimeout = window.setTimeout(() => {
      if (!gameStarted) showLaunchError('The game is taking too long to start. Check your storage connection, ROM file, and required BIOS, then try again.')
    }, 180000)
    playerRequest = new AbortController()
    try {
      const query = new URLSearchParams({ path: romPath, locationId, core })
      const response = await fetch(`/api/emulatorjs/roms?${query}`, { credentials: 'same-origin', cache: 'no-store', signal: playerRequest.signal })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `The selected game could not be read (HTTP ${response.status}).`)
      const rom = data.roms?.[0]
      if (!rom) throw new Error('That game is no longer available in its configured storage location.')
      if (!data.installation) throw new Error('The local EmulatorJS runtime is not installed. Open Settings → Apps to install it.')
      const gameName = typeof rom.name === 'string' && rom.name.trim() ? rom.name.trim() : fallbackName
      launchTitle.textContent = gameName

      const path = encodeURIComponent(rom.path)
      window.EJS_INSTALLATION = data.installation
      window.EJS_player = '#game'
      window.EJS_core = core
      const [aspectWidth, aspectHeight] = screenAspectRatios[core] || [4, 3]
      game.style.setProperty('--nomad-screen-aspect', `${aspectWidth} / ${aspectHeight}`)
      window.EJS_gameUrl = `/api/emulatorjs/rom?path=${path}&locationId=${encodeURIComponent(rom.locationId)}`
      // EJS uses this value in its built-in start/resume UI; never pass an
      // absent library title through as the literal string "undefined".
      window.EJS_gameName = gameName
      window.EJS_pathtodata = `/emulatorjs/${data.installation}/data/`
      // EmulatorJS documents this option for automatically starting after the
      // core and ROM are ready; its game-start callback dismisses our overlay.
      window.EJS_startOnLoaded = true
      window.EJS_disableAutoLang = true
      window.EJS_disableDatabases = true
      window.EJS_threads = false
      window.EJS_volume = 0.5
      window.EJS_gameID = Array.from(rom.path).reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619), 2166136261) >>> 0
      window.EJS_ready = () => {
        readyForInput = true
        setLaunchStage('Starting game…')
        updateSoundControls()
      }
      window.EJS_onGameStart = () => {
        gameStarted = true
        readyForInput = true
        hideLaunchOverlay()
        gameActivation.hidden = true
        status(`Playing ${gameName} offline.`)
        updateSoundControls()
      }

      game.replaceChildren()
      setLaunchStage('Initializing emulator…')
      loaderScript = document.createElement('script')
      loaderScript.src = `${window.EJS_pathtodata}loader.js`
      loaderScript.onerror = () => showLaunchError('The local EmulatorJS loader could not be opened. Reinstall the verified runtime from Settings → Apps.')
      document.head.append(loaderScript)
    } catch (error) {
      if (error.name !== 'AbortError') showLaunchError(error instanceof Error ? error.message : 'The game could not be loaded.')
    }
  }

  fullscreenButton.addEventListener('click', toggleFullscreen)
  loadingFullscreenExitButton?.addEventListener('click', toggleFullscreen)
  soundActivationButton.addEventListener('click', activateSound)
  gameActivationButton.addEventListener('click', activateGame)
  cancelLaunchButton.addEventListener('click', returnToLibrary)
  errorBackLibraryButton.addEventListener('click', returnToLibrary)
  retryLaunchButton.addEventListener('click', () => location.reload())
  document.querySelector('#back-library').addEventListener('click', (event) => {
    if (playerQuery.get('from') === 'library' && history.length > 1) {
      event.preventDefault()
      returnToLibrary()
    }
  })
  document.addEventListener('fullscreenchange', syncFullscreenState)
  document.addEventListener('webkitfullscreenchange', syncFullscreenState)
  game.addEventListener('click', preventBackgroundTapFromOpeningMenu, true)
  game.addEventListener('pointermove', preventPointerMovementFromOpeningMenu, true)
  window.addEventListener('resize', scheduleHandheldControlLayout, { passive: true })
  window.addEventListener('orientationchange', scheduleHandheldControlLayout, { passive: true })
  new MutationObserver(() => { guardEmptyControllerZones(); scheduleHandheldControlLayout() }).observe(game, { childList: true, subtree: true })
  new ResizeObserver(scheduleHandheldControlLayout).observe(game)
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && simulatedFullscreen) exitSimulatedFullscreen()
  })
  window.addEventListener('error', (event) => {
    if (event.filename && event.filename.startsWith(location.origin) && !/^ResizeObserver loop/.test(event.message)) {
      const detail = event.message ? ` (${event.message})` : ''
      const text = `A local emulator asset failed to load${detail}. Reinstall the verified runtime or check that the selected core is supported.`
      if (!gameStarted) showLaunchError(text)
      else status(text, true)
    }
  })
  window.addEventListener('unhandledrejection', (event) => {
    const detail = event.reason instanceof Error ? ` (${event.reason.message})` : ''
    const text = `The game failed to initialize${detail}. Confirm the ROM is valid and any required BIOS is available in your shared library.`
    if (!gameStarted) showLaunchError(text)
    else status(text, true)
  })
  window.addEventListener('pagehide', () => {
    clearTimeout(launchTimeout)
    playerRequest?.abort()
    if (playerQuery.get('from') === 'library') {
      try { sessionStorage.setItem('nomad-retro-library-return', '1') } catch {}
    }
    for (const context of audioContexts) {
      try { if (context.state !== 'closed') context.close() } catch {}
    }
    loaderScript?.remove()
    game.replaceChildren()
  })
  window.addEventListener('popstate', () => {
    if (window.__nomadInlinePlayer && location.pathname === '/retro-gaming') location.reload()
  })
  observeAudioContext('AudioContext')
  observeAudioContext('webkitAudioContext')
  guardEmptyControllerZones()
  ensureStartupFullscreen()
  syncFullscreenState()
  loadSelectedGame()
})()
