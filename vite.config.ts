import path from 'path';
import fs from 'fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, './package.json'), 'utf-8')) as {
  version: string;
};

export default defineConfig(({ mode }) => {
  const isDesktop = mode === 'desktop';

  return {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    server: {
      port: 3000,
      host: '127.0.0.1',
      strictPort: true,
      watch: {
        ignored: ['**/src-tauri/**'],
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(!isDesktop
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: [
                'icon.svg',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              manifest: {
                id: '/',
                name: 'Dart Scorer Pro',
                short_name: 'Dart Scorer',
                description:
                  'Turnier-Scoreboard für X01, Cricket, Bot-Training und Statistiken — voll offline-fähig für Desktop & Android.',
                lang: 'de',
                start_url: '/',
                scope: '/',
                display: 'standalone',
                display_override: ['fullscreen', 'standalone'],
                orientation: 'any',
                theme_color: '#0F1115',
                background_color: '#0F1115',
                categories: ['sports', 'games', 'utilities'],
                icons: [
                  {
                    src: 'pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: 'pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: 'pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                  {
                    src: 'icon.svg',
                    sizes: 'any',
                    type: 'image/svg+xml',
                    purpose: 'any',
                  },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
                navigateFallback: 'index.html',
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
              },
            }),
          ]
        : [
            {
              name: 'disable-pwa-register-desktop',
              resolveId(id) {
                if (id === 'virtual:pwa-register') return '\0virtual:pwa-register-noop';
                return null;
              },
              load(id) {
                if (id === '\0virtual:pwa-register-noop') {
                  return 'export function registerSW() { return () => Promise.resolve(); }';
                }
                return null;
              },
            },
          ]),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  };
});
