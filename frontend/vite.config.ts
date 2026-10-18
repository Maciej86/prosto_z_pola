import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Manifest (dist/.vite/manifest.json) czyta scripts/prerender.mjs, żeby do statycznego
  // HTML landingów dołączyć CSS i JS ich leniwych tras.
  build: { manifest: true },
  server: {
    // 5173 i 5174 zajmują inne projekty — przypinamy nasz na 5175
    port: 5175,
    strictPort: true,
  },
  // Konfiguracja testów (vitest). Środowisko jsdom — daje DOM, dzięki czemu
  // możemy renderować hooki/komponenty React (@testing-library). setupFiles
  // ładuje matchery jest-dom przed każdym plikiem testowym.
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
