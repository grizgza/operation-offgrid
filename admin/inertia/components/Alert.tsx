import classNames from '~/lib/classNames'
import DynamicIcon, { DynamicIconName } from './DynamicIcon'
import StyledButton, { StyledButtonProps } from './StyledButton'

export type AlertProps = React.HTMLAttributes<HTMLDivElement> & {
  title: string
  message?: string
  type: 'warning' | 'error' | 'success' | 'info' | 'info-inverted'
  children?: React.ReactNode
  dismissible?: boolean
  onDismiss?: () => void
  icon?: DynamicIconName
  variant?: 'standard' | 'bordered' | 'solid'
  buttonProps?: StyledButtonProps
}

export default function Alert({
  title,
  message,
  type,
  children,
  dismissible = false,
  onDismiss,
  icon,
  variant = 'standard',
  buttonProps,
  ...props
}: AlertProps) {
  const getDefaultIcon = (): DynamicIconName => {
    switch (type) {
      case 'warning':
        return 'IconAlertTriangle'
      case 'error':
        return 'IconXboxX'
      case 'success':
        return 'IconCircleCheck'
      case 'info':
        return 'IconInfoCircle'
      default:
        return 'IconInfoCircle'
    }
  }

  const getIconColor = () => {
    if (variant === 'solid') {
      if (type === 'warning') return 'text-on-warning'
      if (type === 'error') return 'text-on-danger'
      if (type === 'success') return 'text-on-success'
      if (type === 'info') return 'text-on-info'
      return 'text-on-secondary'
    }
    switch (type) {
      case 'warning':
        return 'text-state-warning'
      case 'error':
        return 'text-state-error'
      case 'success':
        return 'text-state-success'
      case 'info':
        return 'text-state-info'
      default:
      return 'text-text-accent'
    }
  }

  const getVariantStyles = () => {
    const baseStyles = 'rounded-lg transition-all duration-200'
    const variantStyles: string[] = []

    switch (variant) {
      case 'bordered':
        variantStyles.push(
          type === 'warning'
            ? 'border-state-warning'
            : type === 'error'
              ? 'border-state-error'
              : type === 'success'
                ? 'border-state-success'
                : type === 'info'
                  ? 'border-state-info'
                  : type === 'info-inverted'
                    ? 'border-brand-secondary'
                  : ''
        )
        return classNames(baseStyles, 'border-2 bg-surface-primary text-text-primary shadow-panel', ...variantStyles)
      case 'solid':
        variantStyles.push(
          type === 'warning'
            ? 'bg-state-warning text-on-warning border border-desert-orange-dark'
            : type === 'error'
              ? 'bg-state-error text-on-danger border border-desert-red-dark'
              : type === 'success'
                ? 'bg-state-success text-on-success border border-desert-olive-dark'
                : type === 'info'
                  ? 'bg-state-info text-on-info border border-state-info'
                  : type === 'info-inverted'
                    ? 'bg-desert-tan text-on-secondary border border-desert-tan-dark'
                  : ''
        )
        return classNames(baseStyles, 'shadow-lg', ...variantStyles)
      default:
        variantStyles.push(
          type === 'warning'
            ? 'bg-state-warning/10 border-state-warning'
            : type === 'error'
              ? 'bg-state-error/10 border-state-error'
              : type === 'success'
                ? 'bg-state-success/10 border-state-success'
                : type === 'info'
                  ? 'bg-state-info/10 border-state-info'
                  : type === 'info-inverted'
                  ? 'bg-brand-secondary/10 border-brand-secondary'
                  : ''
        )
        return classNames(baseStyles, 'border-l-4 border-y border-r shadow-sm', ...variantStyles)
    }
  }

  const getTitleColor = () => {
    if (variant === 'solid') return getIconColor()

    switch (type) {
      case 'warning':
        return 'text-state-warning'
      case 'error':
        return 'text-state-error'
      case 'success':
        return 'text-state-success'
      case 'info':
        return 'text-state-info'
      case 'info-inverted':
        return 'text-text-accent'
      default:
        return 'text-text-secondary'
    }
  }

  const getMessageColor = () => {
    if (variant === 'solid') return classNames(getIconColor(), 'opacity-90')

    switch (type) {
      case 'warning':
        return 'text-state-warning'
      case 'error':
        return 'text-state-error'
      case 'success':
        return 'text-state-success'
      case 'info':
        return 'text-state-info'
      default:
        return 'text-text-secondary'
    }
  }

  const getCloseButtonStyles = () => {
    if (variant === 'solid') {
      return classNames(getIconColor(), 'hover:bg-black/20')
    }

    switch (type) {
      case 'warning':
        return 'text-state-warning hover:bg-state-warning/10'
      case 'error':
        return 'text-state-error hover:bg-state-error/10'
      case 'success':
        return 'text-state-success hover:bg-state-success/10'
      case 'info':
        return 'text-state-info hover:bg-state-info/10'
      default:
        return 'text-text-accent hover:bg-brand-secondary/10'
    }
  }

  return (
    <div {...props} className={classNames(getVariantStyles(), 'p-5', props.className)} role="alert">
      <div className="flex gap-4 items-center">
        <div className="flex-shrink-0 mt-0.5">
          <DynamicIcon icon={icon || getDefaultIcon()} className={classNames(getIconColor(), 'size-6')} />
        </div>

        <div className="flex-1 min-w-0">
          <h3 className={classNames('text-base font-semibold leading-tight', getTitleColor())}>{title}</h3>
          {message && (
            <div className={classNames('mt-2 text-sm leading-relaxed', getMessageColor())}>
              <p>{message}</p>
            </div>
          )}
          {children && <div className="mt-3">{children}</div>}
        </div>

        {buttonProps && (
          <div className="flex-shrink-0 ml-auto">
            <StyledButton {...buttonProps} />
          </div>
        )}

        {dismissible && (
          <button
            type="button"
            onClick={onDismiss}
            className={classNames(
              'flex-shrink-0 rounded-lg p-1.5 transition-all duration-200',
              getCloseButtonStyles(),
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-page'
            )}
            aria-label="Dismiss alert"
          >
            <DynamicIcon icon="IconX" className="size-4" />
          </button>
        )}
      </div>
    </div>
  )
}
