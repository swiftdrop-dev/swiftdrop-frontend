import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// This app no longer uses a PWA worker. Remove older Vite PWA state in dev.
async function clearLegacyDevPwa() {
  if (!('serviceWorker' in navigator)) return

  const registrations = await navigator.serviceWorker.getRegistrations()
  const legacyWorkers = registrations.filter(registration => {
    const worker = registration.active ?? registration.waiting ?? registration.installing
    if (!worker) return false
    const url = new URL(worker.scriptURL)
    return url.origin === window.location.origin &&
      (url.pathname === '/dev-sw.js' || url.pathname === '/sw.js')
  })
  const removed = await Promise.all(legacyWorkers.map(registration => registration.unregister()))

  if ('caches' in window) {
    const names = await caches.keys()
    await Promise.all(names
      .filter(name => name.startsWith('workbox-'))
      .map(name => caches.delete(name)))
  }

  if (removed.some(Boolean) && navigator.serviceWorker.controller) {
    window.location.reload()
  }
}

if (import.meta.env.DEV) {
  void clearLegacyDevPwa().catch(error => console.warn('Could not clear legacy development PWA cache', error))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
