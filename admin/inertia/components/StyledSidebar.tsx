import { useMemo, useState } from 'react'
import { Dialog, DialogBackdrop, DialogPanel, TransitionChild } from '@headlessui/react'
import classNames from '~/lib/classNames'
import { IconArrowLeft, IconBug } from '@tabler/icons-react'
import { Link, usePage } from '@inertiajs/react'
import { UsePageProps } from '../../types/system'
import { IconMenu2, IconX } from '@tabler/icons-react'
import ThemeToggle from '~/components/ThemeToggle'
import DebugInfoModal from './DebugInfoModal'
import BrandLogo from './BrandLogo'

type SidebarItem = {
  name: string
  href: string
  icon?: React.ElementType
  current: boolean
  target?: string
}

interface StyledSidebarProps {
  title: string
  items: SidebarItem[]
}

const StyledSidebar: React.FC<StyledSidebarProps> = ({ title, items }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [debugModalOpen, setDebugModalOpen] = useState(false)
  const { appVersion } = usePage().props as unknown as UsePageProps

  const currentPath = useMemo(() => {
    if (typeof window === 'undefined') return ''
    return window.location.pathname
  }, [])

  const ListItem = (item: SidebarItem) => {
    const className = classNames(
      item.current
        ? 'bg-brand-primary text-on-primary'
        : 'text-text-primary hover:bg-surface-secondary hover:text-text-primary',
      'group flex gap-x-3 rounded-md p-2 text-sm/6 font-semibold'
    )
    const content = (
      <>
        {item.icon && <item.icon aria-hidden="true" className="size-6 shrink-0" />}
        {item.name}
      </>
    )
    return (
      <li key={item.name}>
        {item.target === '_blank' ? (
          <a href={item.href} target="_blank" rel="noopener noreferrer" className={className}>
            {content}
          </a>
        ) : (
          <Link href={item.href} className={className} aria-current={item.current ? 'page' : undefined}>
            {content}
          </Link>
        )}
      </li>
    )
  }

  const Sidebar = () => {
    return (
      <div className="flex grow flex-col gap-y-5 overflow-y-auto bg-page px-6 pt-4 shadow-panel ring-1 ring-border-subtle">
        <div className="flex shrink-0 flex-col items-start gap-2 border-b border-border-subtle pb-4">
          <BrandLogo className="h-14 max-w-full w-auto object-contain" />
          <h1 className="text-lg font-semibold text-text-primary">{title}</h1>
        </div>
        <nav className="flex flex-1 flex-col">
          <ul role="list" className="flex flex-1 flex-col gap-y-7">
            <li>
              <ul role="list" className="-mx-2 space-y-1">
                {items.map((item) => (
                  <ListItem key={item.name} {...item} current={currentPath === item.href} />
                ))}
                <li className="ml-2 mt-4">
                  <Link
                    href="/home"
                    className="flex flex-row items-center gap-x-3 text-brand-primary text-sm font-semibold hover:underline"
                  >
                    <IconArrowLeft aria-hidden="true" className="size-6 shrink-0" />
                    Back to Home
                  </Link>
                </li>
              </ul>
            </li>
          </ul>
        </nav>
        <div className="mb-4 flex flex-col items-center gap-1 text-sm text-text-secondary text-center">
          <p>Operation OFFGRID v{appVersion}</p>
          <button
            onClick={() => setDebugModalOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1 text-text-muted hover:text-brand-primary"
          >
            <IconBug className="size-3.5" />
            Debug Info
          </button>
          <ThemeToggle />
        </div>
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        aria-label="Open navigation"
        aria-expanded={sidebarOpen}
        className="absolute left-4 top-4 z-50 inline-flex size-10 items-center justify-center rounded-control text-text-primary transition-colors hover:bg-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring xl:hidden"
        onClick={() => setSidebarOpen(true)}
      >
        <IconMenu2 aria-hidden="true" className="size-6" />
      </button>
      {/* Mobile sidebar */}
      <Dialog open={sidebarOpen} onClose={setSidebarOpen} className="relative z-50 xl:hidden">
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-black/10 transition-opacity duration-300 ease-linear data-[closed]:opacity-0"
        />

        <div className="fixed inset-0 flex">
          <DialogPanel
            transition
            className="relative mr-16 flex w-full max-w-xs flex-1 transform transition duration-300 ease-in-out data-[closed]:-translate-x-full"
          >
            <TransitionChild>
              <div className="absolute left-full top-0 flex w-16 justify-center pt-5 duration-300 ease-in-out data-[closed]:opacity-0">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="-m-2.5 p-2.5"
                >
                  <span className="sr-only">Close sidebar</span>
                  <IconX aria-hidden="true" className="size-6 text-white" />
                </button>
              </div>
            </TransitionChild>
            <Sidebar />
          </DialogPanel>
        </div>
      </Dialog>
      {/* Desktop sidebar */}
      <div className="hidden xl:fixed xl:inset-y-0 xl:z-50 xl:flex xl:w-72 xl:flex-col">
        <Sidebar />
      </div>
      <DebugInfoModal open={debugModalOpen} onClose={() => setDebugModalOpen(false)} />
    </>
  )
}

export default StyledSidebar
