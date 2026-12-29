// @ts-check
import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'
import { AstroPWAIntegration as AstroPWA } from '@vite-pwa/astro'

export default defineConfig({
  site: 'https://oriz.in',
  base: '/apps/games/',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    react(),
    sitemap(),
    AstroPWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-256.png', 'icons/icon-384.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/icon.svg', 'icons/icon-maskable.svg'],
      manifest: {
        name: 'oriz Play',
        short_name: 'Play',
        id: '/apps/games/',
        start_url: '/apps/games/',
        scope: '/apps/games/',
        display: 'standalone',
        orientation: 'any',
        lang: 'en',
        dir: 'ltr',
        description: 'Roll story dice, spin writing prompts, would-you-rather and this-or-that. AI-expandable, 100% client-side.',
        categories: ['entertainment'],
        background_color: '#163f2b',
        theme_color: '#c9a24b',
        icons: [
          { src: '/apps/games/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/apps/games/icons/icon-256.png', sizes: '256x256', type: 'image/png', purpose: 'any' },
          { src: '/apps/games/icons/icon-384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
          { src: '/apps/games/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/apps/games/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/apps/games/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
        screenshots: [
          { src: '/apps/games/screenshots/desktop.png', sizes: '1280x800', type: 'image/png', form_factor: 'wide', label: 'oriz Play — desktop' },
          { src: '/apps/games/screenshots/mobile.png', sizes: '390x844', type: 'image/png', label: 'oriz Play — mobile' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff,woff2}'],
        navigateFallback: '/apps/games/',
        navigateFallbackAllowlist: [/^\/apps\/games\//],
        navigateFallbackDenylist: [/^\/(?!apps\/games\/)/, /\/[^/?]+\.[^/?]+(?:\?|$)/, /^\/apps\/games\/(?:api|\.well-known)(?:[/?]|$)/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/([a-z0-9-]+\.)?pollinations\.ai\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'oriz-app-games-ai-pollinations',
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 32, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/([a-z0-9-]+\.)?g4f\.(dev|icu)\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'oriz-app-games-ai-g4f',
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 32, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
})
