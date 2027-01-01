import { createRoot } from 'react-dom/client'
import { FooterContents } from '~/components/Footer'
import { ThemeProvider } from '~/providers/ThemeProvider'

const element = document.getElementById('offgrid-retro-footer')
if (element && !window.__nomadInlinePlayer) {
  const root = createRoot(element)
  root.render(<ThemeProvider><FooterContents appVersion={element.dataset.version || ''} authenticationEnabled={element.dataset.auth === 'true'} /></ThemeProvider>)
  Object.assign(window, { __offgridUnmountRetroFooter: () => root.unmount() })
}
