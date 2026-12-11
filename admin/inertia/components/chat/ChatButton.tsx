import { IconMessages } from '@tabler/icons-react'

interface ChatButtonProps {
  onClick: () => void
  floating?: boolean
}

export default function ChatButton({ onClick, floating = true }: ChatButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`${floating ? 'fixed bottom-6 right-6' : 'block ml-auto m-4'} z-40 p-4 bg-desert-green text-white rounded-full shadow-lg hover:bg-desert-green/90 transition-all duration-200 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-desert-green focus:ring-offset-2 cursor-pointer`}
      aria-label="Open chat"
    >
      <IconMessages className="h-6 w-6" />
    </button>
  )
}
