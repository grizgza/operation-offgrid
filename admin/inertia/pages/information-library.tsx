import { useState } from 'react'
import { Head, Link } from '@inertiajs/react'
import { IconArrowLeft, IconBooks, IconRefresh, IconSettings } from '@tabler/icons-react'
import AppLayout from '~/layouts/AppLayout'
import ServicePageHeader from '~/components/ServicePageHeader'
import ServiceEmptyState from '~/components/ServiceEmptyState'

type LibraryState = 'ready' | 'empty' | 'stopped' | 'not-installed' | 'unavailable'
const button = 'inline-flex min-h-10 items-center gap-2 rounded-control border border-border-default px-3 text-sm font-semibold text-text-primary hover:bg-interactive-hover'
const guidance: Record<Exclude<LibraryState, 'ready'>, [string, string]> = {
  empty: ['No archives available', 'Add or refresh a ZIM archive in Kiwix management to browse the library.'],
  stopped: ['Kiwix is stopped', 'Start Kiwix in Settings to open your offline library.'],
  'not-installed': ['Kiwix is unavailable', 'Install or configure native Kiwix in Settings to open the library.'],
  unavailable: ['Library temporarily unavailable', 'Check Kiwix status and storage access in Settings, then try again.'],
}

export default function InformationLibrary({ state }: { state: LibraryState }) {
  const [frameKey, setFrameKey] = useState(0)
  return <AppLayout>
    <Head title="Information Library" />
    <main className="service-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-col gap-4 p-3 text-text-primary sm:p-5 lg:p-7">
      <ServicePageHeader title="Information Library" eyebrow="Workspace" icon={<IconBooks />}
        description="Browse and search your installed offline Kiwix archives."
        actions={<>
          <Link href="/" className={button}><IconArrowLeft size={18} />Command Center</Link>
          <Link href="/settings/kiwix" className={button}><IconSettings size={18} />Manage Kiwix</Link>
          {state === 'ready' && <button className={button} onClick={() => setFrameKey((key) => key + 1)}><IconRefresh size={18} />Library home</button>}
        </>} />
      {state === 'ready'
        ? <iframe key={frameKey} title="Kiwix library and reader" src="/kiwix-content/"
            className="block min-h-[65dvh] w-full min-w-0 rounded-card border border-border-default bg-surface-primary" />
        : <ServiceEmptyState title={guidance[state][0]} icon={<IconBooks />}
            action={<Link href="/settings/kiwix" className={button}>Manage Kiwix</Link>}>
            {guidance[state][1]}
          </ServiceEmptyState>}
    </main>
  </AppLayout>
}
