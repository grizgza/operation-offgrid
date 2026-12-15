import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconMaximize, IconMinimize } from '@tabler/icons-react'
import ServiceToolbar from '~/components/ServiceToolbar'

/** Expand the existing workspace element so its children retain their state. */
export default function ServiceWorkspace({ label, controls, children }: { label: string; controls?: ReactNode; children: ReactNode }) {
  const element = useRef<HTMLElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [simulated, setSimulated] = useState(false)

  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement) {
        setExpanded(false)
        setSimulated(false)
      }
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  useEffect(() => {
    if (!simulated) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setExpanded(false); setSimulated(false) }
    }
    window.addEventListener('keydown', escape)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', escape)
    }
  }, [simulated])

  async function toggle() {
    if (expanded) {
      if (document.fullscreenElement === element.current) await document.exitFullscreen()
      setExpanded(false)
      setSimulated(false)
      return
    }
    try {
      if (!element.current?.requestFullscreen) throw new Error('Fullscreen unavailable')
      await element.current.requestFullscreen()
      setExpanded(true)
    } catch {
      setSimulated(true)
      setExpanded(true)
    }
  }

  return <section ref={element} aria-label={label} className={`service-workspace flex min-w-0 flex-col gap-2 bg-page ${expanded ? 'service-workspace-expanded' : ''} ${simulated ? 'service-workspace-simulated' : ''}`}>
    <ServiceToolbar layout="flow" label={`${label} controls`} className="justify-between">
      {controls}
      <button type="button" onClick={() => void toggle()} aria-pressed={expanded} className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-control border border-border-default bg-surface-primary px-3 text-sm font-semibold text-text-primary hover:bg-interactive-hover focus-visible:outline-2 focus-visible:outline-focus-ring">
        {expanded ? <IconMinimize size={18} /> : <IconMaximize size={18} />}
        {expanded ? 'Exit Fullscreen' : 'Fullscreen'}
      </button>
    </ServiceToolbar>
    <div className="service-workspace-content relative min-h-0 min-w-0 overflow-hidden rounded-card border border-border-default bg-surface-primary">
      {children}
    </div>
  </section>
}
