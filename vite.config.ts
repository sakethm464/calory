import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Everything VITE_* is baked into the public bundle, so refuse a connection string that
// carries a username or password.
const noDbCredentials: Plugin = {
  name: 'no-db-credentials',
  config(_config, { mode }) {
    const value = loadEnv(mode, process.cwd()).VITE_NEON_DATABASE_URL
    if (!value) return
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('VITE_NEON_DATABASE_URL must be an https URL with no username or password')
    }
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    noDbCredentials,
    react(),
    tailwindcss(),
    VitePWA({
      // Workbox generateSW. Shell is precached (cache-first, revalidated on new deploy).
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Calory',
        short_name: 'Calory',
        description: "It's meals… with insight",
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#fffbfc',
        theme_color: '#fffbfc',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Latin Inter only: the other subsets load on demand.
        globPatterns: ['**/*.{js,css,html}', 'assets/inter-latin-wght-normal-*.woff2'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/neon-auth\//],
        // Neon traffic is never cached (docs/frontend.md → PWA shell & offline).
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname.endsWith('.neon.tech'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
})
