import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './sound'
import { IN_MARKBOT_FRAME } from './phone'

// Dev only: lets Markbot's sideways phone frame use the landscape-phone layout (see phone.ts).
if (IN_MARKBOT_FRAME) import('./dev/previewTouch').then((m) => m.allowTouchlessLandscape())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Dev-only: ?buy=ref|a|b|c|d previews a phone layout for Shuffle + Buy (see dev/buyOptions.css).
if (import.meta.env.DEV) {
  const buy = new URLSearchParams(location.search).get('buy')
  if (buy) {
    document.documentElement.dataset.buy = buy
    import('./dev/buyOptions.css')
  }
}
