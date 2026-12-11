/** Vite plugin: mounts the Groat API (/api) for `vite` and `vite preview`. */
export function larpServer() {
  // Block body on purpose: a function returned from configureServer is treated by Vite as a post-hook.
  const mount = async (server) => {
    // The demo edition is a sandbox: it never gets the bank API or opens the database.
    if (server.config.mode === 'demo') return
    const { handleApi } = await import('./api.mjs')
    server.middlewares.use('/api', (req, res) => handleApi(req, res))
  }
  return { name: 'larp-bank-server', configureServer: mount, configurePreviewServer: mount }
}
