import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Shown at the bottom of the app: without it, nobody can tell an old
  // executable from the current one.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3001',
    },
  },
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.js'] },
})
