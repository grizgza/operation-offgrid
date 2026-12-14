import classNames from 'classnames'
import { JSX } from 'react'

export interface StyledSectionHeaderProps {
  title: string
  level?: 1 | 2 | 3 | 4 | 5 | 6
  className?: string
}

const StyledSectionHeader = ({ title, level = 2, className }: StyledSectionHeaderProps) => {
  const Heading = `h${level}` as keyof JSX.IntrinsicElements
  return (
    <Heading
      className={classNames(
        'mb-6 flex items-center gap-2 text-2xl font-bold text-brand-primary',
        className
      )}
    >
      <div aria-hidden="true" className="h-6 w-1 rounded-full bg-brand-primary" />
      {title}
    </Heading>
  )
}

export default StyledSectionHeader
