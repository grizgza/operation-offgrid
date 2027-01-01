import { useState, useEffect, useCallback } from 'react'
import api from '~/lib/api'

export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'system'
type Appearance = { theme: Theme; preference: ThemePreference }
declare global {
  interface Window {
    OffgridAppearance?: { get: () => Appearance; set: (value: ThemePreference) => void }
  }
}

export function normalizeThemePreference(value: string | null | undefined): Theme {
  const preference = value?.trim().toLowerCase()
  if (preference === 'light' || preference === 'day ops' || preference === 'day-ops') return 'light'
  return 'dark'
}

export function useTheme() {
  const [appearance, setAppearance] = useState<Appearance>(() =>
    window.OffgridAppearance?.get() ?? { theme: 'dark', preference: 'dark' })

  useEffect(() => {
    const sync = () => { if (window.OffgridAppearance) setAppearance(window.OffgridAppearance.get()) }
    window.addEventListener('offgrid:appearance', sync)
    sync()
    return () => window.removeEventListener('offgrid:appearance', sync)
  }, [])

  const setPreference = useCallback((preference: ThemePreference) => {
    window.OffgridAppearance?.set(preference)
    const current = window.OffgridAppearance?.get()
    if (current) {
      setAppearance(current)
      api.updateSetting('ui.theme', current.theme).catch(() => {})
    }
  }, [])
  const setTheme = useCallback((theme: Theme) => setPreference(theme), [setPreference])
  const toggleTheme = useCallback(() => setPreference(appearance.theme === 'dark' ? 'light' : 'dark'), [appearance.theme, setPreference])
  return { ...appearance, setPreference, setTheme, toggleTheme }
}
