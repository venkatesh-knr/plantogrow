/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' makes the build work on GitHub Pages under /<repo-name>/
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // registered in main.tsx, and only for the web version (not inside the Android app)
      injectRegister: null,
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'logo.webp', 'mascot.webp'],
      manifest: {
        name: 'PlanToGrow',
        short_name: 'PlanToGrow',
        description: 'Plan. Do. Grow. Your private daily planner and habit builder.',
        theme_color: '#0B4A5C',
        background_color: '#F5F8F7',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    // this package's files import each other without extensions, which plain Node refuses
    server: { deps: { inline: ['@aparajita/capacitor-biometric-auth'] } },
    environment: 'node',
    setupFiles: ['./src/test-setup.ts'],
  },
});
