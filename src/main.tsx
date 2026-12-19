import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import ScoreboardScreen from './screens/ScoreboardScreen';
import { SettingsProvider } from './context/SettingsContext';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { setPlatformBridge } from './platform';
import { isTauriRuntime } from './platform/runtime';

async function bootstrap(): Promise<void> {
  const inTauri = isTauriRuntime();
  const isDesktop = import.meta.env.MODE === 'desktop' || inTauri;
  const isScoreboardView =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('view') === 'scoreboard';

  if (inTauri) {
    const { tauriBridge } = await import('./platform/tauriBridge');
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
        <SettingsProvider>{isScoreboardView ? <ScoreboardScreen /> : <App />}</SettingsProvider>
      </ErrorBoundary>
    </React.StrictMode>
  );
}

void bootstrap();
