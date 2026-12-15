import { useState } from 'react'
import { Head, Link } from '@inertiajs/react'
import { IconSettings, IconTools } from '@tabler/icons-react'
import AppLayout from '~/layouts/AppLayout'
import ServicePageHeader from '~/components/ServicePageHeader'
import ServiceStatusBadge from '~/components/ServiceStatusBadge'
import ServiceEmptyState from '~/components/ServiceEmptyState'
import ServiceWorkspace from '~/components/ServiceWorkspace'

export default function DataTools({ workspaceUrl, version }: { workspaceUrl: string | null; version: string | null }) {
  const [loaded, setLoaded] = useState(false)
  const settings = <Link href="/settings/cyberchef" className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border-default px-3 text-sm font-semibold text-text-primary hover:bg-interactive-hover"><IconSettings size={18} />Data Tools settings</Link>
  return <AppLayout>
    <Head title="Data Tools" />
    <main className="service-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-col gap-4 p-3 text-text-primary sm:p-5 lg:p-7">
      <ServicePageHeader title="Data Tools" eyebrow="Workspace" icon={<IconTools />} description="Inspect and transform data locally with CyberChef." actions={
        <ServiceStatusBadge tone={workspaceUrl ? 'success' : 'warning'}>{workspaceUrl ? `CyberChef ${version}` : 'Not installed'}</ServiceStatusBadge>
      } />
      {workspaceUrl ? <ServiceWorkspace label="CyberChef workspace" controls={settings}>
        {!loaded && <div role="status" className="absolute inset-0 flex items-center justify-center bg-surface-primary text-text-secondary">Loading CyberChef…</div>}
        <iframe title="CyberChef workspace" src={workspaceUrl} className="relative block h-full w-full border-0" onLoad={(event) => {
          setLoaded(true)
          // Forward Escape from the embedded workspace for simulated fullscreen.
          event.currentTarget.contentWindow?.addEventListener('keydown', (key) => {
            if (key.key === 'Escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
          })
        }} />
      </ServiceWorkspace> : <ServiceEmptyState title="CyberChef is not installed" icon={<IconTools />} action={settings}>
        Install the pinned CyberChef release in Data Tools settings to open the local workspace.
      </ServiceEmptyState>}
    </main>
  </AppLayout>
}
