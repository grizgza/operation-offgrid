import type { ReactNode } from 'react'
import { Link } from '@inertiajs/react'
import { IconExternalLink } from '@tabler/icons-react'
import classNames from '~/lib/classNames'
import { dashboardStatus, type DashboardStatus } from '~/lib/dashboard_status'

const toneClasses: Record<DashboardStatus['tone'], string> = {
  success: 'bg-state-success-light text-state-success border-state-success/30',
  warning: 'bg-state-warning-light text-state-warning border-state-warning/30',
  danger: 'bg-state-error-light text-state-error border-state-error/30',
  neutral: 'bg-surface-secondary text-text-secondary border-border-subtle',
}

interface DashboardServiceCardProps {
  label: string
  description: string
  href: string
  target?: string
  externalLink?: boolean
  icon: ReactNode
  serviceStatus?: string
  poweredBy?: string | null
  note?: string
  customAccent?: string
  children?: ReactNode
}

export default function DashboardServiceCard({
  label, description, href, target, externalLink = false, icon, serviceStatus, poweredBy, note, customAccent, children,
}: DashboardServiceCardProps) {
  const status = serviceStatus === undefined ? null : dashboardStatus(serviceStatus)
  const iconStyle = customAccent
    ? { color: customAccent, backgroundColor: `${customAccent}20`, borderColor: `${customAccent}66` }
    : undefined

  const card = (
    <div
      className={classNames(
        'group flex min-h-[204px] h-full flex-col rounded-card border border-border-default bg-surface-primary p-4 shadow-sm',
        'transition-[transform,box-shadow,border-color,background-color] duration-150 hover:-translate-y-0.5 hover:border-brand-primary/60 hover:shadow-panel',
        'focus-within:ring-2 focus-within:ring-focus-ring focus-within:ring-offset-2 focus-within:ring-offset-page'
      )}
      style={customAccent ? { borderTopColor: customAccent, borderTopWidth: 3 } : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          aria-hidden="true"
          className={classNames(
            'inline-flex size-12 shrink-0 items-center justify-center rounded-control border border-brand-primary/20 bg-brand-primary/10 text-brand-primary',
            customAccent && 'border'
          )}
          style={iconStyle}
        >
          {icon}
        </span>
        {status && (
          <span className={classNames('inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-semibold', toneClasses[status.tone])}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {status.label}
          </span>
        )}
      </div>
      <div className="mt-3 flex-1">
        <h2 className="flex items-center gap-1.5 text-lg font-semibold leading-snug text-text-primary">
          <span>{label}</span>
          {target === '_blank' && <IconExternalLink aria-label="Opens in a new tab" className="size-4 shrink-0 text-text-muted" />}
        </h2>
        <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-text-secondary">{description}</p>
        {poweredBy && <p className="mt-1 text-xs text-text-muted">Powered by {poweredBy}</p>}
      </div>
      {note && <p className="mt-2 text-xs font-medium text-text-muted">{note}</p>}
      <div className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-primary group-hover:underline">
        Open {label}
        <span aria-hidden="true">→</span>
      </div>
    </div>
  )

  const link = externalLink || target === '_blank'
    ? <a href={href} target={target === '_blank' ? '_blank' : undefined} rel={target === '_blank' ? 'noopener noreferrer' : undefined} className="block h-full rounded-card focus-visible:outline-none">{card}</a>
    : <Link href={href} className="block h-full rounded-card focus-visible:outline-none">{card}</Link>

  return <article className="flex h-full flex-col">{link}{children}</article>
}
