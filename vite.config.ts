import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// @ts-expect-error plain ESM helper without type declarations
import { marketProxy } from './server/market-proxy.mjs'

// `base: './'` keeps the build portable (works from any sub-path).
// The market proxy serves live stock prices at /api/yahoo in dev and preview.
export default defineConfig({
  plugins: [react(), marketProxy()],
  base: './',
})
