import { useState } from 'react'
import { usePage } from '@inertiajs/react'
import { UsePageProps } from '../../types/system'
import ThemeToggle from '~/components/ThemeToggle'
import { IconBug } from '@tabler/icons-react'
import DebugInfoModal from './DebugInfoModal'

export default function Footer() {
  const { appVersion, authenticationEnabled } = usePage().props as unknown as UsePageProps & { authenticationEnabled?: boolean }
  const [debugModalOpen, setDebugModalOpen] = useState(false)

  return (
    <footer>
      <div className="flex items-center justify-center gap-3 border-t border-border-subtle py-4">
        <p className="text-sm/6 text-text-secondary">
          Project N.O.M.A.D. Command Center v{appVersion}
        </p>
        <span aria-hidden="true" className="text-border-default">|</span>
        <button
          onClick={() => setDebugModalOpen(true)}
          className="flex cursor-pointer items-center gap-1 text-sm/6 text-text-muted hover:text-brand-primary"
        >
          <IconBug className="size-3.5" />
          Debug Info
        </button>
        {authenticationEnabled && <a href="/logout" className="text-sm text-text-secondary">Sign out</a>}
        <ThemeToggle />
      </div>
      <DebugInfoModal open={debugModalOpen} onClose={() => setDebugModalOpen(false)} />
    </footer>
  )
}
