import { useState } from 'react'
import Footer from '~/components/Footer'
import ChatButton from '~/components/chat/ChatButton'
import ChatModal from '~/components/chat/ChatModal'
import useServiceInstalledStatus from '~/hooks/useServiceInstalledStatus'
import { SERVICE_NAMES } from '../../constants/service_names'
import { Link } from '@inertiajs/react'
import { IconArrowLeft } from '@tabler/icons-react'
import BrandLogo from '~/components/BrandLogo'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [isChatOpen, setIsChatOpen] = useState(false)
  const aiAssistantInstalled = useServiceInstalledStatus(SERVICE_NAMES.OLLAMA)
  const isOfflineTranslator = window.location.pathname === '/offline-translator'
  const useInlineChatButton = isOfflineTranslator || ['/documents', '/notes', '/maps', '/cyberchef'].includes(window.location.pathname)
  const hasBackLink = window.location.pathname !== '/home'

  return (
    <div className="flex min-h-screen flex-col bg-page text-text-primary">
      <header className="flex min-h-[76px] w-full items-center justify-between gap-3 border-b border-border-subtle bg-surface-primary/95 px-4 py-2 shadow-sm sm:min-h-[96px] sm:px-6">
        <BrandLogo className="h-auto w-[12.34rem] max-w-[62vw] object-contain sm:w-[15.7rem]" />
        {hasBackLink ? (
          <Link href="/home" className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-control px-3 text-sm font-semibold text-text-secondary transition-colors hover:bg-surface-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-primary sm:text-base">
            <IconArrowLeft aria-hidden="true" size={20} />
            <span className="hidden sm:inline">Back to Command Center</span>
            <span className="sm:hidden">Command Center</span>
          </Link>
        ) : null}
      </header>
      <main className="min-w-0 flex-1 w-full bg-page">
        {children}
        {aiAssistantInstalled && useInlineChatButton && <ChatButton floating={false} onClick={() => setIsChatOpen(true)} />}
      </main>
      <Footer />

      {aiAssistantInstalled && (
        <>
          {!useInlineChatButton && <ChatButton onClick={() => setIsChatOpen(true)} />}
          <ChatModal open={isChatOpen} onClose={() => setIsChatOpen(false)} />
        </>
      )}
    </div>
  )
}
