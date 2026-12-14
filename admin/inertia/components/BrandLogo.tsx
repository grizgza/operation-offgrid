import { Link } from '@inertiajs/react'
import { useThemeContext } from '~/providers/ThemeProvider'

interface BrandLogoProps {
  className?: string
  linkToHome?: boolean
  alt?: string
}

/** Uses the supplied transparent master lockups without cropping or recreating them. */
export default function BrandLogo({ className = 'h-14 w-auto', linkToHome = true, alt = 'Operation OFFGRID — Digital Basecamp' }: BrandLogoProps) {
  const { theme } = useThemeContext()
  const src = theme === 'dark'
    ? '/branding/operation-offgrid-dark-transparent.png'
    : '/branding/operation-offgrid-light-transparent.png'
  const image = <img src={src} alt={alt} className={className} />

  return linkToHome ? (
    <Link href="/home" aria-label="Operation OFFGRID Command Center" className="inline-flex max-w-full shrink-0 focus-visible:outline-none">
      {image}
    </Link>
  ) : image
}
