import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { watchInstall } from './lib/install'
import { watchUpdates } from './lib/update'
import { href, replace } from './router'
import { useStore } from './store'
import './styles/base.css'
import './styles/phone.css'

watchInstall()
watchUpdates()

// Nobody wants to sign in twice. The logo still leads to the front door.
if (useStore.getState().profile && /^#?\/?$/.test(location.hash)) replace(href.today)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
