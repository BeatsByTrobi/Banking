// Production server for Groat.
//
//   npm run build && npm start        main site (dist/) + API + market proxy
//   npm run start:demo                demo only (dist-demo/) + market proxy, no API, no database
//
// One process can also serve both: requests whose Host starts with "demo."
// (e.g. demo.groat.wtf) get the demo site, which never reaches the API.
// PORT defaults to 3000.

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleMarketRequest } from './market-proxy.mjs'

const DEMO_ONLY = process.env.GROAT_EDITION === 'demo'
const roots = {
  main: fileURLToPath(new URL('../dist/', import.meta.url)),
  demo: fileURLToPath(new URL('../dist-demo/', import.meta.url)),
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' }

// The API (and with it the database) is only loaded for the main site.
const { handleApi } = DEMO_ONLY ? { handleApi: null } : await import('./api.mjs')

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
}

createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v)
  const isDemo = DEMO_ONLY || /^demo\./i.test(req.headers.host ?? '')

  if (req.url.startsWith('/api/yahoo/')) {
    req.url = req.url.slice('/api/yahoo'.length)
    return handleMarketRequest(req, res)
  }
  if (req.url.startsWith('/api/')) {
    if (isDemo || !handleApi) {
      res.statusCode = 404
      res.setHeader('content-type', 'application/json')
      return res.end('{"error":"The demo has no bank API"}')
    }
    req.url = req.url.slice('/api'.length)
    return handleApi(req, res)
  }

  const root = isDemo ? roots.demo : roots.main
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://local').pathname)))
  const file = path.startsWith(root) && extname(path) ? path : join(root, 'index.html')
  try {
    const body = await readFile(file)
    res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream')
    res.end(body)
  } catch {
    res.statusCode = 404
    res.end('Not found')
  }
}).listen(Number(process.env.PORT) || 3000, () => console.log(`Groat ${DEMO_ONLY ? 'demo' : 'main site'} running on http://localhost:${Number(process.env.PORT) || 3000}`))
