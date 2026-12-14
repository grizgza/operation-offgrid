import { Head, Link } from '@inertiajs/react'
import BrandLogo from '~/components/BrandLogo'

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-page px-4 py-10 text-center text-text-primary">
      <Head title="Page not found | Operation OFFGRID" />
      <BrandLogo className="mb-8 h-auto w-64 max-w-[80vw] object-contain" />
      <section className="w-full max-w-lg rounded-card border border-border-default bg-surface-primary p-8 shadow-panel">
        <p className="text-sm font-semibold uppercase tracking-widest text-text-accent">404</p>
        <h1 className="mt-2 text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-text-secondary">This page does not exist or may have moved.</p>
        <Link href="/home" className="mt-6 inline-flex min-h-11 items-center rounded-control bg-brand-primary px-4 py-2 font-semibold text-on-primary hover:bg-brand-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-primary">
          Return to Command Center
        </Link>
      </section>
    </main>
  )
}
