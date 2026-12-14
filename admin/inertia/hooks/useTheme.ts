import { useState, useEffect, useCallback } from 'react'
import api from '~/lib/api'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'nomad:theme'

export function normalizeThemePreference(value: string | null | undefined): Theme {
  const preference = value?.trim().toLowerCase()
  if (preference === 'light' || preference === 'day ops' || preference === 'day-ops') return 'light'
  if (preference === 'dark' || preference === 'night ops' || preference === 'night-ops' || preference === 'night_ops') return 'dark'
  return 'dark'
}

function getInitialTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored !== null) return normalizeThemePreference(stored)
  } catch {}
  return 'dark'
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme)

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme)
    document.documentElement.setAttribute('data-theme', newTheme)
    try {
      localStorage.setItem(STORAGE_KEY, newTheme)
    } catch {}
    // Fire-and-forget KV store sync for cross-device persistence
    api.updateSetting('ui.theme', newTheme).catch(() => {})
  }, [])

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === 'light' ? 'dark' : 'light'
      document.documentElement.setAttribute('data-theme', next)
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {}
      api.updateSetting('ui.theme', next).catch(() => {})
      return next
    })
  }, [])

  // Keep initial render in sync with the pre-hydration theme script.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [])

  return { theme, setTheme, toggleTheme }
}
