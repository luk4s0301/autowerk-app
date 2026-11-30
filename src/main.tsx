/// <reference types="vite/client" />
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root-Element #root wurde nicht gefunden.');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Service Worker nur im Produktions-Build (und außerhalb von Home-Assistant-Ingress) registrieren
if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  !window.location.pathname.includes('/api/hassio_ingress/')
) {
  window.addEventListener('load', () => {
    try {
      void navigator.serviceWorker.register('./sw.js').catch(() => {
        // Registrierung darf die App niemals blockieren (z. B. unsichere LAN-Origin ohne HTTPS)
      });
    } catch {
      // ignore
    }
  });
}
