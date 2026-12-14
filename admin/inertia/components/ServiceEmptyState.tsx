import type { ReactNode } from 'react'

export default function ServiceEmptyState({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return <section className="service-empty-state flex min-h-48 min-w-0 flex-col items-center justify-center rounded-card border border-dashed border-border-default bg-surface-primary px-5 py-8 text-center" role="status">
    {icon && <span aria-hidden="true" className="mb-3 inline-flex size-11 items-center justify-center rounded-full bg-interactive-selected text-brand-primary [&>svg]:size-6">{icon}</span>}
    <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
    {children && <div className="mt-2 max-w-xl text-sm leading-relaxed text-text-secondary">{children}</div>}
    {action && <div className="mt-4">{action}</div>}
  </section>
}
