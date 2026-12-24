import { Head, Link } from '@inertiajs/react'
import { IconSchool, IconSettings } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'
import AppLayout from '~/layouts/AppLayout'
import ServicePageHeader from '~/components/ServicePageHeader'
import ServiceWorkspace from '~/components/ServiceWorkspace'
import ServiceStatusBadge from '~/components/ServiceStatusBadge'
import { recordSessionActivity } from '~/lib/sessionActivity'
import { useThemeContext } from '~/providers/ThemeProvider'

type Status = { supported: boolean; installed: boolean; running: boolean; healthy: boolean; port: number; error: string | null }

export default function Education({ kolibri }: { kolibri: Status }) {
  const { theme } = useThemeContext()
  const frame = useRef<HTMLIFrameElement>(null)
  const origin = typeof window === 'undefined' ? '' : 'http://' + window.location.hostname + ':' + kolibri.port
  const send = () => frame.current?.contentWindow?.postMessage({ type: 'offgrid:theme', theme }, origin)
  useEffect(() => {
    send()
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return
      const data = event.data
      if (data && typeof data === 'object' && Object.keys(data).length === 1) {
        if (data.type === 'offgrid:ready') send()
        if (data.type === 'offgrid:activity') recordSessionActivity()
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [theme, origin])
  return <AppLayout>
    <Head title="Education Platform" />
    <div className="service-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-col gap-4 p-3 sm:p-5 lg:p-7">
      <ServicePageHeader title="Education Platform" eyebrow="Workspace" icon={<IconSchool />}
        description="Explore your offline Kolibri channels, lessons and learning progress." actions={<>
          <ServiceStatusBadge tone={kolibri.healthy ? 'success' : 'neutral'}>{kolibri.healthy ? 'Operational' : 'Unavailable'}</ServiceStatusBadge>
          <Link href="/settings/education" className="inline-flex items-center gap-2 rounded-control border border-border-default px-3 py-2"><IconSettings size={18} /> Settings</Link>
        </>} />
      {kolibri.healthy ? <ServiceWorkspace label="Education workspace">
        <iframe ref={frame} title="Kolibri Education Platform" src={origin + '/kolibri/'} onLoad={send}
          referrerPolicy="origin" sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups"
          allow="fullscreen" className="block min-h-[24rem] w-full border-0" style={{ height: '70vh' }} />
      </ServiceWorkspace> : <section className="rounded-card border border-border-default bg-surface-primary p-5">
        <h2 className="font-semibold">Education workspace is unavailable</h2>
        <p className="my-2 text-sm text-text-secondary">{kolibri.error ?? (kolibri.supported ? 'Install or start Kolibri in Settings → Apps.' : 'Native Kolibri requires ARM64 Termux.')}</p>
        <Link href="/settings/education" className="text-brand-primary underline">Manage Kolibri</Link>
      </section>}
    </div>
  </AppLayout>
}
