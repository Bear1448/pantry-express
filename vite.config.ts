/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    {
      name: 'recipe-import',
      configureServer(server) {
        server.middlewares.use('/api/import-recipe', async (req, res, next) => {
          try {
            const { handleImport } = await server.ssrLoadModule('/api/import-recipe.ts')
            await handleImport(req, res, server.config.env)
          } catch (error) {
            next(error)
          }
        })
      },
    },
    {
      name: 'keep-alive',
      configureServer(server) {
        server.middlewares.use('/api/keep-alive', async (_req, res, next) => {
          try {
            const { handleKeepAlive } = await server.ssrLoadModule('/api/keep-alive.ts')
            await handleKeepAlive(res, server.config.env)
          } catch (error) {
            next(error)
          }
        })
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'robots.txt'],
      manifest: {
        name: 'Pantry Express',
        short_name: 'Pantry',
        description: "A family meal planner and shared shopping list",
        theme_color: '#1E6B47',
        background_color: '#F6F4EE',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // the app shell only. The week's list and pantry data get their own offline cache
        // (src/lib/offlineList.ts, IndexedDB), not a workbox network cache for Supabase calls.
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    env: {
      VITE_LOGIN_EMAIL: 'you@example.test',
      VITE_PIN_SUFFIX: 'test-suffix',
    },
  },
})
