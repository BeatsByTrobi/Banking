// Production server for Trick.
//
//   npm run build && npm start        main site (dist/) + API
//   npm run start:demo                demo only (dist-demo/), no API, no database
//
// One process can also serve both: requests whose Host starts with "demo."
// (e.g. demo.trick.wtf) get the demo site, which never reaches the API.
// PORT defaults to 3000.

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEMO_ONLY = (process.env.TRICK_EDITION ?? process.env.GROAT_EDITION) === 'demo'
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

/** Serves one request. Anything it throws is answered here, so one bad request can't stop the server. */
async function serve(req, res) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v)
  const isDemo = DEMO_ONLY || /^demo\./i.test(req.headers.host ?? '')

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
  let pathname
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname)
  } catch {
    res.statusCode = 400
    return res.end('Bad request')
  }
  const path = normalize(join(root, pathname))
  const file = path.startsWith(root) && extname(path) ? path : join(root, 'index.html')
  try {
    const body = await readFile(file)
    res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream')
    res.end(body)
  } catch {
    res.statusCode = 404
    res.end('Not found')
  }
}

createServer((req, res) => {
  serve(req, res).catch((e) => {
    console.error('[trick] request failed', req.method, req.url, e)
    if (!res.headersSent) res.statusCode = 500
    res.end()
  })
}).listen(Number(process.env.PORT) || 3000, () => console.log(`Trick ${DEMO_ONLY ? 'demo' : 'main site'} running on http://localhost:${Number(process.env.PORT) || 3000}`))
