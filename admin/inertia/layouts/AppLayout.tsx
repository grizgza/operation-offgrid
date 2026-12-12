import { useState } from 'react'
import Footer from '~/components/Footer'
import ChatButton from '~/components/chat/ChatButton'
import ChatModal from '~/components/chat/ChatModal'
import useServiceInstalledStatus from '~/hooks/useServiceInstalledStatus'
import { SERVICE_NAMES } from '../../constants/service_names'
import { Link, router } from '@inertiajs/react'
import { IconArrowLeft } from '@tabler/icons-react'
import classNames from 'classnames'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [isChatOpen, setIsChatOpen] = useState(false)
  const aiAssistantInstalled = useServiceInstalledStatus(SERVICE_NAMES.OLLAMA)
  const isOfflineTranslator = window.location.pathname === '/offline-translator'
  const useInlineChatButton = isOfflineTranslator || window.location.pathname === '/documents' || window.location.pathname === '/notes'
  const hasBackLink = window.location.pathname !== '/home'

  return (
    <div className="min-h-screen flex flex-col">
      <div
        className={classNames(
          'relative p-2 flex gap-2 flex-col items-center justify-center cursor-pointer',
          hasBackLink ? 'pt-14 md:pt-2' : 'pt-2'
        )}
        onClick={() => router.visit('/home')}
      >
        {hasBackLink && (
          <Link href="/home" className="absolute top-2 md:top-1/2 md:-translate-y-1/2 left-4 z-10 flex items-center">
            <IconArrowLeft className="mr-2" size={24} />
            <p className="text-lg text-text-secondary">Back to Home</p>
          </Link>
        )}
        <img src="/project_nomad_logo.webp" alt="Project Nomad Logo" className="h-40 w-40" />
        <h1 className="text-5xl font-bold text-desert-green">Command Center</h1>
      </div>
      <hr className="text-desert-green font-semibold h-[1.5px] bg-desert-green border-none" />
      <div className="flex-1 w-full bg-desert">
        {children}
        {aiAssistantInstalled && useInlineChatButton && <ChatButton floating={false} onClick={() => setIsChatOpen(true)} />}
      </div>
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
