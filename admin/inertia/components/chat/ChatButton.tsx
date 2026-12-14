import { IconMessages } from '@tabler/icons-react'

interface ChatButtonProps {
  onClick: () => void
  floating?: boolean
}

export default function ChatButton({ onClick, floating = true }: ChatButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`${floating ? 'fixed bottom-6 right-6' : 'block ml-auto m-4'} z-40 cursor-pointer rounded-full bg-brand-primary p-4 text-on-primary shadow-lg transition-all duration-200 hover:scale-110 hover:bg-brand-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-page`}
      aria-label="Open chat"
    >
      <IconMessages className="h-6 w-6" />
    </button>
  )
}
