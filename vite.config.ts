import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// @ts-expect-error plain ESM helper without type declarations
import { trickServer } from './server/dev-server.mjs'

// `base: './'` keeps the build portable (works from any sub-path).
// trickServer() serves the Trick API (/api) in dev and preview.
export default defineConfig({
  plugins: [react(), trickServer()],
  base: './',
})
