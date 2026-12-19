import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { SettingsProvider } from './context/SettingsContext';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { setPlatformBridge } from './platform';
import { isTauriRuntime, tauriBridge } from './platform/tauriBridge';

const isDesktop = import.meta.env.MODE === 'desktop' || isTauriRuntime();

if (isTauriRuntime()) {
  setPlatformBridge(tauriBridge);
} else if (!isDesktop) {
  // Register offline-first Service Worker only for Web/PWA builds
  void import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({ immediate: true });
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <SettingsProvider>
        <App />
      </SettingsProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
