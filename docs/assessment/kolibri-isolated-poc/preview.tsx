import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { IconSchool, IconSettings } from '@tabler/icons-react'
import ServicePageHeader from '../../../admin/inertia/components/ServicePageHeader'
import ServiceWorkspace from '../../../admin/inertia/components/ServiceWorkspace'
import '../../../admin/inertia/css/app.css'

function Preview() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const frame = useRef<HTMLIFrameElement>(null)
  const themeRef = useRef(theme)
  themeRef.current = theme
  const appOrigin = location.protocol + '//' + location.hostname + ':18771'
  const sendTheme = () => frame.current?.contentWindow?.postMessage(
    { type: 'offgrid:theme', theme: themeRef.current }, appOrigin)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    sendTheme()
  }, [theme])
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== appOrigin || event.source !== frame.current?.contentWindow) return
      const data = event.data
      if (data && typeof data === 'object' && Object.keys(data).length === 1 &&
          data.type === 'offgrid:ready') sendTheme()
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  return <main className="service-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-col gap-4 p-3 text-text-primary sm:p-5 lg:p-7">
    <ServicePageHeader title="Education Platform" eyebrow="Workspace" icon={<IconSchool />}
      description="Isolated Kolibri assessment" actions={<>
        <button className="rounded-control border border-border-default px-3 py-2" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>Toggle theme</button>
        <a className="inline-flex items-center gap-2 rounded-control border border-border-default px-3 py-2"
          href={location.protocol + '//' + location.hostname + ':8080/settings/apps'} target="_blank" rel="noreferrer"><IconSettings size={18} /> Settings</a>
      </>} />
    <ServiceWorkspace label="Education workspace">
      <iframe ref={frame} title="Kolibri" src={appOrigin + '/kolibri/'} onLoad={sendTheme}
        sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups"
        allow="fullscreen" style={{ height: '70vh', minHeight: '24rem' }} className="block w-full border-0" />
    </ServiceWorkspace>
  </main>
}
createRoot(document.getElementById('root')!).render(<Preview />)
