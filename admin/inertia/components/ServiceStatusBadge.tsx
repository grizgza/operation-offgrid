import type { ReactNode } from 'react'

type Tone = 'success' | 'warning' | 'error' | 'info' | 'neutral'
const tones: Record<Tone, string> = {
  success: 'border-state-success bg-state-success-light text-state-success',
  warning: 'border-state-warning bg-state-warning-light text-text-primary',
  error: 'border-state-error bg-state-error-light text-state-error',
  info: 'border-state-info bg-state-info-light text-state-info',
  neutral: 'border-border-default bg-surface-secondary text-text-secondary',
}

export default function ServiceStatusBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span role="status" className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>
}
