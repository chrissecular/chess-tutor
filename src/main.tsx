import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { watchInstall } from './lib/install'
import { watchUpdates } from './lib/update'
import './styles/base.css'
import './styles/phone.css'

watchInstall()
watchUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
