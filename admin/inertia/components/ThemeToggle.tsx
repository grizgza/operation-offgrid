import { IconDeviceDesktop, IconSun, IconMoon } from '@tabler/icons-react'
import { useThemeContext } from '~/providers/ThemeProvider'
import type { ThemePreference } from '~/hooks/useTheme'

export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { preference, setPreference } = useThemeContext()
  const Icon = preference === 'system' ? IconDeviceDesktop : preference === 'light' ? IconSun : IconMoon
  return (
    <label className="inline-flex items-center gap-1.5 text-sm text-text-secondary">
      <Icon className="size-4" aria-hidden="true" />
      <select aria-label="Appearance" value={preference} onChange={(event) => setPreference(event.target.value as ThemePreference)}
        className="min-h-10 cursor-pointer rounded-control border border-border-subtle bg-surface-primary px-2 text-sm text-text-secondary">
        {!compact && <option value="system">System appearance</option>}
        {compact && <option value="system">System</option>}
        <option value="light">Light</option><option value="dark">Dark</option>
      </select>
    </label>
  )
}
