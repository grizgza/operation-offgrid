import axios from 'axios'

let lastSent = 0
let pending = false
let enabled = false

/** Called only for trusted user input. Polling and background requests never call it. */
export function recordSessionActivity() {
  if (!enabled) return
  const now = Date.now()
  if (pending || now - lastSent < 30_000) return
  pending = true
  lastSent = now
  void axios.post('/api/session/activity', {}).catch((error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) window.location.assign('/login')
  }).finally(() => { pending = false })
}

export function observeSessionActivity() {
  enabled = true
  const onInput = (event: Event) => { if (event.isTrusted) recordSessionActivity() }
  const events = ['pointerdown', 'keydown', 'wheel'] as const
  events.forEach(name => window.addEventListener(name, onInput, { passive: true, capture: true }))
  return () => events.forEach(name => window.removeEventListener(name, onInput, true))
}
