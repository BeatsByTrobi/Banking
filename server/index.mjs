// Production server: serves the built app from dist/, the Larp Bank API and the market proxy.
// Usage: npm run build && npm start   (PORT defaults to 3000)
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleMarketRequest } from './market-proxy.mjs'
import { handleApi } from './api.mjs'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' }

createServer(async (req, res) => {
  if (req.url.startsWith('/api/yahoo/')) {
    req.url = req.url.slice('/api/yahoo'.length)
    return handleMarketRequest(req, res)
  }
  if (req.url.startsWith('/api/')) {
    req.url = req.url.slice('/api'.length)
    return handleApi(req, res)
  }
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
}).listen(Number(process.env.PORT) || 3000, () => console.log(`Lumo running on http://localhost:${Number(process.env.PORT) || 3000}`))
