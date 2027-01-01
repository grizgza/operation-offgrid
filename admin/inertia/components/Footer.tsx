import { useState } from 'react'
import { usePage } from '@inertiajs/react'
import { UsePageProps } from '../../types/system'
import ThemeToggle from '~/components/ThemeToggle'
import { IconBug } from '@tabler/icons-react'
import DebugInfoModal from './DebugInfoModal'

export default function Footer() {
  const { appVersion, authenticationEnabled } = usePage().props as unknown as UsePageProps & { authenticationEnabled?: boolean }
  return <FooterContents appVersion={appVersion} authenticationEnabled={authenticationEnabled} />
}

export function FooterContents({ appVersion, authenticationEnabled }: { appVersion: string; authenticationEnabled?: boolean }) {
  const [debugModalOpen, setDebugModalOpen] = useState(false)

  return (
    <footer>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-t border-border-subtle bg-surface-primary px-4 py-3 text-center">
        <p className="text-sm/6 text-text-secondary">
          Operation OFFGRID <span aria-hidden="true">·</span> Digital Basecamp <span aria-hidden="true">·</span> Always Operational. <span className="text-text-muted">v{appVersion}</span>
        </p>
        <button
          onClick={() => setDebugModalOpen(true)}
          className="flex min-h-10 cursor-pointer items-center gap-1 rounded-control px-2 text-sm/6 text-text-muted transition-colors hover:bg-surface-secondary hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <IconBug className="size-3.5" />
          Debug Info
        </button>
        {authenticationEnabled && <a href="/logout" className="inline-flex min-h-10 items-center rounded-control px-2 text-sm text-text-secondary hover:bg-surface-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">Sign out</a>}
        <ThemeToggle />
      </div>
      <DebugInfoModal open={debugModalOpen} onClose={() => setDebugModalOpen(false)} />
    </footer>
  )
}
