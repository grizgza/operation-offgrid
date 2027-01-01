import { createContext, useContext } from 'react'
import { useTheme, Theme, ThemePreference } from '~/hooks/useTheme'

interface ThemeContextType {
  theme: Theme
  preference: ThemePreference
  setPreference: (preference: ThemePreference) => void
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'dark', preference: 'dark', setPreference: () => {}, setTheme: () => {}, toggleTheme: () => {},
})

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const themeState = useTheme()
  return <ThemeContext.Provider value={themeState}>{children}</ThemeContext.Provider>
}

export function useThemeContext() { return useContext(ThemeContext) }
