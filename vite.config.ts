import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// @ts-expect-error plain ESM helper without type declarations
import { larpServer } from './server/market-proxy.mjs'

// `base: './'` keeps the build portable (works from any sub-path).
// larpServer() serves the Larp Bank API (/api) and live stock prices (/api/yahoo) in dev and preview.
export default defineConfig({
  plugins: [react(), larpServer()],
  base: './',
})
