import type { ReactNode } from 'react'

/** Consistent responsive toolbar wrapper; children supply service-specific controls. */
export default function ServiceToolbar({ children, className = '', label, layout = 'filters', element = 'section' }: { children: ReactNode; className?: string; label?: string; layout?: 'filters' | 'flow'; element?: 'section' | 'nav' }) {
  const Component = element
  const layoutClass = layout === 'flow' ? 'flex flex-wrap items-center gap-2' : 'grid grid-cols-1 items-center gap-2 sm:grid-cols-2'
  return <Component aria-label={label} className={`service-toolbar min-w-0 rounded-card border border-border-subtle bg-surface-primary p-3 shadow-sm sm:p-4 ${layoutClass} ${className}`}>{children}</Component>
}
