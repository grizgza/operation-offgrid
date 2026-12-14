import type { ReactNode } from 'react'

type Props = {
  title: string
  description: string
  icon: ReactNode
  actions?: ReactNode
  eyebrow?: string
}

/** Shared heading treatment for first-party service pages. */
export default function ServicePageHeader({ title, description, icon, actions, eyebrow }: Props) {
  return (
    <header className="service-page-header flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-card border border-border-subtle bg-surface-primary px-4 py-4 shadow-sm sm:px-5">
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-interactive-selected text-brand-primary [&>svg]:size-6">{icon}</span>
        <div className="min-w-0">
          {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.14em] text-text-accent">{eyebrow}</p>}
          <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">{title}</h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-text-secondary">{description}</p>
        </div>
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
