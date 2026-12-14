import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@jgp/ui/styles.css'
import { App } from './App'
import { AppProvider } from './lib/app'
import { PatrolProvider } from './lib/patrol'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <PatrolProvider>
        <App />
      </PatrolProvider>
    </AppProvider>
  </StrictMode>,
)
